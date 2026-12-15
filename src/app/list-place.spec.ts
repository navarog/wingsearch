import { ListPlaceService } from './list-place'

// The place of the list across a visit to the daily puzzle: where the list on the page says that
// it stands, and where the list that is drawn next is to stand again. ViewAddressService decides
// when (view-address.service.spec.ts), and the list does both (display.component.spec.ts).
describe('ListPlaceService', () => {
  const PLACE = { y: 1200, cards: 60, filters: false }
  let places: ListPlaceService

  beforeEach(() => places = new ListPlaceService())

  it('says where the list stands while a list is on the page, as it stands at that moment, and nothing while none is', () => {
    expect(places.now()).toBeNull()
    let y = 100
    const gone = places.says(() => ({ ...PLACE, y }))

    expect(places.now()).toEqual({ ...PLACE, y: 100 })
    y = 2400
    expect(places.now()).toEqual({ ...PLACE, y: 2400 })

    gone()
    expect(places.now()).toBeNull()
  })

  it('goes on with the list that is drawn anew when the list before it is taken off the page after it', () => {
    const first = places.says(() => PLACE)
    const second = places.says(() => ({ ...PLACE, cards: 18 }))

    first()

    expect(places.now()).toEqual({ ...PLACE, cards: 18 })
    second()
    expect(places.now()).toBeNull()
  })

  it('hands the place the list is to stand at again out once, and nothing where none was given', () => {
    expect(places.again()).toBeNull()

    places.comesBack({ ...PLACE, language: 'de' })

    expect(places.again()).toEqual({ ...PLACE, language: 'de' })
    expect(places.again()).toBeNull()
  })

  it('hands out nothing once the place was taken back: the list that is drawn next stands as a list that is drawn anew', () => {
    places.comesBack({ ...PLACE, language: 'en' })
    places.comesBack(null)

    expect(places.again()).toBeNull()
  })
})
