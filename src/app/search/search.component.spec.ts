import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ElementRef, NO_ERRORS_SCHEMA } from '@angular/core'
import { FormsModule, ReactiveFormsModule } from '@angular/forms'
import { NoopAnimationsModule } from '@angular/platform-browser/animations'
import { MatAutocompleteModule } from '@angular/material/autocomplete'
import { MatButtonModule } from '@angular/material/button'
import { MatChipsModule } from '@angular/material/chips'
import { MatExpansionModule } from '@angular/material/expansion'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatIconModule } from '@angular/material/icon'
import { MatSelectModule } from '@angular/material/select'
import { MatTooltipModule } from '@angular/material/tooltip'
import { NgxSliderModule } from '@angular-slider/ngx-slider'
import { TranslatePipe } from '../translate.pipe'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
import { UnderstoodComponent } from './understood/understood.component'
import { CookiesService } from '../cookies.service'
import { AnalyticsService } from '../analytics.service'
import { search } from '../store/app.actions'

// The component's state handling only: it is built in an injection context rather than rendered, so the
// template's Material, slider and chip dependencies stay out of it.
describe('SearchComponent', () => {
  let store: MockStore
  let cookies: jasmine.SpyObj<CookiesService>
  let component: SearchComponent

  const lastSearch = () => {
    const calls = (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
      .filter(action => action.type === search.type)
    return calls[calls.length - 1]
  }

  beforeEach(() => {
    cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    TestBed.configureTestingModule({
      providers: [
        provideMockStore({ initialState: { app: { displayedStats: { rulingCards: 0, fanArtCards: 0 } } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: {} },
        { provide: AnalyticsService, useValue: {} },
        // Not rendered, so there is no host element to inject: the component only looks in it for
        // the chip to focus next.
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      ],
    })
    store = TestBed.inject(MockStore)
    spyOn(store, 'dispatch').and.callThrough()
    component = TestBed.runInInjectionContext(() => new SearchComponent())
  })

  it('starts with the Fan Art Pack filter off', () => {
    expect(component.query.fanArt).toBe(false)
    expect(lastSearch().fanArt).toBe(false)
  })

  it('searches again with the filter on, and off again', () => {
    component.toggleFanArt()
    expect(lastSearch().fanArt).toBe(true)

    component.toggleFanArt()
    expect(lastSearch().fanArt).toBe(false)
  })

  it('switches it off on Reset', () => {
    component.toggleFanArt()
    component.clearFilter()

    expect(component.query.fanArt).toBe(false)
    expect(lastSearch().fanArt).toBe(false)
  })

  // Expansions and promo packs persist because they describe a player's collection; this narrows the
  // list, and a site that came back showing 255 birds would look broken.
  it('keeps no cookie for it', () => {
    component.toggleFanArt()

    expect(cookies.setCookie).not.toHaveBeenCalled()
  })

  // The chips under the search box (see sentence-search.ts). Removing one never touches a filter of
  // the form: it only tells the reducer to leave those words to the text search.
  describe('a chip removed from a sentence', () => {
    const type = (text: string) => {
      component.query.main = text
      component.onQueryChange()
    }

    it('starts with no phrase turned back into text', () => {
      expect(lastSearch().asText).toEqual([])
    })

    it('searches again with the chip\'s words as plain text, and the form as it was', () => {
      type('cheap wetland birds that tuck')
      const before = lastSearch()
      component.readAsText('wetland', 1)

      expect(lastSearch().asText).toEqual(['wetland'])
      expect({ ...lastSearch(), asText: [] }).toEqual({ ...before, asText: [] })
      expect(component.query.main).toBe('cheap wetland birds that tuck')
    })

    it('keeps it as text while its words are still in the box', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      component.readAsText('cheap', 0)
      type('cheap wetland birds that tuck cards')

      expect(lastSearch().asText).toEqual(['wetland', 'cheap'])
    })

    it('forgets it once its words are edited away', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      component.readAsText('cheap', 0)
      type('cheap forest birds that tuck')

      expect(lastSearch().asText).toEqual(['cheap'])
    })

    it('forgets all of them when the box is cleared', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      type('')
      type('wetland birds under 30cm')

      expect(lastSearch().asText).toEqual([])
    })

    it('forgets them on Reset', () => {
      type('cheap wetland birds that tuck')
      component.readAsText('wetland', 1)
      component.clearFilter()

      expect(lastSearch().asText).toEqual([])
      expect(lastSearch().main).toBe('')
    })
  })
})

