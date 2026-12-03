import { Component, Input, OnChanges, inject } from '@angular/core'
import { Observable } from 'rxjs'
import { SpeciesLink, SpeciesLinksService } from './species-links.service'

/**
 * The row of links from a card to the real species -- eBird, All About Birds where the guide covers it,
 * Wikipedia in the site's language -- under the card art in the bird and hummingbird dialogs. Renders
 * nothing at all for a card with no links, so an unmapped bird looks exactly as it did before.
 */
@Component({
  standalone: false,
  selector: 'app-species-links',
  templateUrl: './species-links.component.html',
  styleUrls: ['./species-links.component.scss']
})
export class SpeciesLinksComponent implements OnChanges {
  private species = inject(SpeciesLinksService)

  @Input()
  scientificName: string

  links$: Observable<SpeciesLink[]>

  ngOnChanges(): void {
    this.links$ = this.species.linksFor(this.scientificName)
  }
}
