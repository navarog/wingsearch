// Checks on the card data against the publisher's printed material. Each one exists because
// the data was once wrong in exactly this way. The JSON is generated from the spreadsheets
// under scripts/transform/ and i18n/, so a failure here is fixed there and regenerated,
// never by editing the JSON.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const data = new URL('../src/assets/data/', import.meta.url)
const load = file => JSON.parse(readFileSync(new URL(file, data), 'utf8'))

const bonuses = load('bonus.json')
const byId = Object.fromEntries(bonuses.map(card => [card.id, card]))
const birds = load('master.json')
const hummingbirds = load('hummingbirds.json')
const general = Object.values(load('general.json'))
const rulingsTsv = readFileSync(new URL('../scripts/rulings/rulings.tsv', import.meta.url), 'utf8')

// "4 to 5 birds: 3[point]; 6+ birds: 6[point]" -> [{ from: 4, to: 5, points: 3 }, { from: 6, to: Infinity, points: 6 }]
// Returns null for scoring that is not in bands ("2[point] per bird", "1[point] each").
const bands = vp => {
  const parts = vp.split(';').map(s => s.trim())
  const parsed = parts.map(part => {
    const m = /^(\d+)(?: to (\d+)|(\+))?(?: consecutive)? birds: (\d+)\[point\]$/.exec(part)
    if (!m) return null
    const from = Number(m[1])
    return { from, to: m[3] ? Infinity : Number(m[2] ?? from), points: Number(m[4]) }
  })
  return parts.length > 1 && parsed.every(Boolean) ? parsed : null
}

// The Bonus Cards Update Pack, a PDF of five core bonus cards the publisher released in 2019
// (file WS_BonusCards_UpdatePack.pdf, Wingspan_BonusCards_r5), one card per page. These are
// the scoring lines as printed on those pages, for the three cards where the data agrees with
// it and no other source disagrees. Anatomist and Photographer are on those pages too, but were
// reprinted with the Asia expansion, and no source at hand shows the reprints' points; see below.
const UPDATE_PACK = {
  'Oologist': '7 to 8 birds: 3[point]; 9+ birds: 6[point]',
  'Rodentologist': '2[point] per bird',
  'Ecologist': '2[point] per bird',
}

for (const [name, vp] of Object.entries(UPDATE_PACK)) {
  test(`${name} scores as printed in the Bonus Cards Update Pack`, () => {
    const card = bonuses.find(c => c['Bonus card'] === name)
    assert.ok(card, `no bonus card named ${name}`)
    assert.equal(card.VP, vp)
  })
}

// Unsettled: the sources disagree, so the data is left as it is, and this test fails when
// someone changes it, so that the change comes with its evidence.
// - Photographer: the Update Pack prints "6+ birds: 6"; the data has said 7 since 2020. The Asia
//   expansion reprinted the card with a longer word list, and no source at hand shows the
//   reprint's points. In 2022 a player asked on the Asia page why the reprinted Anatomist pays 6
//   for 4+ birds instead of 7, and the publisher answered "7 points is how the card was printed,
//   so that is the value now", so a reprint can differ from the Update Pack. Danish, Spanish,
//   French and Dutch print 3 and 6; German and Lithuanian 4 and 7; Portuguese 3 and 7.
// - Anatomist: the Update Pack and the data say 7 for 4+ birds; the 2022 exchange above leaves
//   open whether the Asia reprint prints 6. Lithuanian prints 6.
const UNSETTLED = {
  1023: ['Photographer', '4 to 5 birds: 3[point]; 6+ birds: 7[point]'],
  1000: ['Anatomist', '2 to 3 birds: 3[point]; 4+ birds: 7[point]'],
}

for (const [id, [name, vp]] of Object.entries(UNSETTLED)) {
  test(`${name}'s points stay as they are until a printed card settles them`, () => {
    assert.equal(byId[id]?.['Bonus card'], name)
    assert.equal(byId[id].VP, vp)
  })
}

// A count of birds must fall in one band only, and a higher band must be worth more.
const OVERLAP_EXCEPTIONS = {
  // "5 to 6 birds" and "6+ birds" both contain 6. No publisher PDF at hand prints this card,
  // so the data is left as it is until someone reads a printed copy.
  1001: 'Backyard Birder: not checked against a printed card',
}

test('the score bands of a bonus card do not overlap, and pay more as they go up', () => {
  const bad = []
  let checked = 0
  for (const card of bonuses) {
    if (!card.VP) continue
    const b = bands(card.VP)
    if (!b) continue
    checked++
    const problems = []
    for (let i = 1; i < b.length; i++) {
      if (b[i].from <= b[i - 1].to) problems.push(`band ${i + 1} starts inside band ${i}`)
      if (b[i].points <= b[i - 1].points) problems.push(`band ${i + 1} does not pay more than band ${i}`)
    }
    if (problems.length && !OVERLAP_EXCEPTIONS[card.id]) bad.push(`${card.id} ${card['Bonus card']}: ${card.VP} (${problems.join(', ')})`)
    if (!problems.length && OVERLAP_EXCEPTIONS[card.id]) bad.push(`${card.id} is listed as an exception but is fine now; remove it`)
  }
  assert.ok(checked >= 29, `only ${checked} cards scored in bands; did the VP format change?`)
  assert.deepEqual(bad, [])
})

