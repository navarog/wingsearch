// Checks on the card data against the publisher's printed material. Each one exists because
// the data was once wrong in exactly this way. The JSON is generated from the spreadsheets
// under scripts/transform/ and i18n/, so a failure here is fixed there and regenerated,
// never by editing the JSON.
// Six checks are of another kind and say so where they stand: the points of Horsfield's Bushlark,
// a habitat, a food cost or a facing of four other birds, and the facing of the Inca Tern were
// read on no printed card.
// So do the checks of the appendix entry about caching food, which stands on Mountain Chickadee
// and not on Mourning Dove: the publisher's appendix was not read for it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'

const data = new URL('../src/assets/data/', import.meta.url)
const load = file => JSON.parse(readFileSync(new URL(file, data), 'utf8'))

const bonuses = load('bonus.json')
const byId = Object.fromEntries(bonuses.map(card => [card.id, card]))
const birds = load('master.json')
const hummingbirds = load('hummingbirds.json')
const general = Object.values(load('general.json'))
const rulingsTsv = readFileSync(new URL('../scripts/rulings/rulings.tsv', import.meta.url), 'utf8')
// The comments of the publisher's pages that the rulings were read from, as they were fetched.
const comments = JSON.parse(readFileSync(new URL('../scripts/rulings/stonemaier-comments.json', import.meta.url), 'utf8')).comments

// An answer of the publisher among the kept comments, by the number of its comment, with the
// player's comment it answers.
const exchange = id => {
  const answer = comments[id]
  assert.ok(answer, `comment ${id} is not among the kept comments`)
  assert.equal(answer.author, 'Jamey Stegmaier', `comment ${id} is not the publisher's`)
  const question = comments[answer.parent]
  assert.ok(question, `comment ${id} answers comment ${answer.parent}, which is not among the kept comments`)
  return { answer: answer.text, question: question.text }
}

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
// the scoring lines as printed on those pages, for four of the five cards. The fifth is
// Anatomist, whose row agrees with its page too and has a test of its own below.
const UPDATE_PACK = {
  'Oologist': '7 to 8 birds: 3[point]; 9+ birds: 6[point]',
  'Rodentologist': '2[point] per bird',
  'Ecologist': '2[point] per bird',
  'Photographer': '4 to 5 birds: 3[point]; 6+ birds: 6[point]',
}

for (const [name, vp] of Object.entries(UPDATE_PACK)) {
  test(`${name} scores as printed in the Bonus Cards Update Pack`, () => {
    const card = bonuses.find(c => c['Bonus card'] === name)
    assert.ok(card, `no bonus card named ${name}`)
    assert.equal(card.VP, vp)
  })
}

// Photographer paid 7 points for 6+ birds in this data from 2020 to December 2026. The line
// was typed by hand, and no printed card that was read shows a 7. Three readings of printed
// cards say 6:
// - the Update Pack above, page 3, in the text of the PDF: "4 to 5 birds: 3", "6+ birds: 6";
// - the card of the Asia expansion, which printed Photographer again with a longer list of
//   words, in English: the publisher's own photo of four bonus cards in the design diary on its
//   page of the expansion (stonemaiergames.com/games/wingspan/wingspan-asia/, the entry of
//   11 October 2022) shows "4 to 5 birds: 3" and "6+ birds: 6";
// - the same card in French, on a player's photo in a report, dated 26 March 2023, of a game
//   played with the Asia box alone: "4 à 5 oiseaux : 3", "6+ oiseaux : 6". The report also says
//   in words that the card scored 6 points.
// The publisher has said the number as well. Ruling 20220610 under the card rests on an answer
// of 10 June 2022 on the publisher's rules page, to a player who asked about "the photographer
// bonus card that gives you 6 points for 6+ birds". The answer is in the comments this
// repository keeps, and the test below reads it there, by the number of its comment: the
// rulings are curated, and the points do not hang on which ruling cites the answer.
// Danish, Spanish, French and Dutch say 3 and 6 with the English counts of birds, and Portuguese
// was corrected with the English row (no Portuguese card was read for it, so the line is on the
// record of aligned lines, i18n/aligned-with-english.json). Polish counts other birds (5 to 6, 7+)
// and pays 3 and 6. German and Lithuanian have a test of their own below.
test('Photographer pays 6 points for 6+ birds, as its printed cards and the publisher say', () => {
  const card = byId[1023]
  assert.equal(card?.['Bonus card'], 'Photographer')
  assert.notEqual(card.VP, '4 to 5 birds: 3[point]; 6+ birds: 7[point]',
    'Photographer is back at 7 points for 6+ birds, which no printed card that was read shows')
  assert.equal(card.VP, '4 to 5 birds: 3[point]; 6+ birds: 6[point]')

  const { answer, question } = exchange(53061)
  assert.match(answer, /6 or more birds that meet this requirement, gain a total of 6 points/)
  assert.match(question, /photographer bonus card that gives you 6 points for 6\+ birds/)
})

// German and Lithuanian said 4 and 7 points for the English counts of birds until December 2026:
// "4 - 5 Vögel: 4[point]; 6+ Vögel: 7[point]" and "4–5 paukščiai: 4[point]; 6+ paukščiai: 7[point]".
// Each line has stood in the repository since the commit that brought the language's points lines
// (German in July 2023, Lithuanian in January 2025), when the English row said 3 and 7. The 4 was
// never the English number, and nothing in the repository says where either line was read. The
// lines below were not read on a card when they were written either: they are the English card's
// numbers, written by a script in the words the language's own cards use for such a line (Large
// Bird Specialist and Passerine Specialist, which score in the same bands).
// Whether a printed card of the language has been read since is not said here, so that this
// comment does not have to follow: i18n/aligned-with-english.json lists a line for as long as none
// was, and LINES of aligned-with-english.test.mjs says where a line that has left that record was
// read. A printed card that says something else is a reason to change a line here.
const PHOTOGRAPHER_TRANSLATED = {
  de: '4 - 5 Vögel: 3[point]; 6+ Vögel: 6[point]',
  lt: '4–5 paukščiai: 3[point]; 6+ paukščiai: 6[point]',
}

for (const [language, line] of Object.entries(PHOTOGRAPHER_TRANSLATED)) {
  test(`${language}: Photographer pays 3 points for 4 to 5 birds and 6 for 6+ birds, as the English card does`, () => {
    const card = load(`i18n/${language}.json`).bonuses[1023]
    assert.equal(card?.['English name'], 'Photographer')
    const rows = card.VP.split(';').map(row => row.trim())
    assert.equal(rows.length, 2, `two scoring rows: ${card.VP}`)
    assert.match(rows[0], /^4\D+5\D+: 3\[point\]$/, 'the row for 4 to 5 birds pays 3 points')
    assert.match(rows[1], /^6\+\D+: 6\[point\]$/, 'the row for 6+ birds pays 6 points')
    assert.equal(card.VP, line)
  })
}

