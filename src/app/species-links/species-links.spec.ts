import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { HummingbirdCardDetailComponent } from '../hummingbird-card/hummingbird-card-detail/hummingbird-card-detail.component'
import { IconizePipe } from '../iconize.pipe'
import { SafePipe } from '../safe.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { initialState } from '../store/app.reducer'
import { AppState, BirdCard } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { SpeciesLinksComponent } from './species-links.component'
import { speciesLinks } from './species-links.service'
import EnglishSpecies from '../../assets/data/species/en.json'
import GermanSpecies from '../../assets/data/species/de.json'

const card = (name: string): BirdCard => initialState.birdCards.find(c => c['Common name'] === name)

describe('species links', () => {

  describe('speciesLinks()', () => {
    it('builds the eBird, All About Birds and Wikipedia links in that order', () => {
      expect(speciesLinks({ e: 'amerob', a: 'American_Robin', w: 'American robin' }, 'en')).toEqual([
        { label: 'eBird', href: 'https://ebird.org/species/amerob' },
        { label: 'All About Birds', href: 'https://www.allaboutbirds.org/guide/American_Robin' },
        { label: 'Wikipedia', href: 'https://en.wikipedia.org/wiki/American_robin' },
      ])
    })

    it('maps the site language onto the Wikipedia edition and escapes the title', () => {
      expect(speciesLinks({ w: 'ムクドリ' }, 'jp')[0].href).toBe('https://ja.wikipedia.org/wiki/%E3%83%A0%E3%82%AF%E3%83%89%E3%83%AA')
      expect(speciesLinks({ w: 'Vandrefalk' }, 'dk')[0].href).toBe('https://da.wikipedia.org/wiki/Vandrefalk')
    })

    it('labels an English fallback article as English, except on the English site', () => {
      expect(speciesLinks({ en: 'Brolga' }, 'de')).toEqual([
        { label: 'Wikipedia (English)', href: 'https://en.wikipedia.org/wiki/Brolga', hreflang: 'en' },
      ])
      expect(speciesLinks({ en: 'Brolga' }, 'en')[0].label).toBe('Wikipedia')
    })

    it('gives nothing for a card with no entry', () => {
      expect(speciesLinks(undefined, 'en')).toEqual([])
    })
  })

  describe('in the card dialogs', () => {
    let http: HttpTestingController
    let store: MockStore<{ app: AppState }>

    const open = <T>(component: new (...args: unknown[]) => T, bird: BirdCard): ComponentFixture<T> => {
      TestBed.configureTestingModule({
        declarations: [component, SpeciesLinksComponent, TranslatePipe, IconizePipe, SafePipe, RulingSourcePipe],
        providers: [
          provideMockStore({ initialState: { app: initialState } }),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: MAT_DIALOG_DATA, useValue: { card: bird } },
        ],
        // The card art, Material and the icon registry are not what is under test here.
        schemas: [NO_ERRORS_SCHEMA],
      })
      http = TestBed.inject(HttpTestingController)
      store = TestBed.inject(MockStore)
      const fixture = TestBed.createComponent(component)
      fixture.detectChanges()
      return fixture
    }

    const links = (fixture: ComponentFixture<unknown>) =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>('.species-links a'))
        .map(a => ({ text: a.textContent.trim(), href: a.href, target: a.target, rel: a.rel }))

    afterEach(() => http.verify())

    it('shows eBird, All About Birds and Wikipedia for a known bird', () => {
      const fixture = open(BirdCardDetailComponent, card('American Robin'))
      http.expectOne('assets/data/species/en.json').flush(EnglishSpecies)
      fixture.detectChanges()

      expect(links(fixture)).toEqual([
        { text: 'eBird', href: 'https://ebird.org/species/amerob', target: '_blank', rel: 'noopener noreferrer' },
        { text: 'All About Birds', href: 'https://www.allaboutbirds.org/guide/American_Robin', target: '_blank',
          rel: 'noopener noreferrer' },
        { text: 'Wikipedia', href: 'https://en.wikipedia.org/wiki/American_robin', target: '_blank', rel: 'noopener noreferrer' },
      ])
    })

    it('shows no links, and no empty row, for a bird with no confident species', () => {
      const fixture = open(BirdCardDetailComponent, card('Rufous-Naped Wren'))
      http.expectOne('assets/data/species/en.json').flush(EnglishSpecies)
      fixture.detectChanges()

      expect((fixture.nativeElement as HTMLElement).querySelector('.species-links')).toBeNull()
    })

    it('links the corrected species where eBird has split the printed one', () => {
      // Tyto alba is now eBird's Western Barn Owl, which is not found in North America; see overrides.json.
      const fixture = open(BirdCardDetailComponent, card('Barn Owl'))
      http.expectOne('assets/data/species/en.json').flush(EnglishSpecies)
      fixture.detectChanges()

      expect(links(fixture)[0].href).toBe('https://ebird.org/species/brnowl')
    })

    it('follows the site language to the German article', () => {
      const fixture = open(BirdCardDetailComponent, card('American Robin'))
      http.expectOne('assets/data/species/en.json').flush(EnglishSpecies)
      store.setState({ app: { ...initialState, language: 'de' } })
      http.expectOne('assets/data/species/de.json').flush(GermanSpecies)
      fixture.detectChanges()

      expect(links(fixture).map(l => l.href)).toContain('https://de.wikipedia.org/wiki/Wanderdrossel')
    })

    it('shows links in the hummingbird dialog too', () => {
      const woodstar = card('Amethyst Woodstar')
      expect(woodstar.CardType).toBe('Hummingbird')
      const fixture = open(HummingbirdCardDetailComponent, woodstar)
      http.expectOne('assets/data/species/en.json').flush(EnglishSpecies)
      fixture.detectChanges()

      // A South American bird, so no All About Birds page.
      expect(links(fixture).map(l => l.text)).toEqual(['eBird', 'Wikipedia'])
    })

    it('shows nothing rather than failing when the file cannot be fetched', () => {
      const fixture = open(BirdCardDetailComponent, card('American Robin'))
      http.expectOne('assets/data/species/en.json').flush(null, { status: 504, statusText: 'Gateway Timeout' })
      fixture.detectChanges()

      expect((fixture.nativeElement as HTMLElement).querySelector('.species-links')).toBeNull()
    })
  })
})
