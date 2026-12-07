import { Component, ElementRef, HostBinding, HostListener, Input, OnChanges, OnDestroy, effect, inject } from '@angular/core'
import { Subscription } from 'rxjs'
import { DEFAULT_LANGUAGE } from '../store/languages'
import { TranslatePipe } from '../translate.pipe'
import { BASE_FROM, BASE_TO, readBase, readPart } from './bird-side-markup'
import { BirdSide, BirdSideService } from './bird-side.service'

/** How near the screen a picture's place, or a map's, has to come before its file is asked for. */
const NEAR = '300px'

/** What a picture's name is made of: it becomes part of an address. */
const A_FIGURE = /^[a-z0-9-]+$/

/**
 * The part about the bird itself at the end of a card's page: what Wikipedia, Wikidata and old books
 * say of the bird, in ten sections, each statement with the place it rests on behind a small "i".
 *
 * The component writes no word and decides nothing about a bird. A part is a page that was made, read
 * and passed where its sources are; `side` is its markup (see `BirdSideService`), and what is drawn
 * here is that markup, read and held to the lists of `bird-side-markup.ts`. What the component adds
 * is the site's frame around it:
 *
 *   - a picture's file and the map's lands are asked for when their place comes near the screen;
 *   - the site's own words in it (the ones its file names under `labels`) go through the translation;
 *   - a link to another place of the part scrolls the page there, under the page's bar, and changes
 *     nothing in the address; a link that leaves the site opens a tab of its own;
 *   - Escape closes an open box and not the page with it.
 */
