import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing'
import { MAT_DIALOG_DATA } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { of } from 'rxjs'
import { BirdCardDetailComponent } from '../bird-card/bird-card-detail/bird-card-detail.component'
import { IconizePipe } from '../iconize.pipe'
import { SafePipe } from '../safe.pipe'
import { RulingSourcePipe } from '../ruling-source.pipe'
import { BIRD_SIDES } from '../bird-side/bird-side.service'
import { BirdSightingsService } from '../bird-sightings/bird-sightings.service'
import { fakeCommunityArt } from '../fan-art/community-art.fake'
import { CommunityArtService } from '../fan-art/community-art.service'
import { PagePlates } from '../page-plate/page-plates.service'
import { initialState } from '../store/app.reducer'
import { AppState, BirdCard } from '../store/app.interfaces'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { SpeciesLinksComponent, fitLine } from './species-links.component'
import { speciesLinks } from './species-links.service'
import EnglishSpecies from '../../assets/data/species/en.json'
import GermanSpecies from '../../assets/data/species/de.json'

const card = (name: string): BirdCard => initialState.birdCards.find(c => c['Common name'] === name)
// No card of the site is without an entry in the file of links today, so a spec about a card without one takes the
// entry out: the English file as the site has it, less that card's entry.
const without = (bird: BirdCard) =>
  Object.fromEntries(Object.entries(EnglishSpecies).filter(([scientific]) => scientific !== bird['Scientific name']))