// A translation whose bird counts are the same as the English card's prints the English
// points too, unless the local edition printed something else. Every entry below differs from
// the English card and has not been checked against a printed card in that language; each is
// either a local printing or a mistake in the sheet. The unsettled cards above are left out:
// while English itself is in doubt, a translation that disagrees with it proves nothing.
const TRANSLATION_EXCEPTIONS = {
  'de 1009': 'Diet Specialist: 8 points for 4+ birds, English 6',
  'de 1040': 'Endangered Species Protector: the VP cell holds explanatory text',
  'fr 1008': 'Citizen Scientist: 7 points for 7+ birds, English 6',
  'lt 1017': 'Historian: 3 points per bird, English 2',
  'pl 1007': 'Cartographer: 8 points for 4+ birds, English 7',
  'pt 1016': 'Forester: 5 points for 5 birds, English 8',
}

test('a translation that keeps the English bird counts keeps the English points', () => {
  const pointsOf = vp => [...vp.matchAll(/(\d+)\s*\[point\]/g)].map(m => m[1])
  const countsOf = vp => [...vp.replace(/\d+\s*\[point\]/g, '').matchAll(/\d+/g)].map(m => m[0])
  const dir = new URL('i18n/', data)
  const bad = []
  const seen = new Set()
  for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
    const lang = file.slice(0, -'.json'.length)
    for (const [id, card] of Object.entries(load(`i18n/${file}`).bonuses ?? {})) {
      const english = byId[id]?.VP
      if (!card.VP || !english || UNSETTLED[id]) continue
      if (countsOf(card.VP).join() !== countsOf(english).join()) continue
      const key = `${lang} ${id}`
      const differs = pointsOf(card.VP).join() !== pointsOf(english).join()
      if (differs) seen.add(key)
      if (differs && !TRANSLATION_EXCEPTIONS[key]) bad.push(`${key}: ${JSON.stringify(card.VP)}, English ${JSON.stringify(english)}`)
    }
  }
  for (const key of Object.keys(TRANSLATION_EXCEPTIONS)) {
    if (!seen.has(key)) bad.push(`${key} is listed as an exception but now matches English; remove it`)
  }
  assert.deepEqual(bad, [])
})

test('no English card text has a raw line break (the app needs <br>)', () => {
  const bad = []
  for (const [file, cards] of [['bonus.json', bonuses], ['master.json', birds], ['hummingbirds.json', hummingbirds]]) {
    for (const card of cards) {
      for (const [field, value] of Object.entries(card)) {
        if (typeof value === 'string' && /[\r\n]/.test(value)) bad.push(`${file} ${card.id} ${field}`)
      }
    }
  }
  for (const ruling of general) {
    if (/[\r\n]/.test(ruling.text)) bad.push(`general.json ${ruling.id}`)
  }
  assert.deepEqual(bad, [])
})

// Wingspan Pocket has its own cards, its own main actions and no birdfeeder; wingsearch carries
// none of them. Both rulings once taken from the Pocket page were wrong for Wingspan. One told
// Wingspan players that their lay eggs action puts eggs on different birds, which is Pocket's
// action; the base rulebook (p. 8) says "You can lay eggs on any combination of birds (including
// all on 1 bird)". It is kept for its second sentence, which is true in both games. The other,
// 20260816, turned an answer about Pocket's food decks into a rule about the birdfeeder, and was
// removed (rejections.json). So every ruling sourced from that page is listed here, after its
// text was read against the Wingspan rulebook. A new one fails until someone has done the same.
const POCKET_RULINGS_READ = {
  '20260814': 'When a power lets you lay more than one [egg], you may lay them all on the same bird, up to that bird\'s [egg] limit.',
}

test('every ruling taken from the Wingspan Pocket page has been read against the Wingspan rules', () => {
  const pocket = rulingsTsv.split('\n').map(line => line.split('\t'))
    .filter(row => /\/wingspan-pocket\//.test(row[4] ?? ''))
    .map(row => [row[0], row[3]])
  assert.deepEqual(Object.fromEntries(pocket), POCKET_RULINGS_READ)
})

test('no ruling says the lay eggs action puts eggs on different birds', () => {
  const texts = [
    ...general.map(r => [r.id, r.text]),
    ...[...birds, ...hummingbirds, ...bonuses].flatMap(card => (card.rulings ?? []).map(r => [r.id, r.text])),
  ]
  const bad = texts.filter(([, text]) => /different birds/i.test(text) && /lay eggs action/i.test(text))
  assert.deepEqual(bad, [])
})

test('no ruling cites a comment that rejections.json records as unpublishable', () => {
  const { rejections } = JSON.parse(readFileSync(new URL('../scripts/rulings/rejections.json', import.meta.url), 'utf8'))
  assert.ok(rejections.length > 30, `only ${rejections.length} rejections; did the file change shape?`)
  const rejected = new Set(rejections.map(r => r.comment).filter(Boolean))
  const bad = rulingsTsv.split('\n').map(line => line.split('\t'))
    .filter(row => rejected.has(/#comment-(\d+)/.exec(row[4] ?? '')?.[1]))
    .map(row => `${row[0]} ${row[1] || row[2]}: ${row[4]}`)
  assert.deepEqual(bad, [])
})