@Component({
  standalone: false,
  selector: 'app-bird-side',
  template: '',
  styleUrls: ['./bird-side.component.scss'],
})
export class BirdSideComponent implements OnChanges, OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private translate = inject(TranslatePipe)
  private sides = inject(BirdSideService)

  @Input() side: BirdSide | null
  /** The id of the card whose page the part ends: the card's address is `card/<id>`, from the site's base. */
  @Input() card: number | null = null

  // The part's own texts are English in every language of the site.
  @HostBinding('attr.lang') readonly lang = 'en'

  private drawn: BirdSide | null = null
  private sheets: string[] = []
  // The site's own words of the part, as the page has them, and its own names of controls and regions.
  private labels: [Element, string][] = []
  private names: [Element, string][] = []
  // The words among them that say the site's language, because the part around them says English.
  private spoken = new Set<Element>()
  // The links to another place of the part, each with the place.
  private jumps = new Map<Element, string>()
  private watcher: IntersectionObserver | null = null
  private pictures: HTMLImageElement[] = []
  private map: Element | null = null
  private base: Subscription | null = null

  constructor() {
    // The words follow the language: its file can arrive after the part is drawn, and it can be changed.
    // (The translation is asked once whatever the part holds, so that the effect hears of a change.)
    effect(() => {
      this.translate.transform('')
      this.relabel()
    })
    // Before anything else hears the key: see `onKey`.
    document.addEventListener('keydown', this.onKey, true)
  }

  // The page is used again for the next bird.
  ngOnChanges(): void {
    if (this.side !== this.drawn)
      this.draw()
  }

  ngOnDestroy(): void {
    this.clear()
    document.removeEventListener('keydown', this.onKey, true)
  }

  private clear() {
    this.watcher?.disconnect()
    this.watcher = null
    this.base?.unsubscribe()
    this.base = null
    this.pictures = []
    this.map = null
    this.labels = []
    this.names = []
    this.spoken.clear()
    this.jumps.clear()
    this.host.classList.remove(...this.sheets)
    this.sheets = []
    this.host.replaceChildren()
  }

  private draw() {
    this.clear()
    const side = this.drawn = this.side
    if (!side)
      return
    const { nodes, refused } = readPart(side.part + side.boxes)
    if (!nodes) {
      console.error(`The part about the bird was not drawn (${side.slug}): ${refused}.`)
      return
    }
    this.sheets = side.sheets.filter(name => /^sheet-[a-z0-9-]+$/.test(name))
    this.host.classList.add(...this.sheets)

    // The site's own words, which the file names. A title or a name of the bird's page carries the same
    // mark and is left as it is: the page's own texts are English in every language.
    const own = new Set(side.labels ?? [])
    this.labels = Array.from(nodes.querySelectorAll('[data-label]'))
      .map((element): [Element, string] => [element, element.textContent])
      .filter(([, text]) => own.has(text))
    this.names = Array.from(nodes.querySelectorAll('[aria-label]'))
      .map((element): [Element, string] => [element, element.getAttribute('aria-label')])
      .filter(([, name]) => own.has(name))
    // The card's own address, with what the address bar holds of the view. It is not always the address
    // bar's: a guessed bird's card is open over the daily puzzle at the puzzle's address, and a place
    // of the part opened in a tab of its own from there has to be the bird's page and not the puzzle.
    const here = this.card === null ? location.pathname + location.search : `card/${this.card}${location.search}`
    for (const link of Array.from(nodes.querySelectorAll('a[href]'))) {
      const address = link.getAttribute('href')
      if (address.startsWith('#')) {
        // A place of the part. The site's addresses all start from one base, which is not this page's:
        // the link is given the card's address, for a reader who copies it or opens it in a tab.
        this.jumps.set(link, address.slice(1))
        link.setAttribute('href', here + address)
      } else {
        // A scan, an article, a licence: another site, in a tab of its own, as a ruling's source.
        link.setAttribute('target', '_blank')
        link.setAttribute('rel', 'noopener noreferrer')
      }
    }
    this.pictures = Array.from(nodes.querySelectorAll<HTMLImageElement>('img[data-figure]'))
      .filter(picture => A_FIGURE.test(picture.dataset.figure))
    this.map = Array.from(nodes.querySelectorAll('svg g')).find(group => this.placeOfBase(group)) ?? null

    this.host.replaceChildren(nodes)
    this.relabel()
    this.watch()
  }

  private relabel() {
    // The part says of itself that it is English. A word of the site's that the language has is the
    // one text in it that is not, so it says the site's language, for as long as it is shown in it.
    // (A name of a control or a region cannot: its element holds texts of the part.)
    const language = this.translate.language()
    for (const [element, text] of this.labels) {
      element.textContent = this.translate.transform(text)
      if (language !== DEFAULT_LANGUAGE && !this.translate.inEnglish(text)) {
        element.setAttribute('lang', language)
        this.spoken.add(element)
      } else if (this.spoken.delete(element)) {
        element.removeAttribute('lang')
      }
    }
    for (const [element, name] of this.names)
      element.setAttribute('aria-label', this.translate.transform(name))
  }

  // ---- what is asked for when it comes near ----

  /**
   * A picture's file and the lands of the map are asked for when their place is near the screen and not
   * before: the part stands after everything the card says, and a visitor who does not scroll that far
   * downloads neither. (The browser's own `loading="lazy"` asks for a picture some screens ahead.) Each
   * place has its size from the start, so nothing moves when its file arrives.
   */
  private watch() {
    const places: Element[] = [...this.pictures, ...(this.map ? [this.map.closest('svg')] : [])]
    if (!places.length)
      return
    if (typeof IntersectionObserver === 'undefined') {
      this.fetchAll()
      return
    }
    // The page scrolls, not the window: near is measured from the page's own edge.
    this.watcher = new IntersectionObserver(entries => {
      for (const entry of entries.filter(e => e.isIntersecting)) {
        this.watcher?.unobserve(entry.target)
        this.fetch(entry.target)
      }
    }, { root: this.host.closest('.card-page'), rootMargin: `${NEAR} 0px` })
    places.forEach(place => this.watcher.observe(place))
  }

  private fetch(place: Element) {
    if (place instanceof HTMLImageElement) {
      if (!place.hasAttribute('src'))
        place.src = `assets/bird-side/${place.dataset.figure}.webp`
      return
    }
    const map = this.map
    if (!map || this.base)
      return
    this.base = this.sides.mapBase().subscribe(file => {
      const place_ = this.placeOfBase(map)
      if (file === null || !place_)
        return
      const { nodes, refused } = readBase(file)
      if (nodes)
        map.insertBefore(nodes, place_.to)
      else
        console.error(`The map of the part about the bird was left without its lands: ${refused}.`)
    })
  }

  /** The two marks in a map between which the lands go, while nothing stands between them. */
  private placeOfBase(group: Element): { to: Node } | null {
    const marks = Array.from(group.childNodes).filter(node => node.nodeType === Node.COMMENT_NODE)
    const from = marks.find(node => (node as Comment).data === BASE_FROM)
    const to = marks.find(node => (node as Comment).data === BASE_TO)
    return from && to && from.nextSibling === to ? { to } : null
  }

  private fetchAll() {
    this.watcher?.disconnect()
    this.pictures.forEach(picture => this.fetch(picture))
    if (this.map)
      this.fetch(this.map.closest('svg'))
  }

  // On paper nothing is scrolled to: everything is asked for when the page is about to be printed.
  @HostListener('window:beforeprint')
  onPrint(): void {
    this.fetchAll()
  }

  // ---- a link to another place of the part ----

  // The page scrolls inside the card's dialog, under a bar that stays, and its address is the card's:
  // followed as a link, a place of the part would be a new entry of the history for every press, and the
  // browser would put the heading under the bar. So the page is scrolled here, and the place takes the
  // keyboard, as the place of a followed link does: Tab goes on from there.
  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    const link = (event.target as Element).closest?.('a')
    const id = link && this.jumps.get(link)
    if (!id || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return
    event.preventDefault()
    const place = Array.from(this.host.querySelectorAll<HTMLElement>('[id]')).find(element => element.id === id)
    if (!place)
      return
    const page = this.host.closest<HTMLElement>('.card-page')
    if (page) {
      const bar = page.querySelector<HTMLElement>('.page-bar')?.offsetHeight ?? 0
      page.scrollTo({ top: page.scrollTop + place.getBoundingClientRect().top - page.getBoundingClientRect().top - bar - 8 })
    } else {
      place.scrollIntoView()
    }
    if (!place.hasAttribute('tabindex')) {
      place.setAttribute('tabindex', '-1')
      place.addEventListener('blur', () => place.removeAttribute('tabindex'), { once: true })
    }
    place.focus({ preventScroll: true })
  }

  // ---- a box behind a small "i" ----

  // Escape closes an open box, which the browser sees to. The page of the card is a dialog that listens
  // for the same key and would close with it, so while a box is open the key ends here, before the
  // dialog hears it. It is not cancelled: the browser still closes the box.
  private readonly onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.openBox())
      event.stopPropagation()
  }

  /** Whether a box of the part is open. */
  openBox(): boolean {
    try {
      return !!this.host.querySelector(':popover-open')
    } catch {
      return false                // a browser that does not know the boxes opens none
    }
  }
}