describe('species links', () => {

  describe('speciesLinks()', () => {
    it('builds the eBird, All About Birds and Wikipedia links in that order', () => {
      expect(speciesLinks({ e: 'amerob', a: 'American_Robin', w: 'American robin' }, 'en')).toEqual([
        { label: 'eBird', href: 'https://ebird.org/species/amerob' },
        { label: 'All About Birds', href: 'https://www.allaboutbirds.org/guide/American_Robin' },
        { label: 'Wikipedia', href: 'https://en.wikipedia.org/wiki/American_robin' },
      ])
    })

    it('links to the Wikipedia edition of the site\'s language and escapes the title', () => {
      expect(speciesLinks({ w: 'ムクドリ' }, 'ja')[0].href).toBe('https://ja.wikipedia.org/wiki/%E3%83%A0%E3%82%AF%E3%83%89%E3%83%AA')
      expect(speciesLinks({ w: 'Vandrefalk' }, 'da')[0].href).toBe('https://da.wikipedia.org/wiki/Vandrefalk')
    })

    it('labels an English fallback article as English, except on the English site', () => {
      expect(speciesLinks({ en: 'Brolga' }, 'de')).toEqual([
        // `words`: this label is a text of the translators' sheet, where a site's name is not.
        { label: 'Wikipedia (English)', words: true, href: 'https://en.wikipedia.org/wiki/Brolga', hreflang: 'en' },
      ])
      expect(speciesLinks({ en: 'Brolga' }, 'en')).toEqual([
        { label: 'Wikipedia', href: 'https://en.wikipedia.org/wiki/Brolga', hreflang: undefined },
      ])
    })

    it('gives nothing for a card with no entry', () => {
      expect(speciesLinks(undefined, 'en')).toEqual([])
    })
  })

  // The links are one line at every width, because the page holds the place of one line for them.
  describe('fitLine()', () => {
    let line: HTMLElement
    const width = () => {
      const text = document.createRange()
      text.selectNodeContents(line)
      return text.getBoundingClientRect().width
    }

    beforeEach(() => {
      line = document.createElement('div')
      line.style.cssText = 'width: 220px; height: 24px; font: 16px/24px sans-serif; white-space: nowrap'
      line.innerHTML = '<a>eBird</a> <a>All About Birds</a> <a>Wikipedia (English)</a>'
      document.body.appendChild(line)
    })

    afterEach(() => line.remove())

    it('sets a line that is longer than its box in smaller letters, on one line', () => {
      expect(width()).toBeGreaterThan(220)
      fitLine(line)

      expect(width()).toBeLessThanOrEqual(220)
      expect(parseFloat(line.style.fontSize)).toBeLessThan(16)
      // No smaller than it has to be: a pixel more would not fit.
      const fitted = parseFloat(line.style.fontSize)
      line.style.fontSize = `${fitted + 1}px`
      expect(width()).toBeGreaterThan(220)
      // And as high as before, so that nothing under it moves.
      line.style.fontSize = `${fitted}px`
      expect(line.getBoundingClientRect().height).toBe(24)
    })

    it('leaves a line that fits at the size the stylesheet gives it, and goes back to that size when there is room again', () => {
      line.style.width = '600px'
      fitLine(line)
      expect(line.style.fontSize).toBe('')

      line.style.width = '220px'
      fitLine(line)
      expect(line.style.fontSize).not.toBe('')
      line.style.width = '600px'
      fitLine(line)
      expect(line.style.fontSize).toBe('')
    })

    it('stops at letters that can still be read when a line cannot fit at all', () => {
      line.style.width = '20px'
      fitLine(line)
      expect(line.style.fontSize).toBe('9px')
    })
  })

  describe('in the card dialogs', () => {
    let http: HttpTestingController
    let store: MockStore<{ app: AppState }>

    const open = <T>(component: new (...args: unknown[]) => T, bird: BirdCard): ComponentFixture<T> => {
      TestBed.configureTestingModule({
        declarations: [component, SpeciesLinksComponent, IconizePipe, SafePipe, RulingSourcePipe, ...WORDS],
        providers: [
          provideMockStore({ initialState: { app: initialState } }),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: MAT_DIALOG_DATA, useValue: { card: bird } },
          // The lookup the page's words go through.
          TranslatePipe,
          // The page also asks for the file of the players' pictures before it shows itself, which is
          // not what is under test here: the only request these specs expect is the one for the links.
          { provide: CommunityArtService, useValue: fakeCommunityArt(of({ pictures: {} })) },
          // So is the list of the birds that have a map of recorded sightings, which a card's page asks for.
          { provide: BirdSightingsService, useValue: { seenOf: () => of(null) } },
          // Nor is the bird's historical plate, which the page shows where the site has one and then
          // asks for the plates' credits: these birds' pages are drawn here without one.
          { provide: PagePlates, useValue: { plateOf: () => of(null) } },
          // Nor is the part about the bird itself, which some of the birds named here have, and more with
          // every batch: a page of these specs has none, and asks for no bird's file.
          { provide: BIRD_SIDES, useValue: {} },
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
      // The Rufous-Naped Wren was the one such bird until 17 December 2026, and has links now: the file is
      // answered without its entry, which is what a card without a species has.
      const wren = card('Rufous-Naped Wren')
      expect(Object.keys(EnglishSpecies)).toContain(wren['Scientific name'])
      const fixture = open(BirdCardDetailComponent, wren)
      http.expectOne('assets/data/species/en.json').flush(without(wren))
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

    it('shows links on a hummingbird card\'s page too', () => {
      const woodstar = card('Amethyst Woodstar')
      expect(woodstar.CardType).toBe('Hummingbird')
      const fixture = open(BirdCardDetailComponent, woodstar)
      http.expectOne('assets/data/species/en.json').flush(EnglishSpecies)
      fixture.detectChanges()

      // A South American bird, so no All About Birds page.
      expect(links(fixture).map(l => l.text)).toEqual(['eBird', 'Wikipedia'])
    })

    // The page holds 74px for the links until they are known. A card that was drawn before they were
    // keeps that place, whether or not it has links, because giving it up would move everything under
    // the card; a card reached once the file is here knows at once, and one without links has no place.
    // The card without links is the Rufous-Naped Wren with its entry taken out of the file, as above.
    it('holds the links\' place for a card that was drawn before they were known, and for no other', () => {
      const rail = (fixture: ComponentFixture<unknown>) => (fixture.nativeElement as HTMLElement).querySelector('.rail')
      const wren = card('Rufous-Naped Wren')
      const fixture = open(BirdCardDetailComponent, wren)
      expect(Array.from(rail(fixture).classList)).toEqual(['rail', 'links-pending'])

      http.expectOne('assets/data/species/en.json').flush(without(wren))
      fixture.detectChanges()
      expect(Array.from(rail(fixture).classList)).toEqual(['rail', 'links-late'])
      expect(rail(fixture).querySelector('.species-links')).toBeNull()

      fixture.componentInstance.showCard(card('American Robin'))
      fixture.detectChanges()
      expect(Array.from(rail(fixture).classList)).toEqual(['rail'])
      expect(links(fixture).length).toBe(3)

      fixture.componentInstance.showCard(wren)
      fixture.detectChanges()
      expect(Array.from(rail(fixture).classList)).toEqual(['rail'])
      expect(rail(fixture).querySelector('.species-links')).toBeNull()
    })

    it('holds the place as well when the file cannot be fetched', () => {
      const fixture = open(BirdCardDetailComponent, card('American Robin'))
      http.expectOne('assets/data/species/en.json').flush(null, { status: 504, statusText: 'Gateway Timeout' })
      fixture.detectChanges()

      expect(Array.from((fixture.nativeElement as HTMLElement).querySelector('.rail').classList)).toEqual(['rail', 'links-late'])
    })

    it('shows nothing rather than failing when the file cannot be fetched', () => {
      const fixture = open(BirdCardDetailComponent, card('American Robin'))
      http.expectOne('assets/data/species/en.json').flush(null, { status: 504, statusText: 'Gateway Timeout' })
      fixture.detectChanges()

      expect((fixture.nativeElement as HTMLElement).querySelector('.species-links')).toBeNull()
    })
  })
})
