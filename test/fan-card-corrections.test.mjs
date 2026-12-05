// Nine fields of the fan-designed promo packs, corrected against the publisher's card files:
// eight slips of punctuation in a power or a flavor text, and one beak direction. Each is
// pinned here with the text it replaced, so that the slip does not come back with a later
// run of the data build, and so that a change to one of these fields is made knowingly.
//
// The JSON is generated from scripts/transform/wingspan-card-list.xlsx, so a failure here is
// corrected in that workbook and the data is built again, never by editing the JSON.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const birds = JSON.parse(readFileSync(new URL('../src/assets/data/master.json', import.meta.url), 'utf8'))

// The six packs of fan-designed cards, by the `Set` their cards carry.
const PACKS = ['promoAsia', 'promoCA', 'promoEurope', 'promoNZ', 'promoUK', 'promoUS']
const fanDesigned = birds.filter(card => PACKS.includes(card.Set))

// A card is looked up by its name and its pack, not by its id: ids are positions in the sorted
// card list and move when a card is added.
const CORRECTED = [
  // A final period the data lacked.
  ['Whiskered Treeswift', 'promoAsia', 'Flavor text',
    'Treeswifts are iridescently mantled, fork-tailed cousins of the true swifts',
    'Treeswifts are iridescently mantled, fork-tailed cousins of the true swifts.'],
  ['Evening Grosbeak', 'promoCA', 'Flavor text',
    'Despite the eastward expansion of its range, this saffron-colored finch remains vulnerable',
    'Despite the eastward expansion of its range, this saffron-colored finch remains vulnerable.'],
  ['New Zealand Rock Wren', 'promoNZ', 'Flavor text',
    'The curious bobbing behavior of these endangered birds remains an adorable mystery',
    'The curious bobbing behavior of these endangered birds remains an adorable mystery.'],
  // A hyphen and a space where the card file has a comma, and where it has a hyphen alone.
  ['Canada Warbler', 'promoCA', 'Flavor text',
    'These energetic warblers build well-hidden nests from leaf litter- root masses, grass, and moss.',
    'These energetic warblers build well-hidden nests from leaf litter, root masses, grass, and moss.'],
  ['Phainopepla', 'promoUS', 'Flavor text',
    'Ornithologists have recorded this striking silky- flycatcher mimicking several other species.',
    'Ornithologists have recorded this striking silky-flycatcher mimicking several other species.'],
  // A size written without the space the card files have between the number and "cm".
  ['Greater Spotted Eagle', 'promoAsia', 'Power text',
    'Draw any number of [card] from the tray with total wingspan less than 45cm and tuck them behind this bird. ' +
    'You may refill the tray before doing so.',
    'Draw any number of [card] from the tray with total wingspan less than 45 cm and tuck them behind this bird. ' +
    'You may refill the tray before doing so.'],
  ['Gyrfalcon', 'promoCA', 'Power text',
    'Draw 3 [card] from the deck. Tuck 1 with wingspan less than 100cm (if available) behind this bird; ' +
    'return the other cards, in any order, to the top of the deck.',
    'Draw 3 [card] from the deck. Tuck 1 with wingspan less than 100 cm (if available) behind this bird; ' +
    'return the other cards, in any order, to the top of the deck.'],
  ['Prairie Falcon', 'promoUS', 'Power text',
    'Tuck 1 [card] from the tray with wingspan less than 65cm behind this bird, ' +
    'or cache 1 [rodent] from the birdfeeder on this bird, if available.',
    'Tuck 1 [card] from the tray with wingspan less than 65 cm behind this bird, ' +
    'or cache 1 [rodent] from the birdfeeder on this bird, if available.'],
  // The rules leaflet of the pack says this card counts both as a bird whose beak points left
  // and as one whose beak points right. `LR` is how the data writes that (Common Loon, Little
  // Grebe and Great Spotted Kiwi have it), and the beak filter lists such a card under each.
  ['American Wigeon', 'promoUS', 'Beak direction', 'L', 'LR'],
]

for (const [name, pack, field, was, is] of CORRECTED) {
  test(`${name}: ${field} is the corrected one`, () => {
    const cards = birds.filter(card => card['Common name'] === name && card.Set === pack)
    assert.equal(cards.length, 1, `${name} should be in ${pack} once`)
    assert.notEqual(cards[0][field], was, `${name}: ${field} is back at the text that was corrected`)
    assert.equal(cards[0][field], is)
  })
}

// The same three kinds of slip, looked for in all 150 cards of the six packs. These are rules
// for these packs only: the cards of other sets write some sizes without the space ("75cm"),
// and a few of their flavor texts end without a period.
test('every power text and flavor text of the fan-designed packs ends its sentence', () => {
  assert.equal(fanDesigned.length, 150)
  // A period, a question mark or an exclamation mark, or one of those inside a closing quotation mark.
  const ended = /[.!?]["”’']?$/
  const open = fanDesigned.flatMap(card => ['Power text', 'Flavor text']
    .filter(field => !ended.test(card[field] ?? ''))
    .map(field => `${card['Common name']}: ${field}: ${JSON.stringify(card[field])}`))
  assert.deepEqual(open, [])
})

test('the fan-designed packs write a size with a space before "cm"', () => {
  const sizes = fanDesigned.flatMap(card => ['Power text', 'Flavor text']
    .flatMap(field => (card[field] ?? '').match(/\d+\s?cm\b/g) ?? []))
  assert.ok(sizes.length >= 4, `expected the packs to name some sizes, found ${sizes.length}`)
  assert.deepEqual(sizes.filter(size => !/^\d+ cm$/.test(size)), [])
})

test('American Wigeon has the beak value the official sets use for a card that counts as both', () => {
  const wigeon = birds.find(card => card['Common name'] === 'American Wigeon')
  const official = birds.filter(card => !PACKS.includes(card.Set) && card['Beak direction'] === wigeon['Beak direction'])
  assert.equal(wigeon['Beak direction'], 'LR')
  assert.ok(official.length > 0, 'no card of the official sets has the value LR')
})
