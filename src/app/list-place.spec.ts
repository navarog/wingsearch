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

  // What shows something in the list's stead until the list stands is told when it does: the layer
  // of a finger's drag back from the puzzle (PageSwipe).
  it('tells whoever waits that the list stands, once, when the list says so', () => {
    const heard = jasmine.createSpy('heard')
    places.whenStands(heard)
    expect(heard).not.toHaveBeenCalled()

    places.stands()
    expect(heard).toHaveBeenCalledTimes(1)

    places.stands()
    expect(heard).withContext('a list that stands again later').toHaveBeenCalledTimes(1)
  })

  it('tells nobody who has ended the wait, and everybody else who waits', () => {
    const first = jasmine.createSpy('first')
    const second = jasmine.createSpy('second')
    const forget = places.whenStands(first)
    places.whenStands(second)

    forget()
    places.stands()

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('says that a list stands to nobody where nobody waits', () => {
    expect(() => places.stands()).not.toThrow()
  })
})