// Anatomist has two printings with different points, and the data has one row for the card.
// The row keeps what the base game's card prints: 7 points for 4+ birds, which is also what
// page 2 of the Update Pack prints. The Asia expansion printed the card again, and three
// players wrote to the publisher that its card pays 6 for 4+ birds. The publisher answered
// each, and the three exchanges are in the kept comments:
// - 11 December 2022, on its page of the expansion: "7 points is how the card was printed, so
//   that is the value now."
// - 28 December 2022, on its rules page: "It's something we didn't intend, but it happened, and
//   we're saying that's the official version of the card now."
// - 10 January 2023, on its page of the expansion: "It was unintentional, so you could play
//   with either, but we're officially saying the most recent card is the real card."
// So the first answer says 7, and the two later ones call the Asia printing the official card.
// No printed card of the Asia expansion was read for this card. The row stays at 7, the number
// of the printing that was read, and the row's note and ruling 20230110 under the card name the
// 6 of the Asia printing. The note is the English one: a language that has a note of its own
// for the card (German, Lithuanian, Polish, Portuguese, Ukrainian) shows that note, and the
// ruling in English under it, so in those five the ruling is the one place on the card's page
// that says what the Asia printing pays. That is why this test, unlike Photographer's, holds a
// ruling by its id: a curation of the rulings that merges or rewords 20230110 fails here until
// the ruling that then says it is named. Lithuanian says 6 (TRANSLATION_EXCEPTIONS below).
test('Anatomist keeps the points of the base game\'s card, and says what the Asia printing pays', () => {
  const card = byId[1000]
  assert.equal(card?.['Bonus card'], 'Anatomist')
  assert.equal(card.VP, '2 to 3 birds: 3[point]; 4+ birds: 7[point]')
  assert.match(card.Note, /The Asia expansion's printing of this card gives 6 points for 4\+ birds\./)

  const first = exchange(57453)
  assert.match(first.question, /Why is the 4\+ bird points 6 instead of 7 for the Anatomist in the Asia expansion version\?/)
  assert.match(first.answer, /7 points is how the card was printed, so that is the value now/)
  const second = exchange(57714)
  assert.match(second.question, /The Asia Expansion version of the Anatomist card went from 7 points down to to 6 points/)
  assert.match(second.answer, /we're saying that's the official version of the card now/)
  const third = exchange(58045)
  assert.match(third.question, /for 4\+ birds, the point value on the Asia replacement card is worth 6 points/)
  assert.match(third.answer, /we're officially saying the most recent card is the real card/)

  const ruling = card.rulings.find(r => r.id === '20230110')
  assert.ok(ruling,
    'ruling 20230110 is no longer under Anatomist: name the ruling under the card that now says what the Asia printing pays')
  assert.match(ruling.text, /reprinted in the Asia expansion with 6 points instead of 7 for 4\+ birds/)
})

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
// either a local printing or a mistake in the sheet.
const TRANSLATION_EXCEPTIONS = {
  'de 1009': 'Diet Specialist: 8 points for 4+ birds, English 6',
  'fr 1008': 'Citizen Scientist: 7 points for 7+ birds, English 6',
  'lt 1017': 'Historian: 3 points per bird, English 2',
  'pl 1007': 'Cartographer: 8 points for 4+ birds, English 7',
  'pt-BR 1016': 'Forester: 5 points for 5 birds, English 8',
  // One of the three cards the Asia expansion printed again (see its test above); the others are
  // Photographer and Cartographer.
  'lt 1000': 'Anatomist: 6 points for 4+ birds, English 7; 6 is what the Asia printing pays',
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
      if (!card.VP || !english) continue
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

// Horsfield's Bushlark (card 297, Oceania expansion) is worth 3 points in this data, and the 3 was
// not read on the printed card: no printed card and no file of the publisher's was read for it.
// What it rests on:
// - a visitor's report to this repository (issue 202, 8 December 2026), which says that the card's
//   value is 3 and not the 2 the site showed;
// - the Wingspan Wiki's page for the card (wingspan.miraheze.org/wiki/Horsfield%27s_Bushlark, read
//   on 8 December 2026), which players write: "Points 3", with the wingspan, the egg limit and the
//   nest this data has (22 cm, 2 eggs, ground). On eight other cards of the expansion that were
//   looked at, that wiki's points and wingspan were this data's;
// - this repository itself, which said 3 once before. The row came with 2 points in October 2020.
//   Commit f5c20d0c (12 January 2025) made it 3, and its message says of the card: "in the game it
//   scores 3 when played instead of 2". Commit f2399b4862 (14 October 2025) brought the fan-designed
//   promo packs and a spreadsheet that was changed in many places, and with it the 2 came back.
//   The commit's message has no word on it. All 446 birds the data had before that commit are in
//   the data after it, five of them under a name that is written another way, and this is the
//   one whose points changed. The data said 2 from then until December 2026.
// So a spreadsheet that is brought in whole can bring the 2 once more, and this test is what says
// so then. Whoever reads another number on the printed card changes the cell (the sheet Birds of
// scripts/transform/wingspan-card-list.xlsx), makes the data again, and writes here where the
// number was read.
test('Horsfield\'s Bushlark is worth 3 points, as a visitor and the Wingspan Wiki say (no printed card was read)', () => {
  // Found by its name and not by its id: an id is a place in the sorted list, and a spreadsheet
  // that brings the 2 back can bring birds that move it. The test then still speaks of the points.
  const card = birds.find(bird => bird['Common name'] === 'Horsfield\'s Bushlark')
  assert.ok(card, 'the card data has no bird named Horsfield\'s Bushlark')
  assert.notEqual(card['Victory points'], 2,
    'Horsfield\'s Bushlark is back at 2 points, the number this data had until December 2026')
  assert.equal(card['Victory points'], 3)
})

// Four more birds have a value in this data that was not read on the printed card: no printed card
// and no file of the publisher's was read for any of them. Each value is the one this data had
// until commit f2399b4862 (14 October 2025), the commit that put the Bushlark's 2 back (above), and
// it is the value on the Wingspan Wiki's page for the card, which players write. The four pages
// were read on 8 December 2026, and the number after each address is the page's revision then.
// - Green Bee-Eater (card 398, Asia expansion) lives in forest and grassland. Its row came with
//   those two habitats in commit 677f82b5d1 (31 October 2022), and f2399b4862 added the wetland.
//   wingspan.miraheze.org/wiki/Green_Bee-Eater (6261).
// - Eurasian Hobby (card 111, European expansion) costs one food, an invertebrate or a rodent, and
//   has the star of a cost that can be paid another way. The row said so from the first commit of
//   this data (3 September 2020). f2399b4862 took the slash away and made the total 2: an
//   invertebrate and a rodent. wingspan.miraheze.org/wiki/Eurasian_Hobby (6206).
// - Purple Martin (card 192, base game) faces left. The data has said which way a bird faces since
//   commit e15c3af056 (3 November 2022), which said left, and f2399b4862 said right.
//   wingspan.miraheze.org/wiki/Purple_Martin (6976).
// - Gould's Finch (card 289, Oceania expansion) faces right. Commit e15c3af056 said right, and
//   f2399b4862 said left. wingspan.miraheze.org/wiki/Gould%27s_Finch (6241). The card of the bird
//   in the Fan Art Pack faces right in this data too, so the bird's page has no line about a beak
//   that faces another way on that card.
// The message of f2399b4862 has no word on any of the four. The data said the other value from
// that commit until December 2026.
// So a spreadsheet that is brought in whole can bring any of them back, as with the Bushlark, and
// these tests are what says so then. Whoever reads another value on a printed card changes the
// cell (the sheet Birds of scripts/transform/wingspan-card-list.xlsx), makes the data again, and
// writes here where the value was read.
// Each bird is found by its name and not by its id, for the reason given at the Bushlark's test.
const birdNamed = name => {
  const card = birds.find(bird => bird['Common name'] === name)
  assert.ok(card, `the card data has no bird named ${name}`)
  return card
}

test('Green Bee-Eater lives in forest and grassland, as the data said until October 2025 and the Wingspan Wiki says (no printed card was read)', () => {
  const card = birdNamed('Green Bee-Eater')
  assert.ok(!card.Wetland,
    'Green Bee-Eater is back in the wetland, where this data had it from October 2025 to December 2026')
  assert.deepEqual(['Forest', 'Grassland', 'Wetland'].filter(habitat => card[habitat]), ['Forest', 'Grassland'])
})

test('Eurasian Hobby costs one food, an invertebrate or a rodent, as the data said until October 2025 and the Wingspan Wiki says (no printed card was read)', () => {
  const card = birdNamed('Eurasian Hobby')
  assert.notEqual(card['Total food cost'], 2,
    'Eurasian Hobby is back at two food, an invertebrate and a rodent, which this data said from October 2025 to December 2026')
  const foods = ['Invertebrate', 'Seed', 'Fish', 'Fruit', 'Rodent', 'Nectar', 'Wild (food)']
  assert.deepEqual(Object.fromEntries(foods.filter(food => card[food]).map(food => [food, card[food]])), { Invertebrate: 1, Rodent: 1 })
  assert.equal(card['/ (food cost)'], '/', 'the cost is one of the two foods, which the slash says')
  assert.equal(card['* (food cost)'], '*')
  assert.equal(card['Total food cost'], 1)
})

test('Purple Martin faces left, as the data said until October 2025 and the Wingspan Wiki says (no printed card was read)', () => {
  const card = birdNamed('Purple Martin')
  assert.notEqual(card['Beak direction'], 'R',
    'Purple Martin faces right again, as this data had it from October 2025 to December 2026')
  assert.equal(card['Beak direction'], 'L')
})

test('Gould\'s Finch faces right, as the data said until October 2025 and the Wingspan Wiki says (no printed card was read)', () => {
  const card = birdNamed('Gould\'s Finch')
  assert.notEqual(card['Beak direction'], 'L',
    'Gould\'s Finch faces left again, as this data had it from October 2025 to December 2026')
  assert.equal(card['Beak direction'], 'R')
  // The line of the bird's page about the beak of its Fan Art Pack card goes by these two.
  assert.equal(card['Fan art beak direction'], 'R')
})

// The Inca Tern (card 638, Americas expansion) faces neither way in this data, and that was not
// read on the printed card: no printed card and no file of the publisher's that shows this card
// was read.
// What it rests on:
// - a report to this repository (issue 114): it was reported on 12 December 2026 by a visitor,
//   asked how the printed card shows the bird, that the bird faces straight ahead;
// - the printed rules of the Oceania expansion (p. 11), by which a bird whose beak points straight
//   ahead counts neither for the goal of beaks pointing left nor for the goal of beaks pointing
//   right. The list of such birds that follows there ends with that expansion's birds, and no
//   printed list of the Americas expansion's was found, so no printed list that was read names
//   this card.
// The row came facing right in commit 96cb6966db (24 January 2026), which brought the Americas
// expansion's birds, and the data said right until December 2026.
// So a spreadsheet that is brought in whole can bring the right back, and this test is what says
// so then. Whoever reads the printed card writes here where the facing was read, and where the
// beak points to a side changes the cell (the sheet Birds of
// scripts/transform/wingspan-card-list.xlsx) and makes the data again.
test('Inca Tern faces neither way, on a visitor\'s report that the bird faces straight ahead (no printed card was read)', () => {
  const card = birdNamed('Inca Tern')
  assert.notEqual(card['Beak direction'], 'R',
    'Inca Tern faces right again, as this data had it from January to December 2026')
  assert.equal(card['Beak direction'], 'N')
})

// The appendix entry about caching food stands on Mountain Chickadee (card 171, base game) and not
// on Mourning Dove (card 172, base game), the card after it in the list. Until December 2026 the
// English data had it the other way round: Mourning Dove, whose power is "Lay 1 [egg] on this
// bird.", carried the entry, and Mountain Chickadee, whose power is "Cache 1 [seed] from the supply
// on this bird.", carried none. The entry stood in the Dove's row, directly under the Chickadee's
// empty one, from the first commit that holds appendix entries (aebe3f8e, 6 September 2020).
// The publisher's appendix was not read: no printed appendix and no file of the publisher's was
// consulted for this. (Read since: the printed appendix of the base game names Mountain Chickadee
// among the five birds of this entry, p. 7, and Mourning Dove among four birds that lay an egg on
// themselves and have no entry, p. 8.) What the place of the entry rests on:
// - the entry and the powers. The entry is about caching and speaks of several birds: "The birds
//   with these powers are known for caching extra food and saving it for later." Mountain
//   Chickadee caches a seed. The four other birds that have its power, word for word, carry the
//   entry: Carolina Chickadee, Juniper Titmouse, Red-Breasted Nuthatch and White-Breasted
//   Nuthatch. None of the three other birds that have Mourning Dove's power, word for word,
//   carries an entry: California Quail, Northern Bobwhite and Scaled Quail;
// - four translations. In the Danish, the French, the Lithuanian and the Polish data Mountain
//   Chickadee carries the appendix entry that the language's Carolina Chickadee carries, which
//   has the same power, and Mourning Dove carries none. They had it so while the English data
//   had the entry on the Dove. The Portuguese data had its entry on the Dove, as the English
//   had, and was moved with it.
// The tests after the Portuguese one hold those four languages to that, so that this comment
// cannot go on naming them once it is no longer so. Whoever reads the printed appendix and finds
// the entry placed another way changes the cell (the sheet Birds of
// scripts/transform/wingspan-note-list.xlsx; for Portuguese the sheet Birds of i18n/pt-BR.xlsx),
// makes the data again, and writes here where it was read.
// Each bird is found by its name and not by its id, for the reason given at the Bushlark's test.
const CACHES_A_SEED = 'Cache 1 [seed] from the supply on this bird.'
const LAYS_AN_EGG = 'Lay 1 [egg] on this bird.'
const CACHE_A_SEED = ['Carolina Chickadee', 'Juniper Titmouse', 'Mountain Chickadee', 'Red-Breasted Nuthatch', 'White-Breasted Nuthatch']
const LAY_AN_EGG = ['California Quail', 'Mourning Dove', 'Northern Bobwhite', 'Scaled Quail']
// How the entry begins, in English.
const CACHING_ENTRY = 'The birds with these powers are known for caching extra food and saving it for later.'

// A bird's row in a language file, by the English name the row carries; a file has no row for a
// bird of which it has no text.
const translated = language => {
  const rows = Object.values(load(`i18n/${language}.json`).birds)
  return name => rows.find(row => row['English name'] === name)
}

test('the appendix entry about caching food is on Mountain Chickadee, which caches a seed, and not on Mourning Dove, which lays an egg (the publisher\'s appendix was not read)', () => {
  for (const name of CACHE_A_SEED) assert.equal(birdNamed(name)['Power text'], CACHES_A_SEED, `${name} has another power than the one this test knows it by`)
  for (const name of LAY_AN_EGG) assert.equal(birdNamed(name)['Power text'], LAYS_AN_EGG, `${name} has another power than the one this test knows it by`)
  assert.ok(!birdNamed('Mourning Dove').Note,
    'Mourning Dove carries an appendix entry again, as it did in this data until December 2026, when it carried the entry about caching food')
  assert.ok(birdNamed('Mountain Chickadee').Note,
    'Mountain Chickadee has no appendix entry again, as in this data until December 2026')
  for (const name of CACHE_A_SEED) {
    const note = birdNamed(name).Note
    assert.ok(note && note.startsWith(CACHING_ENTRY), `${name} caches a seed and does not carry the entry about caching food`)
    assert.equal(note, birdNamed('Carolina Chickadee').Note, `${name} carries another text than Carolina Chickadee, which has the same power`)
  }
  for (const name of LAY_AN_EGG) assert.ok(!birdNamed(name).Note, `${name} lays an egg and carries an appendix entry`)
})

test('the Portuguese appendix entry about caching food is on Mountain Chickadee and not on Mourning Dove', () => {
  const row = translated('pt-BR')
  const entry = row('Carolina Chickadee')?.Note
  assert.ok(entry, 'the Portuguese data has no appendix entry on Carolina Chickadee, which this test takes the entry about caching food from')
  assert.ok(!row('Mourning Dove')?.Note,
    'the Portuguese Mourning Dove carries an appendix entry again, as it did until December 2026, when it carried the entry about caching food')
  assert.equal(row('Mountain Chickadee')?.Note, entry,
    'the Portuguese Mountain Chickadee does not carry the entry that Carolina Chickadee, which has the same power, carries')
})

for (const [language, name] of Object.entries({ da: 'Danish', fr: 'French', lt: 'Lithuanian', pl: 'Polish' })) {
  test(`the ${name} data, which the place of the English entry about caching food rests on, has its entry on Mountain Chickadee and none on Mourning Dove`, () => {
    const row = translated(language)
    assert.ok(row('Mountain Chickadee')?.Note,
      `the ${name} data has no appendix entry on Mountain Chickadee: the comment above names it as a ground, and no longer may`)
    assert.equal(row('Mountain Chickadee').Note, row('Carolina Chickadee')?.Note,
      `the ${name} Mountain Chickadee does not carry the entry that Carolina Chickadee, which has the same power, carries: the comment above says that it does`)
    assert.ok(!row('Mourning Dove')?.Note,
      `the ${name} data has an appendix entry on Mourning Dove: the comment above names it as a ground, and no longer may`)
  })
}

// The tests from here to the one about raw line breaks hold appendix entries to the printed
// appendix of their box: the base game's, the European expansion's, the Oceania expansion's and
// Asia's, and after them the Americas expansion's. The entries of the birds of the first four
// boxes were held against it in December 2026, word for word, and each test says which box and
// which page its entries were read on. The birds of the Americas expansion showed no entry until
// then, and the comment over their tests says what they carry. No other
// printing of the appendix was read. An entry is the field Note of a bird; a symbol of the print
// is the site's word in square brackets. Each bird is found by its name and not by its id, for
// the reason given at the Bushlark's test. Whoever reads another word in the printed appendix
// changes the cell (the sheet Birds of scripts/transform/wingspan-note-list.xlsx), makes the
// data again, and writes here where it was read.
const entryOf = name => {
  const note = birdNamed(name).Note
  assert.ok(note, `${name} has no appendix entry`)
  return note
}
// Every appendix entry of the English data, to say of a slip that it is gone from all of them.
const everyEntry = birds.map(bird => bird.Note).filter(Boolean)
const noEntrySays = (words, why) => {
  const still = birds.filter(bird => bird.Note && bird.Note.includes(words)).map(bird => bird['Common name'])
  assert.deepEqual(still, [], `"${words}" ${why}`)
}

// Four entries had a slip of typing that the printed appendix does not have.
// - Masked Lapwing (Oceania expansion, p. 6): "Remove each die from he birdfeeder" for "from the
//   birdfeeder".
// - Coal Tit (European expansion, p. 5): "end-ofround goals" for "end-of-round goals". The print
//   breaks the word at a line's end, after "end-of-".
// - Common Little Bittern and Squacco Heron (European expansion, p. 7): "If no with [card] that
//   habitat" for "If no [card] with that habitat": the symbol and the word after it had changed
//   places.
test('four appendix entries are without their slips of typing, as the printed appendix has them', () => {
  assert.ok(everyEntry.length > 0)
  assert.ok(entryOf('Masked Lapwing').includes('Remove each die from the birdfeeder as you gain food.'),
    'Masked Lapwing\'s entry does not say "Remove each die from the birdfeeder as you gain food."')
  noEntrySays('from he birdfeeder', 'is the slip Masked Lapwing\'s entry had until December 2026')
  assert.ok(entryOf('Coal Tit').includes('for the purposes of end-of-round goals,'),
    'Coal Tit\'s entry does not say "for the purposes of end-of-round goals,"')
  noEntrySays('end-ofround', 'is the slip Coal Tit\'s entry had until December 2026')
  for (const name of ['Common Little Bittern', 'Squacco Heron']) {
    assert.equal(entryOf(name), 'If no [card] with that habitat is available, do not gain anything.')
  }
  noEntrySays('If no with', 'is the slip the entries of Common Little Bittern and Squacco Heron had until December 2026')
})

// Three entries of the Oceania expansion had the print's words and lacked one sentence of the
// printed passage, each a bird with a passage of its own.
// - Emu (p. 5): the passage begins "You must gain all seeds available from the birdfeeder."
// - Kea (p. 10): the passage ends "Among all the bonus cards drawn using this bird’s power, you
//   keep only 1."
// - Southern Cassowary (p. 10): after the sentence about the egg cost the passage says "The
//   discarded bird’s eggs, cached food, and tucked cards are all discarded with it."
test('the appendix entries of Emu, Kea and Southern Cassowary have the sentence of the printed appendix that they lacked', () => {
  assert.equal(entryOf('Emu'),
    'You must gain all seeds available from the birdfeeder. Do not discard any seed tokens; they must be distributed to other players.')
  assert.ok(entryOf('Kea').endsWith(
    ' This is a one-time decision. Among all the bonus cards drawn using this bird’s power, you keep only 1.'),
  'Kea\'s entry does not end with the sentence about keeping only 1 of the bonus cards drawn')
  assert.ok(entryOf('Southern Cassowary').includes(
    ' but not the egg cost. The discarded bird’s eggs, cached food, and tucked cards are all discarded with it. You may play the cassowary in an empty space,'),
  'Southern Cassowary\'s entry does not say, after the egg cost, what becomes of the discarded bird\'s eggs, cached food and tucked cards')
})

// Four passages of the base game stood on their birds in words that are not those of the printed
// appendix, the same on every bird of the passage; the print says more, or says it better. The
// birds of a passage carry one text, as one printed cell serves them.
// - The birds that lay an egg when another player lays eggs (p. 8). The last sentence spoke of
//   "The cowbird"; the print says "These birds", and three of the five are no cowbirds.
// - The ten birds that hunt a card from the deck (p. 11). The print's last sentence says "equal to
//   or larger than the size specified on your predator’s power".
// - Gray Catbird and Northern Mockingbird (p. 12). The entry was the beginning of the passage, 21
//   of its words; the print goes on to say where the repeated power may stand and gives an
//   example. The print doubles one word of the example ("the the card is tucked"), a slip of the
//   print: the entry has it once, so it is 75 words where the print has 76.
// - The eight birds that move to another habitat (p. 12). The print's passage, 116 words, says
//   that the bird may be the only one of its row, that its eggs travel with it and which habitat
//   goes on being activated, and ends "to use this power!". The entry had a sentence in brackets
//   that the print does not have, "(They can be in any column.)".
// The two passages that were written from the print are held by their count of words and by the
// words they gained, not by a second copy of the passage.
const wordsOf = text => text.split(' ').filter(Boolean).length
const oneText = names => {
  const texts = new Set(names.map(entryOf))
  assert.equal(texts.size, 1, `${names.join(', ')} do not carry one text: the printed appendix has one cell for them`)
  return [...texts][0]
}
const LAY_WITH_ANOTHER_PLAYER = ['American Avocet', 'Barrow\'s Goldeneye', 'Bronzed Cowbird', 'Brown-Headed Cowbird', 'Yellow-Billed Cuckoo']
const HUNT_A_CARD = ['Barred Owl', 'Cooper\'s Hawk', 'Golden Eagle', 'Great Horned Owl', 'Greater Roadrunner', 'Northern Harrier',
  'Peregrine Falcon', 'Red-Shouldered Hawk', 'Red-Tailed Hawk', 'Swainson\'s Hawk']
const REPEAT_A_POWER = ['Gray Catbird', 'Northern Mockingbird']
const MOVE_TO_ANOTHER_HABITAT = ['Bewick\'s Wren', 'Blue Grosbeak', 'Chimney Swift', 'Common Nighthawk', 'Lincoln\'s Sparrow', 'Song Sparrow',
  'White-Crowned Sparrow', 'Yellow-Breasted Chat']

test('four passages of the base game\'s appendix stand on their birds in the words of the printed appendix', () => {
  const lay = oneText(LAY_WITH_ANOTHER_PLAYER)
  assert.ok(lay.endsWith(' no matter how many other players lay eggs. These birds can lay eggs on star nests.'),
    'the entry of the birds that lay an egg with another player does not end "These birds can lay eggs on star nests."')
  noEntrySays('The cowbird', 'is how the last sentence of that entry began until December 2026')

  const hunt = oneText(HUNT_A_CARD)
  assert.ok(hunt.endsWith('equal to or larger than the size specified on your predator’s power, discard the card instead.'),
    'the entry of the birds that hunt a card does not say "the size specified on your predator’s power"')
  noEntrySays('larger than your predator’s power', 'is what that entry said until December 2026')

  const repeat = oneText(REPEAT_A_POWER)
  assert.equal(wordsOf(repeat), 75, 'the entry of Gray Catbird and Northern Mockingbird is not the 75 words of the printed passage with its doubled word written once')
  assert.ok(repeat.startsWith('A few birds have the power to repeat another bird’s brown power. The repeated bird must be in the same habitat and it can be to the left or to the right of the “repeat” brown power.'))
  assert.ok(repeat.includes(' This “repeat” power allows a bird to activate twice in one turn. For example, if the Gray Catbird “repeats” a bird that tucks a card behind itself,'))
  assert.ok(repeat.endsWith(' behind itself, the card is tucked behind that bird, not the Gray Catbird.'))
  noEntrySays('the the', 'is the word that the print doubles in that passage')

  const move = oneText(MOVE_TO_ANOTHER_HABITAT)
  assert.equal(wordsOf(move), 116, 'the entry of the birds that move to another habitat is not the 116 words of the printed passage')
  assert.ok(move.startsWith('These birds are able to live in a variety of habitats,'))
  assert.ok(move.includes(' the last bird in that row (which includes being the only bird in the row). '))
  assert.ok(move.includes(' Eggs on these birds travel to the new habitat with the bird. When you activate this bird and move it, continue activating the habitat in which you started (not the new habitat the bird moves to). Be careful '))
  assert.ok(move.endsWith(' or you won’t be able to use this power!'))
  noEntrySays('(They can be in any column.)', 'is a sentence of that entry that the printed appendix does not have')
  noEntrySays('These birds are all able to live', 'is how that entry began until December 2026')
})

// Six birds showed no appendix entry where the printed appendix gives them a passage. For five
// of them the passage stood on the other birds that the same printed cell serves, and they
// carry that text now:
// - Broad-Winged Hawk the entry of American Kestrel and of the other birds that roll the dice
//   that are not in the birdfeeder (base game, p. 11);
// - Canvasback the entry of Northern Shoveler: "Draw clockwise, starting with the current
//   player." (base game, p. 9);
// - Red-Breasted Merganser the entry of Black Tern and of the other birds that draw and then
//   discard a card (base game, p. 9);
// - Eurasian Nuthatch the entry of Coal Tit, which has the same power (European expansion, p. 5);
// - Hooded Merganser the entry of Gray Catbird and Northern Mockingbird, with which it shares
//   one printed cell (base game, p. 12).
// The sixth is Brant, whose passage of 25 words (base game, p. 9) stood on no card.
const SAME_PRINTED_CELL = {
  'Broad-Winged Hawk': ['American Kestrel', 'Barn Owl', 'Burrowing Owl', 'Eastern Screech-Owl', 'Ferruginous Hawk', 'Mississippi Kite', 'Anhinga'],
  'Canvasback': ['Northern Shoveler', 'Purple Gallinule', 'Spotted Sandpiper', 'Wilson\'s Snipe'],
  'Red-Breasted Merganser': ['Black Tern', 'Common Yellowthroat', 'Pied-Billed Grebe', 'Ruddy Duck', 'Wood Duck'],
  'Eurasian Nuthatch': ['Coal Tit'],
  'Hooded Merganser': ['Gray Catbird', 'Northern Mockingbird'],
}

for (const [name, others] of Object.entries(SAME_PRINTED_CELL)) {
  test(`${name} carries the appendix entry of ${others[0]}, as the printed appendix gives the two one cell`, () => {
    assert.ok(birdNamed(name).Note, `${name} has no appendix entry again, as in this data until December 2026`)
    for (const other of others) {
      assert.equal(entryOf(name), entryOf(other), `${name} carries another text than ${other}, which the same printed cell serves`)
    }
  })
}

test('Brant carries the passage that the printed appendix gives it', () => {
  assert.ok(birdNamed('Brant').Note, 'Brant has no appendix entry again, as in this data until December 2026')
  assert.equal(entryOf('Brant'),
    'If there are fewer than 3 cards in the tray, draw what is remaining from the tray. You don’t get to draw from the deck.')
  assert.equal(wordsOf(entryOf('Brant')), 25)
})

// Three entries of Asia lacked a symbol that the printed appendix has, and read broken without it.
// - Verditer Flycatcher (p. 5): "no matter how many you gained" has a symbol between "many" and
//   "you". It is the invertebrate, which the bird's power speaks of: "If you have gained a
//   [invertebrate] from the birdfeeder on this turn".
// - Rhinoceros Auklet and Sri Lanka Frogmouth (p. 10): "All players may discard a to gain a food"
//   has a symbol between "a" and "to". It is the card, as in the birds' own power: "All players
//   may discard 1 [card] from their hand".
// The words of the two symbols were taken by reading: the symbols themselves were not looked at as
// pictures.
// Three entries had the print's words and lacked a mark.
// - Eurasian Golden Oriole and Eurasian Tree Sparrow (European expansion, p. 4): the print writes
//   "[specific food type]" in square brackets, twice. The site draws no picture for it: the
//   brackets are read as they stand, as "[specified food type]" is on five birds of Asia.
// - Zebra Dove (Asia, p. 6): a comma, "on any bird, not necessarily on the Zebra Dove itself".
test('three appendix entries of Asia have the symbol that the printed appendix has there', () => {
  assert.ok(entryOf('Verditer Flycatcher').endsWith('you gain just 1 [fruit] no matter how many [invertebrate] you gained.'),
    'Verditer Flycatcher\'s entry does not end "no matter how many [invertebrate] you gained."')
  assert.ok(birdNamed('Verditer Flycatcher')['Power text'].includes('gained a [invertebrate] from the birdfeeder'),
    'Verditer Flycatcher\'s power no longer speaks of an invertebrate, which the symbol in its entry was taken from')
  noEntrySays('how many you gained', 'is what Verditer Flycatcher\'s entry said, without its symbol, until December 2026')
  for (const name of ['Rhinoceros Auklet', 'Sri Lanka Frogmouth']) {
    assert.ok(entryOf(name).includes(' All players may discard a [card] to gain a food whether or not the die roll was successful.'),
      `${name}'s entry does not say "All players may discard a [card] to gain a food"`)
    assert.ok(birdNamed(name)['Power text'].includes('All players may discard 1 [card] from their hand'),
      `${name}'s power no longer speaks of a card, which the symbol in its entry was taken from`)
  }
  noEntrySays('discard a to gain', 'is what the entries of Rhinoceros Auklet and Sri Lanka Frogmouth said, without their symbol, until December 2026')
})

test('three appendix entries have the brackets and the comma of the printed appendix', () => {
  const entry = oneText(['Eurasian Golden Oriole', 'Eurasian Tree Sparrow'])
  assert.equal(entry,
    'If all dice in the birdfeeder show the same face, you may reset it before gaining the [specific food type]. If the birdfeeder contains none of the [specific food type], you gain nothing.')
  noEntrySays('the specific food type', 'stands without the square brackets that the printed appendix has around it')
  assert.ok(entryOf('Zebra Dove').endsWith(' you may lay the [egg] on any bird, not necessarily on the Zebra Dove itself.'),
    'Zebra Dove\'s entry does not have the comma after "on any bird"')
  noEntrySays('on any bird not necessarily', 'is what Zebra Dove\'s entry said, without its comma, until December 2026')
})

// Four translations had the same gaps, and were mended from their own texts: an entry was copied
// or moved inside a language, and none was translated or typed anew. Where a language has the
// passage on no bird, the bird shows the English entry there, as before.
// - Danish, Polish and Portuguese had the passages of Broad-Winged Hawk, Canvasback and
//   Red-Breasted Merganser on the other birds of the printed cell and not on these three: each
//   carries what the language's American Kestrel, Northern Shoveler and Black Tern carry.
// - Danish had no entry on Loggerhead Shrike, which the printed appendix of the base game (p. 7)
//   names in the row of the caching birds: it carries what the Danish Acorn Woodpecker carries.
// - Portuguese had no entry on Hooded Merganser: it carries what the Portuguese Gray Catbird
//   carries.
// - French had on American Redstart the passage that the printed appendix of the European
//   expansion (p. 4) gives White-Backed Woodpecker, and no entry on that bird. The base game's
//   appendix (p. 6) gives American Redstart no passage. The French entry stands on White-Backed
//   Woodpecker now, as it was typed.
const COPIED_INSIDE_A_LANGUAGE = {
  da: ['Danish', { 'Broad-Winged Hawk': 'American Kestrel', 'Canvasback': 'Northern Shoveler', 'Red-Breasted Merganser': 'Black Tern', 'Loggerhead Shrike': 'Acorn Woodpecker' }],
  pl: ['Polish', { 'Broad-Winged Hawk': 'American Kestrel', 'Canvasback': 'Northern Shoveler', 'Red-Breasted Merganser': 'Black Tern' }],
  'pt-BR': ['Portuguese', { 'Broad-Winged Hawk': 'American Kestrel', 'Canvasback': 'Northern Shoveler', 'Red-Breasted Merganser': 'Black Tern', 'Hooded Merganser': 'Gray Catbird' }],
}

for (const [language, [name, copies]] of Object.entries(COPIED_INSIDE_A_LANGUAGE)) {
  test(`in the ${name} data ${Object.keys(copies).join(', ')} carry the appendix entry of the bird that the same printed cell serves`, () => {
    const row = translated(language)
    for (const [bird, source] of Object.entries(copies)) {
      const entry = row(source)?.Note
      assert.ok(entry, `the ${name} data has no appendix entry on ${source}, which this test takes ${bird}'s from`)
      assert.equal(row(bird)?.Note, entry, `the ${name} ${bird} does not carry the entry of ${source}`)
    }
  })
}

test('the French appendix entry about resetting the birdfeeder is on White-Backed Woodpecker and not on American Redstart', () => {
  const row = translated('fr')
  assert.ok(!row('American Redstart')?.Note,
    'the French American Redstart carries an appendix entry again, as it did until December 2026; the printed appendix gives the bird none')
  assert.ok(row('White-Backed Woodpecker')?.Note, 'the French White-Backed Woodpecker has no appendix entry again, as until December 2026')
  assert.ok(!birdNamed('American Redstart').Note, 'the English American Redstart has an appendix entry, which this test takes it not to have')
  assert.ok(birdNamed('White-Backed Woodpecker').Note, 'the English White-Backed Woodpecker has no appendix entry, which this test takes it to have')
})

// The Americas expansion. Until December 2026 no bird of the box showed an appendix entry. Its
// printed appendix (pp. 9 and 10) explains 18 of the box's birds in nine cells, a cell for the
// birds it names together, and each of those birds carries the words of its cell, as they were
// read in the print in December 2026. No other printing was read. The print's two general
// paragraphs of p. 9, on the powers at a round's end and at the game's end, stand on no card, and
// every other bird of the box has no entry.
// - The birds named over one cell carry one text. A cell of at most 26 words stands here whole. A
//   longer one is held by its count of words and of paragraphs, by its first and its last six
//   words and by the SHA-256 of its text, not by a second copy of the passage. The paragraphs of a
//   cell were read off the short lines of the print's text and are joined with <br>.
// - A bird that is named over two cells carries both passages, in printed order, joined with
//   <br><br>: Yellow-Headed Caracara the passage about a reset (p. 9) and then the passage of the
//   birds that watch the birdfeeder (p. 10), and Greater Rhea the passage about adjacent birds
//   (p. 9) and then the passage of the flightless birds (p. 10).
// - Blue-Headed Parrot's cell has two symbols, between "both" and "and" and between "and" and "in".
//   They are written as the seed and the fruit of the bird's own power, "If it has [seed] or [fruit]
//   in its food cost", in the power's order: the words were taken from the power, and the symbols
//   themselves were not looked at as pictures.
// - The print's own spellings stand: "the bird feeder" in two words once, beside "birdfeeder", in
//   the passage of the birds that watch the birdfeeder, "the feeder" in the passage about a
//   reset, and a plain "*" in the passage of the flightless birds.
// - Three cells explain no power, and the data agrees with each: Firewood-Gatherer does not count
//   for the Photographer bonus card, Horned Guan counts for Anatomist, and the three flightless
//   birds have "*" for a wingspan.
// The cells, in printed order. `about` is this file's own word for a cell, for a test's name.
const AMERICAS_APPENDIX = [
  { page: 9, about: 'a drawn card that costs both foods', birds: ['Blue-Headed Parrot'],
    whole: 'If you draw a card with both [seed] and [fruit] in its cost, you only gain one food, but you may choose which one.',
    ground: () => assert.ok(birdNamed('Blue-Headed Parrot')['Power text'].includes('If it has [seed] or [fruit] in its food cost'),
      'Blue-Headed Parrot\'s power no longer speaks of a seed and then a fruit, which the two symbols of its entry were taken from') },
  { page: 9, about: 'what counts as a reset of the birdfeeder', birds: ['Ruddy Ground Dove', 'Yellow-Headed Caracara'],
    words: 37, paragraphs: 1, begins: 'Rerolling all dice for any reason', ends: 'rerolled because the feeder is empty.',
    sha256: '18cdb2042dfa4a096f6cca69ad02a0d90c0fa5339370c025367a89b35a503da1' },
  { page: 9, about: 'the eggs it places on empty slots', birds: ['Rufous Hornero'],
    words: 77, paragraphs: 2, begins: 'These eggs are placeholders; they do', ends: 'for the bird to move there.',
    sha256: 'fd2378845c38ba1b0aee88b67b3d4fa716c7a6e2dc0d843ef95cec1c96068eca' },
  { page: 9, about: 'which birds are adjacent', birds: ['Greater Rhea', 'Orinoco Goose', 'Peruvian Sierra-Finch', 'Smooth-Billed Ani'],
    whole: 'Adjacent birds are those immediately to the left or right and those immediately above or below. Do not count diagonals.' },
  { page: 10, about: 'the food in the birdfeeder after another player resets it',
    birds: ['Yellow-Headed Caracara', 'Plain Chachalaca', 'Barred Antshrike', 'Paradise Tanager'],
    words: 107, paragraphs: 4, begins: 'These birds do not remove a', ends: 'force the dice to be rerolled.',
    sha256: 'bd873c30aa62a8ae7a08d4d690ef01e12faa1a6507f694d685edaadaefafaa1c' },
  { page: 10, about: 'where the second bird is played', birds: ['Correndera Pipit', 'Red-Crested Cardinal', 'Ultramarine Grosbeak'],
    whole: 'The second bird that you play must go into a space that is a legal placement; you may not leave an empty space in the row.' },
  { page: 10, about: 'the Photographer bonus card', birds: ['Firewood-Gatherer'],
    whole: 'While most other birds with “fire” in their name clearly qualify for the Photographer bonus card, the “firewood” here does not count as a color.',
    ground: () => assert.ok(!birdNamed('Firewood-Gatherer').Photographer,
      'Firewood-Gatherer counts for the Photographer bonus card in the data, and its appendix entry says that it does not') },
  { page: 10, about: 'the Anatomist bonus card', birds: ['Horned Guan'],
    whole: 'Due to this bird actually having a horn, it qualifies for the Anatomist bonus card.',
    ground: () => assert.ok(birdNamed('Horned Guan').Anatomist,
      'Horned Guan does not count for the Anatomist bonus card in the data, and its appendix entry says that it does') },
  { page: 10, about: 'the wingspan of flightless birds', birds: ['Greater Rhea', 'Titicaca Grebe', 'Western Rockhopper Penguin'],
    words: 44, paragraphs: 1, begins: 'These are flightless birds, denoted by', ends: 'and bonuses considering ascending/descending wingspan values).',
    sha256: '4c499284669e1734a02e8faf87de9361d6133594b4c808bf3289580a456c08b4',
    ground: () => {
      for (const name of ['Greater Rhea', 'Titicaca Grebe', 'Western Rockhopper Penguin']) {
        assert.equal(birdNamed(name).Wingspan, '*', `${name} has a wingspan in the data, and its appendix entry says that it is flightless and has a * there`)
      }
    } },
]
const americasBirds = [...new Set(AMERICAS_APPENDIX.flatMap(cell => cell.birds))]
const americasCellsOf = name => AMERICAS_APPENDIX.filter(cell => cell.birds.includes(name))
// The passage of a cell, as the site has it: the one text of the cell's birds that are named over no other cell.
const passageOf = cell => {
  const alone = cell.birds.filter(name => americasCellsOf(name).length === 1)
  assert.ok(alone.length > 0, `every bird of the cell about ${cell.about} is named over another cell too: this test has no bird to read the passage from`)
  return oneText(alone)
}
const sha256 = text => createHash('sha256').update(text).digest('hex')

test('the birds that the printed appendix of the Americas expansion explains have an appendix entry, and no other bird of the box has one', () => {
  for (const name of americasBirds) {
    assert.equal(birdNamed(name).Set, 'americas', `${name} is not a bird of the Americas expansion`)
  }
  const withEntry = birds.filter(bird => bird.Set === 'americas' && bird.Note).map(bird => bird['Common name']).sort()
  assert.deepEqual(withEntry, [...americasBirds].sort(),
    'the birds of the Americas expansion with an appendix entry are not the birds that the box\'s printed appendix names over a cell')
})

for (const cell of AMERICAS_APPENDIX) {
  test(`${cell.birds.join(', ')}: the appendix entry is the passage of the Americas expansion's printed appendix (p. ${cell.page}) about ${cell.about}`, () => {
    const passage = passageOf(cell)
    assert.ok(!passage.includes('<br><br>'), 'the passage of one cell has an empty line in it, which is what parts two cells on a bird of two')
    if (cell.whole) {
      assert.equal(passage, cell.whole)
    } else {
      const paragraphs = passage.split('<br>')
      const words = paragraphs.flatMap(paragraph => paragraph.split(' ')).filter(Boolean)
      assert.equal(paragraphs.length, cell.paragraphs, `the passage about ${cell.about} does not have the ${cell.paragraphs} paragraph(s) that were read in the print`)
      assert.equal(words.length, cell.words, `the passage about ${cell.about} is not the ${cell.words} words of the printed passage`)
      assert.equal(words.slice(0, 6).join(' '), cell.begins)
      assert.equal(words.slice(-6).join(' '), cell.ends)
      assert.equal(sha256(passage), cell.sha256,
        `a word of the passage about ${cell.about} is not the word that was read in the printed appendix. Whoever reads the print again writes the new sum here`)
    }
    // Every bird of the cell carries the passage, at the cell's place among the bird's cells.
    for (const name of cell.birds) {
      const cells = americasCellsOf(name)
      const parts = entryOf(name).split('<br><br>')
      assert.equal(parts.length, cells.length, `${name} is named over ${cells.length} cell(s) of the printed appendix and its entry has ${parts.length} part(s)`)
      assert.equal(parts[cells.indexOf(cell)], passage,
        `${name} does not carry the passage about ${cell.about}${cells.length > 1 ? ` as part ${cells.indexOf(cell) + 1} of its entry, in printed order` : ''}`)
    }
    cell.ground?.()
  })
}

test('a bird that the printed appendix of the Americas expansion names over two cells carries both passages, in printed order', () => {
  assert.deepEqual(americasBirds.filter(name => americasCellsOf(name).length > 1).sort(), ['Greater Rhea', 'Yellow-Headed Caracara'])
  assert.equal(entryOf('Yellow-Headed Caracara'), `${entryOf('Ruddy Ground Dove')}<br><br>${entryOf('Plain Chachalaca')}`,
    'Yellow-Headed Caracara\'s entry is not Ruddy Ground Dove\'s (p. 9), an empty line, and then Plain Chachalaca\'s (p. 10)')
  assert.equal(entryOf('Greater Rhea'), `${entryOf('Orinoco Goose')}<br><br>${entryOf('Titicaca Grebe')}`,
    'Greater Rhea\'s entry is not Orinoco Goose\'s (p. 9), an empty line, and then Titicaca Grebe\'s (p. 10)')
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