// Rendered for real this time, because the keyboard handling lives in the template: the toggle is a
// span with role="button", so Enter and Space both have to be wired up by hand.
describe('SearchComponent template', () => {
  let fixture: ComponentFixture<SearchComponent>
  let toggle: HTMLElement

  beforeEach(() => {
    const cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
    cookies.getCookie.and.returnValue('')
    TestBed.configureTestingModule({
      imports: [
        NoopAnimationsModule, FormsModule, ReactiveFormsModule, MatAutocompleteModule, MatButtonModule,
        MatChipsModule, MatExpansionModule, MatFormFieldModule, MatInputModule, MatIconModule,
        MatSelectModule, MatTooltipModule, NgxSliderModule,
      ],
      declarations: [SearchComponent, UnderstoodComponent, TranslatePipe],
      providers: [
        TranslatePipe,
        provideMockStore({ initialState: { app: {
          activeBonusCards: [], bonusCards: [], translatedContent: {},
          displayedStats: { rulingCards: 0, fanArtCards: 255 },
        } } }),
        { provide: CookiesService, useValue: cookies },
        { provide: MatDialog, useValue: {} },
        { provide: AnalyticsService, useValue: {} },
      ],
      // app-stats and the analytics directive are not under test.
      schemas: [NO_ERRORS_SCHEMA],
    })
    fixture = TestBed.createComponent(SearchComponent)
    fixture.detectChanges()
    toggle = fixture.nativeElement.querySelector('.fan-art-toggle')
  })

  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true })
    toggle.dispatchEvent(event)
    fixture.detectChanges()
    return event
  }

  it('shows the count of birds on display that have a Fan Art card', () => {
    expect(toggle.textContent).toContain('Fan Art Pack')
    expect(toggle.querySelector('.fan-art-count').textContent.trim()).toBe('255')
  })

  it('toggles on click, and reports its state', () => {
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    toggle.click()
    fixture.detectChanges()

    expect(fixture.componentInstance.query.fanArt).toBe(true)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
  })

  it('toggles on Enter', () => {
    press('Enter')

    expect(fixture.componentInstance.query.fanArt).toBe(true)
  })

  it('toggles on Space without scrolling the page', () => {
    const event = press(' ')

    expect(fixture.componentInstance.query.fanArt).toBe(true)
    expect(event.defaultPrevented).toBe(true)
  })

  // The chips under the search box. The mock store stands in for the reducer: it says how the box was
  // read, before and after a chip is removed.
  describe('the chips of a sentence', () => {
    const CHEAP = { words: 'cheap', label: [{ key: 'food cost' }, { text: '≤ 1' }] }
    const WETLAND = { words: 'wetland', label: [{ key: 'Wetland' }] }
    const reading = (chips: typeof CHEAP[]) => ({ app: {
      activeBonusCards: [], bonusCards: [], translatedContent: {},
      displayedStats: { rulingCards: 0, fanArtCards: 255 },
      understood: chips && { chips, text: 'tuck', either: false, unused: '' },
    } })
    const chips = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('button.understood-chip'))
    const show = (understood: typeof CHEAP[]) => {
      TestBed.inject(MockStore).setState(reading(understood))
      fixture.detectChanges()
    }
    // Removes the chip at `index`; the store then answers with what is left.
    const remove = async (index: number, left: typeof CHEAP[]) => {
      chips()[index].focus()
      chips()[index].click()
      show(left)
      await fixture.whenStable()
    }

    beforeEach(() => {
      // Focus only moves in a document.
      document.body.appendChild(fixture.nativeElement)
      fixture.componentInstance.query.main = 'cheap wetland birds that tuck'
    })

    afterEach(() => fixture.nativeElement.remove())

    it('are not there until the search is read as a sentence', () => {
      expect(chips()).toEqual([])

      show([CHEAP, WETLAND])

      expect(chips().length).toBe(2)
    })

    it('sit outside the panel header, which is a button itself', () => {
      show([CHEAP, WETLAND])

      expect(chips()[0].closest('mat-expansion-panel-header')).toBeNull()
      expect(chips()[0].closest('mat-expansion-panel')).toBeNull()
    })

    it('turn their words into plain text when removed', () => {
      show([CHEAP, WETLAND])
      chips()[1].click()

      expect(fixture.componentInstance.query.asText).toEqual(['wetland'])
    })

    it('pass the focus to the chip that takes the removed one\'s place', async () => {
      show([CHEAP, WETLAND])
      await remove(0, [WETLAND])

      expect(document.activeElement).toBe(chips()[0])
    })

    it('pass the focus to the chip before when the last one is removed', async () => {
      show([CHEAP, WETLAND])
      await remove(1, [CHEAP])

      expect(document.activeElement).toBe(chips()[0])
    })

    it('pass the focus to the search box when none is left', async () => {
      show([WETLAND])
      await remove(0, null)

      expect(chips()).toEqual([])
      expect(document.activeElement).toBe(fixture.nativeElement.querySelector('mat-panel-title input'))
    })

    it('leave the search box alone when a finger removed the last one: a phone would open its keyboard', async () => {
      show([WETLAND])
      chips()[0].focus()
      chips()[0].dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))
      chips()[0].click()
      show(null)
      await fixture.whenStable()

      expect(chips()).toEqual([])
      expect(fixture.componentInstance.query.asText).toEqual(['wetland'])
      expect(document.activeElement).not.toBe(fixture.nativeElement.querySelector('mat-panel-title input'))
    })

    it('still pass the focus to the next chip after a tap', async () => {
      show([CHEAP, WETLAND])
      chips()[0].focus()
      chips()[0].dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }))
      chips()[0].click()
      show([WETLAND])
      await fixture.whenStable()

      expect(document.activeElement).toBe(chips()[0])
    })
  })
})
