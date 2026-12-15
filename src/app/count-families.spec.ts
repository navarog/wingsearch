import BonusCards from '../assets/data/bonus.json'
import HummingbirdCards from '../assets/data/hummingbirds.json'
import Sides from '../assets/data/bird-side/index.json'
import ExtraAssets from '../assets/data/extra-assets.json'
import {
  CARD_KINDS, CardKind, FAMILIES, FILE_KINDS, JUMP_SECTIONS, MAP_VIEWS, MET, PART_SECTIONS, SEARCH_KINDS, SHOWN_IN, cardNumber, cardOf,
  familyNames, fileKind, isFamily, memberName, pageMaps, said, sectionAt, sectionOf, speciesSite, tryCards,
} from './count-families'
import { birdCards } from './store/card-data'
import { LANGUAGES } from './store/languages'
import { defaultQuery } from './store/view-address'

/** A word no list of the site holds. */
const WORD = 'zzyzxq'

// The families of names the count without cookies can be told: each family's members are read
// from where the site keeps them, and a name is made of a member only if the list has it.
describe('the families of the count without cookies', () => {
  it('are thirty-three, each with the members the site\'s own data has for it, in '
    + 'the data\'s order, or the fixed words the code has for it', () => {
    const query = defaultQuery()
    const members = (family: string) => familyNames(family as never).map(name => name.slice(family.length + 1))

    expect(members('filter-power')).toEqual(Object.keys(query.colors))
    expect(members('filter-food')).toEqual(['invertebrate', 'seed', 'fruit', 'fish', 'rodent', 'nectar', 'no-food', 'wild-food'])
    expect(members('filter-food').length).toBe(Object.keys(query.food).length)
    expect(members('filter-nest')).toEqual(Object.keys(query.nest))
    // The beak's two switches, and the birds whose beak points neither way, which the query says by both switches off.
    expect(members('filter-beak')).toEqual([...Object.keys(query.beak), 'neither'])
    // The pills under the two typed ranges, each by its own fixed label, and the wingspan's button for the flightless birds.
    expect(members('filter-points')).toEqual(['0-2', '3-4', '5-6', '7-9'])
    expect(members('filter-wingspan')).toEqual(['up-to-30', '31-40', '41-50', '51-65', '66-75', '76-100', 'over-100', 'flightless'])
    expect(members('filter-expansions')).toEqual(Object.keys(query.expansion))
    expect(members('filter-packs')).toEqual(['promo-asia', 'promo-ca', 'promo-europe', 'promo-nz', 'promo-uk', 'promo-us'])
    expect(members('filter-packs').length).toBe(Object.keys(query.promoPack).length)
    expect(members('filter-card-kinds')).toEqual([...CARD_KINDS])
    expect(members('filter-habitats')).toEqual(Object.keys(query.stats.habitat))
    expect(members('bonus-filter')).toEqual(BonusCards.map(card => String(card.id)))
    expect(members('bird-part-jump')).toEqual(JUMP_SECTIONS)
    expect(members('bird-part-box')).toEqual([...PART_SECTIONS])
    expect(members('bird-map-switched')).toEqual([...MAP_VIEWS])
    expect(members('card-page-jump')).toEqual(['card', 'bird'])
    expect(members('search-typed')).toEqual([...SEARCH_KINDS])
    expect(members('view-card-bird')).toEqual(birdCards.map(card => String(card.id)))
    expect(members('view-card-hummingbird')).toEqual(HummingbirdCards.map(card => String(card.id)))
    expect(members('view-card-bonus')).toEqual(BonusCards.map(card => String(card.id)))
    // A code is said as every member is, in small letters: a code with a region (`xx-YY`) too.
    expect(members(SHOWN_IN)).toEqual(LANGUAGES.map(language => language.code.toLowerCase()))
    // What a visitor picks: the display, by the list's own values, and the language, by the site's codes.
    expect(members('bird-display')).toEqual(['silhouette', 'robbie', 'plates'])
    expect(members('language-picked')).toEqual(LANGUAGES.map(language => language.code.toLowerCase()))
    // Fixed words of the code, each list written out here once more.
    expect(members('first-visit-way')).toEqual(['english', 'kept', 'taken'])
    expect(members('rulings-asked')).toEqual(['found', 'nothing'])
    expect(members('bird-page-form')).toEqual(['propose', 'correct'])
    expect(members('link-footer')).toEqual([
      'author', 'data', 'cardenio-modern', 'jost', 'open-sans', 'pangolin', 'amatic-sc', 'yellowtail', 'what-is-counted',
    ])
    expect(members('link-species')).toEqual(['ebird', 'all-about-birds', 'wikipedia'])
    expect(members('link-source')).toEqual(['ruling', 'scan', 'licence', 'fan-art', 'bird-part'])
    expect(members('birdle-share')).toEqual(['sheet', 'copied', 'failed'])
    expect(members('birdle-sheet')).toEqual(['how-to-play', 'results', 'your-results'])
    // What a page met without a press: three families whose members are sent alone.
    expect(members('first-visit-line')).toEqual(['shown', 'offered'])
    expect(members('view-bird-maps')).toEqual(['both', 'range', 'sightings', 'none'])
    expect(members('error-file')).toEqual([...FILE_KINDS])
    expect([...MET]).toEqual(['first-visit-line', 'view-bird-maps', 'error-file'])
    expect(FAMILIES.length).toBe(33)
  })

  it('have a kind of card for each chip of the stats bar that switches one, which the query has as a switch', () => {
    const stats = defaultQuery().stats
    for (const kind of CARD_KINDS)
      expect(typeof stats[kind]).toBe('boolean')
    // The rulings are a switch of the query too, with a control and a name of their own.
    expect(Object.keys(stats).filter(key => typeof stats[key] === 'boolean').sort()).toEqual([...CARD_KINDS, 'rulings'].sort())
  })

  it('say a member in small letters, digits and hyphens, whatever the data writes it with', () => {
    expect(said('wild (food)')).toBe('wild-food')
    expect(said('no-food')).toBe('no-food')
    expect(said('promoCA')).toBe('promo-ca')
    expect(said('promoEurope')).toBe('promo-europe')
    expect(said(1023)).toBe('1023')
    for (const family of FAMILIES)
      for (const name of familyNames(family))
        expect(name).toMatch(new RegExp(`^${family}-[a-z0-9]+(-[a-z0-9]+)*$`))
  })

  it('name a member only when it is handed over as the data has it, by its own family', () => {
    expect(memberName('filter-food', 'fish')).toBe('filter-food-fish')
    expect(memberName('filter-food', 'wild (food)')).toBe('filter-food-wild-food')
    expect(memberName('view-card-bonus', 1023)).toBe('view-card-bonus-1023')
    expect(memberName(SHOWN_IN, 'ja')).toBe('language-shown-ja')

    const others = ['Fish', 'fish ', 'wild-food', 'wild food', WORD, '', 'cost', 182, '182', null, undefined, {}, ['fish'], 'constructor',
      '__proto__']
    for (const other of others)
      expect(memberName('filter-food', other)).withContext(JSON.stringify(other)).toBeUndefined()
    // A number is a number: the digits as a string are a visitor's kind of thing, and name nothing.
    expect(memberName('view-card-bonus', '1023')).toBeUndefined()
    expect(memberName('view-card-bird', 1023)).toBeUndefined()
    expect(memberName('view-card-bonus', 182)).toBeUndefined()
    for (const code of ['dk', 'jp', 'EN', 'en-US', WORD])
      expect(memberName(SHOWN_IN, code)).withContext(code).toBeUndefined()
    for (const none of [WORD, 'filter-eggs', 'card-opened-bird', 'constructor', '', null, undefined, 182])
      expect(memberName(none as never, 'fish')).withContext(String(none)).toBeUndefined()
    expect(isFamily('filter-food')).toBeTrue()
    expect(isFamily('filter-food-cost')).toBeFalse()
    expect(isFamily('constructor')).toBeFalse()
  })

  it('know every card by its number: its kind, whether its page ends with the '
    + 'part about the bird, and whether the pack has a plate for it', () => {
    const withPart = [...birdCards, ...HummingbirdCards].filter(card => Object.hasOwn(Sides.birds, card['Scientific name']))
    expect(withPart.length).toBe(Object.keys(Sides.birds).length)
    // The plates' list in the bundle, by card id: what a card of the list is painted from.
    const plate = (id: number) => Object.hasOwn(ExtraAssets.plates, String(id))
    for (const card of birdCards)
      expect(cardOf(card.id)).toEqual({ kind: 'bird', part: Object.hasOwn(Sides.birds, card['Scientific name']), plate: plate(card.id) })
    for (const card of HummingbirdCards)
      expect(cardOf(card.id))
        .toEqual({ kind: 'hummingbird', part: Object.hasOwn(Sides.birds, card['Scientific name']), plate: plate(card.id) })
    for (const card of BonusCards)
      expect(cardOf(card.id)).toEqual({ kind: 'bonus', part: false, plate: false })
    const plates = [...birdCards, ...HummingbirdCards].filter(card => cardOf(card.id).plate)
    expect(plates.length).toBe(Object.keys(ExtraAssets.plates).length)
    expect(plates.length).toBeGreaterThan(0)
    expect(plates.length).toBeLessThan(birdCards.length + HummingbirdCards.length)
    // No number stands for two cards.
    const numbers = [...birdCards, ...HummingbirdCards, ...BonusCards].map(card => card.id)
    expect(new Set(numbers).size).toBe(numbers.length)
    for (const none of [0, 1, -182, 182.5, 99999, NaN, undefined, null, '182'])
      expect(cardOf(none as number)).withContext(String(none)).toBeUndefined()
  })

  // The door for specs (`tryCards`): a spec of the count says which of its cards has the part and
  // which a plate, so that it has a card of each kind whatever the data holds.
  it('take what a spec says of a card\'s part and plate in the place of the two lists, with the data\'s kind, '
    + 'leave every other card and a number no card has as they are, and know every card by the lists again once they are put back', () => {
    /** What the two lists of the bundle say of a card, read here once more. */
    const listed = (card: { id: number, 'Scientific name': string }, kind: CardKind) =>
      ({ kind, part: Object.hasOwn(Sides.birds, card['Scientific name']), plate: Object.hasOwn(ExtraAssets.plates, String(card.id)) })
    const byTheLists = () => {
      for (const card of birdCards)
        expect(cardOf(card.id)).withContext(String(card.id)).toEqual(listed(card, 'bird'))
      for (const card of HummingbirdCards)
        expect(cardOf(card.id)).withContext(String(card.id)).toEqual(listed(card, 'hummingbird'))
      for (const card of BonusCards)
        expect(cardOf(card.id)).withContext(String(card.id)).toEqual({ kind: 'bonus', part: false, plate: false })
    }
    const [bird, second, third] = birdCards
    const [hummingbird] = HummingbirdCards
    const [bonus] = BonusCards
    const NONE = [0, 1, 99999, -bird.id]
    byTheLists()

    try {
      // Each card is said to be what the lists say it is not, and the bonus card and a number no card has to have both.
      const is = { bird: listed(bird, 'bird'), second: listed(second, 'bird'), hummingbird: listed(hummingbird, 'hummingbird') }
      tryCards([
        [bird.id, { part: !is.bird.part, plate: !is.bird.plate }],
        [hummingbird.id, { part: !is.hummingbird.part, plate: !is.hummingbird.plate }],
        [bonus.id, { part: true, plate: true }],
        ...NONE.map(none => [none, { part: true, plate: true }] as const),
      ])
      expect(cardOf(bird.id)).toEqual({ kind: 'bird', part: !is.bird.part, plate: !is.bird.plate })
      expect(cardOf(hummingbird.id)).toEqual({ kind: 'hummingbird', part: !is.hummingbird.part, plate: !is.hummingbird.plate })
      // A bonus card has neither, whatever is said of it, and a number no card has is no card.
      expect(cardOf(bonus.id)).toEqual({ kind: 'bonus', part: false, plate: false })
      for (const none of NONE)
        expect(cardOf(none)).withContext(String(none)).toBeUndefined()
      // Every other card is as the lists have it.
      for (const card of birdCards.slice(1))
        expect(cardOf(card.id)).withContext(String(card.id)).toEqual(listed(card, 'bird'))
      for (const card of HummingbirdCards.slice(1))
        expect(cardOf(card.id)).withContext(String(card.id)).toEqual(listed(card, 'hummingbird'))
      for (const card of BonusCards)
        expect(cardOf(card.id)).withContext(String(card.id)).toEqual({ kind: 'bonus', part: false, plate: false })

      // What is not said of a card stays the lists': the part alone, the plate alone, and nothing.
      tryCards([[bird.id, { part: !is.bird.part }], [second.id, { plate: !is.second.plate }], [third.id, {}]])
      expect(cardOf(bird.id)).toEqual({ ...is.bird, part: !is.bird.part })
      expect(cardOf(second.id)).toEqual({ ...is.second, plate: !is.second.plate })
      expect(cardOf(third.id)).toEqual(listed(third, 'bird'))
      // And what was said before that call is said no more.
      expect(cardOf(hummingbird.id)).toEqual(is.hummingbird)

      // Said as the lists have it, a card is as the lists have it; with no card said, every card is.
      tryCards([[bird.id, { part: is.bird.part, plate: is.bird.plate }]])
      byTheLists()
      tryCards([])
      byTheLists()

      tryCards([[bird.id, { part: !is.bird.part, plate: !is.bird.plate }]])
      expect(cardOf(bird.id)).not.toEqual(is.bird)
    } finally {
      tryCards()
    }
    // Put back: every card by the two lists, as the app has it.
    byTheLists()
  })

  it('read a card\'s number from an address as the router writes it, and nothing else of the address', () => {
    expect(cardNumber('/card/182')).toBe(182)
    expect(cardNumber(`/card/182?find=${WORD}&q=${WORD}`)).toBe(182)
    expect(cardNumber(`/card/2003#${WORD}`)).toBe(2003)
    // What the router takes for a parameter of the segment: the app shows the card, and the number is the card's.
    expect(cardNumber('/card/182;x=1')).toBe(182)
    expect(cardNumber(`/card/182;${WORD}=${WORD};y?find=${WORD}`)).toBe(182)
    for (const none of ['', '/', '/rulings', '/birdle', `/card/${WORD}`, '/card/', '/card/017', '/card/182/more', '/card/1e3', '/card/-182',
      '/card/182.5', '/card/1234567', `/${WORD}/card/182`, 'card/182', '/?find=/card/182', '/card/182;x=1/more', '/card/;182',
      undefined, null])
      expect(cardNumber(none)).withContext(String(none)).toBeUndefined()
  })

  it('find the section of a bird\'s part an element stands in, and the section a place of the part is in', () => {
    const part = document.createElement('div')
    part.innerHTML = `
      <nav><a id="row" href="#range">Range</a></nav>
      <section id="lead"><p><button id="i">i</button></p></section>
      <section id="range"><div><svg><g id="map-osprey-b"></g></svg><button id="about">About this map</button></div></section>
      <section id="${WORD}"><button id="odd">i</button></section>
      <button id="outside">i</button>`

    expect(sectionOf(part.querySelector('#i'))).toBe('lead')
    expect(sectionOf(part.querySelector('#about'))).toBe('range')
    expect(sectionOf(part.querySelector('#outside'))).toBeUndefined()
    // A section the list does not have is no section to the count, whatever its id says.
    expect(sectionOf(part.querySelector('#odd'))).toBeUndefined()
    expect(sectionOf(null)).toBeUndefined()

    expect(sectionAt(part, 'range')).toBe('range')
    expect(sectionAt(part, 'map-osprey-b')).toBe('range')
    expect(sectionAt(part, 'i')).toBe('lead')
    expect(sectionAt(part, WORD)).toBeUndefined()
    expect(sectionAt(part, 'nowhere')).toBeUndefined()
    expect(sectionAt(part, undefined)).toBeUndefined()
  })

  it('know the site a bird is linked on by the site\'s name as a page writes it, and never by an address', () => {
    expect(speciesSite('eBird')).toBe('ebird')
    expect(speciesSite('All About Birds')).toBe('all-about-birds')
    expect(speciesSite('Wikipedia')).toBe('wikipedia')
    // The English article on a page in another language.
    expect(speciesSite('Wikipedia (English)')).toBe('wikipedia')
    for (const other of ['', ' ', WORD, 'Bird', 'https://ebird.org/species/osprey', 'ebird.org', 'all about', 'wiki', 'About All Birds',
      null, undefined])
      expect(speciesSite(other)).withContext(String(other)).toBeUndefined()
  })

  it('know the kind of a file by where it is asked for, and no kind for any other request', () => {
    expect(fileKind('assets/data/i18n/de.json')).toBe('language')
    expect(fileKind('assets/data/bird-side/osprey.json')).toBe('bird-part')
    expect(fileKind('assets/bird-side/map-base.svg')).toBe('bird-part')
    expect(fileKind('assets/data/bird-sightings/index.json')).toBe('sightings')
    expect(fileKind('assets/data/bird-sightings/osprey.json')).toBe('sightings')
    expect(fileKind('assets/data/plates.json')).toBe('plates')
    expect(fileKind('assets/data/plate-boxes.json')).toBe('plates')
    expect(fileKind('assets/data/community-art.json')).toBe('fan-art')
    expect(fileKind('assets/data/species/en.json')).toBe('species')
    expect(fileKind('assets/data/rulings/de.json')).toBe('rulings')
    // The puzzle's code is no file of the data: the shell says that kind itself.
    expect(new Set([...FILE_KINDS].filter(kind => kind !== 'birdle'))).toEqual(new Set([
      'language', 'bird-part', 'sightings', 'plates', 'fan-art', 'species', 'rulings',
    ]))
    for (const other of ['', WORD, 'translations/de.xlsx', 'assets/cards/birds/2.webp', 'assets/data/master.json',
      '/assets/data/i18n/de.json',
      `https://${WORD}.invalid/assets/data/i18n/de.json`, 'assets/data/i18n', 'i18n/de.json', null, undefined, 12, {}])
      expect(fileKind(other as string)).withContext(String(other)).toBeUndefined()
  })

  it('say the maps a page has in one of four words', () => {
    expect(pageMaps(true, true)).toBe('both')
    expect(pageMaps(true, false)).toBe('range')
    expect(pageMaps(false, true)).toBe('sightings')
    expect(pageMaps(false, false)).toBe('none')
  })
})
