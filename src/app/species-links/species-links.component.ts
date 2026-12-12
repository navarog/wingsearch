import { AfterViewChecked, Component, ElementRef, Input, OnChanges, OnDestroy, QueryList, ViewChildren, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { map, tap } from 'rxjs/operators'
import { SpeciesSite, speciesSite } from '../count-families'
import { TranslatePipe } from '../translate.pipe'
import { SpeciesLink, SpeciesLinksService } from './species-links.service'

/** The smallest letters a line is set in to fit. No line of the site's links comes near it. */
const SMALLEST = 9

/**
 * Sets a line in smaller letters until it fits its box, so that it never breaks in two. Done at once,
 * not in a later frame: the line is not drawn at the larger size first.
 */
export function fitLine(line: HTMLElement) {
  line.style.removeProperty('font-size')
  const room = line.getBoundingClientRect().width
  const text = document.createRange()
  text.selectNodeContents(line)
  const needs = () => text.getBoundingClientRect().width
  let size = parseFloat(getComputedStyle(line).fontSize)
  while (needs() > room && size > SMALLEST) {
    // Everything in a line is sized by its letters, so its width follows their size. A quarter of a
    // pixel less at least, for what the rounding of each letter's width adds up to.
    size = Math.max(SMALLEST, Math.min(size - 0.25, Math.floor(size * room / needs() * 4) / 4))
    line.style.fontSize = `${size}px`
  }
}

/**
 * The row of links from a card to the real species -- eBird, All About Birds where the guide covers it,
 * Wikipedia in the site's language -- under the card on a bird's and a hummingbird's page. Renders
 * nothing at all for a card with no links, so an unmapped bird looks exactly as it did before.
 *
 * The row is a title and one line of links whatever the width, because the page holds its place before
 * the links are known. A line that is longer than the card is wide is fitted to it.
 */
@Component({
  standalone: false,
  selector: 'app-species-links',
  templateUrl: './species-links.component.html',
  styleUrls: ['./species-links.component.scss']
})
export class SpeciesLinksComponent implements OnChanges, AfterViewChecked, OnDestroy {
  private species = inject(SpeciesLinksService)
  private translate = inject(TranslatePipe)

  @Input()
  scientificName: string

  /** The links, each with the count's word for the site it leads to (count-families.ts). */
  links$: Observable<(SpeciesLink & { site: SpeciesSite | undefined })[]>

  @ViewChildren('line')
  private lines: QueryList<ElementRef<HTMLElement>>

  // The lines are fitted when other links have been drawn, when the row's width changes and when a
  // font arrives, since each changes how long a line is.
  private drawnAnew = false
  private row: Element | null = null
  private rowWatcher: ResizeObserver | null = null
  private readonly fit = () => this.lines?.forEach(line => fitLine(line.nativeElement))

  constructor() {
    document.fonts?.addEventListener('loadingdone', this.fit)
  }

  ngOnChanges(): void {
    this.links$ = this.species.linksFor(this.scientificName).pipe(
      map(links => links.map(link => ({ ...link, site: speciesSite(link.label) }))),
      tap(() => this.drawnAnew = true))
  }

  ngAfterViewChecked(): void {
    // The row is made when the first links arrive, and is gone for a card that has none.
    const row = this.lines?.first?.nativeElement.parentElement ?? null
    if (row !== this.row) {
      this.rowWatcher?.disconnect()
      this.rowWatcher = null
      this.row = row
      if (row && typeof ResizeObserver !== 'undefined') {
        this.rowWatcher = new ResizeObserver(this.fit)
        this.rowWatcher.observe(row)
      }
    }
    if (this.drawnAnew) {
      this.drawnAnew = false
      this.fit()
    }
  }

  /** A text of the interface as a plain string, for a binding that takes one. */
  words(text: string): string {
    return this.translate.transform(text)
  }

  ngOnDestroy(): void {
    this.rowWatcher?.disconnect()
    document.fonts?.removeEventListener('loadingdone', this.fit)
  }
}
