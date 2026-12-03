import { TestBed } from '@angular/core/testing'
import { MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { SearchComponent } from './search.component'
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
})
