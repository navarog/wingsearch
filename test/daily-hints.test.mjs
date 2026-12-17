// Birdle's hint sentences (src/app/daily/daily-hints.json), which a spec in the browser cannot hold
// to the card data: the first hint of a day is the flavour text the day's bird's card prints, with
// the bird's own name taken out. scripts/daily/hints.mjs makes the file; this holds the file to the
// script and, with a reading of words of its own, every sentence to naming no bird.
//
// A card that can be the day's bird has a sentence or stands in the script's typed list with why.
// No other card has one: a promo-pack bird can be guessed and is never the day's bird, and a
// hummingbird card is not in the game, so neither is ever given a hint.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FILE, NO_SENTENCE, make, sameAnyWord, written } from '../scripts/daily/hints.mjs'
import { inPool } from '../src/app/daily/daily-schedule.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const cards = [...JSON.parse(read('src/assets/data/master.json')), ...JSON.parse(read('src/assets/data/hummingbirds.json'))]
const pool = cards.filter(inPool)
/**
 * What the file knows a bird by: the scientific name its card has today. The script writes the file by
 * that name and the page reads it by that name, so a name that is corrected moves with the card data.
 * The older name that the schedule keeps for such a bird (`KNOWN_AS`) is the schedule's alone.
 */
const keyOf = card => card['Scientific name']
const WAY_OUT = 'Run `node scripts/daily/hints.mjs --tables <a folder>`, read every row of its two tables that is new, and commit the file.'
const file = (() => {
  try { return JSON.parse(read(FILE)) } catch { return assert.fail(`${FILE} is not there, or is no JSON. ${WAY_OUT}`) }
})()

// ---------------------------------------------------------------------------------------------
// This file's own reading of words. It is not the script's: a slip in one is found by the other.

/** The words of a name that are in every sentence, and so may stand in a hint. Every other word of a name may not: a colour and a size neither. */
const PLAIN = new Set(['a', 'an', 'and', 'in', 'of', 'the', 'bird', 'birds'])

/** The words of an English text: runs of letters, in small letters without accents. The "s" of a possessive is no word. */
const wordsOf = text => (text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z]+/g) ?? []).filter(word => word !== 's')

/** What a word can be the plural of: "eagles" is "eagle", "finches" is "finch", "boobies" is "booby", "geese" is "goose". */
function singulars(word) {
  const found = new Set([word])
  const odd = { geese: 'goose', titmice: 'titmouse', mice: 'mouse' }
  if (odd[word]) found.add(odd[word])
  if (/ies$/.test(word)) found.add(word.replace(/ies$/, 'y'))
  if (/es$/.test(word)) found.add(word.replace(/es$/, ''))
  if (/s$/.test(word)) found.add(word.replace(/s$/, ''))
  return found
}

/**
 * Whether a sentence's word counts as a name's word: the same word, or its plural; one inside the
 * other, with four letters or more ("peck" in "woodpecker"); or one that begins as the other does
 * less its last two letters, where four are left ("America" and "American").
 */
function counts(word, name) {
  for (const one of singulars(word)) {
    for (const other of singulars(name)) {
      if (one === other) return true
      if (one.length >= 4 && other.length >= 4 && (one.includes(other) || other.includes(one))) return true
    }
  }
  const begins = (long, short) => short.length - 2 >= 4 && long.startsWith(short.slice(0, -2))
  return begins(word, name) || begins(name, word)
}

/** The words of an English sentence that count as words of one of the names, but for the plain ones. */
function namesIn(sentence, names) {
  const nameWords = names.flatMap(wordsOf).filter(word => !PLAIN.has(word))
  return [...new Set(wordsOf(sentence).filter(word => !PLAIN.has(word) && nameWords.some(name => counts(word, name))))]
}

test('the reading of words finds a name in a sentence: the word, its plural, a part of four letters, a like beginning', () => {
  assert.deepEqual(namesIn('These owls live near humans.', ['Eastern Screech-Owl', 'Megascops asio']), ['owls'])
  assert.deepEqual(namesIn('Golden eagles mostly eat rabbit-sized prey.', ['Golden Eagle']), ['golden', 'eagles'])
  assert.deepEqual(namesIn('Other finches join them.', ['House Finch']), ['finches'])
  assert.deepEqual(namesIn('Boobies lift their feet; geese do not, and titmice neither.', ['Blue-Footed Booby', 'Canada Goose', 'Tufted Titmouse']),
    ['boobies', 'geese', 'titmice'])
  assert.deepEqual(namesIn('Clark was a surveyor.', ['Clark\'s Grebe']), ['clark'])
  assert.deepEqual(namesIn('They make 12,000 pecks a day in wood.', ['Great Spotted Woodpecker']), ['pecks', 'wood'])
  assert.deepEqual(namesIn('It breeds in South America and raises its crest.', ['American Crested Thing']), ['america', 'crest'])
  assert.deepEqual(namesIn('The name Lanius means butcher.', ['Brown Shrike', 'Lanius cristatus']), ['lanius'])
  assert.deepEqual(namesIn('Its Māori name is kuruwhengi.', ['Kākāpō', 'Strigops habroptila']), [])
  // The plain words, and a word that only looks like one of a name.
  assert.deepEqual(namesIn('This bird of the forest is a singer in the rain.', ['Count Raggi\'s Bird-of-Paradise', 'Cock-of-the-Rock']), [])
  assert.deepEqual(namesIn('These birds eat red berries.', ['Reddish Egret']), [])
})

// ---------------------------------------------------------------------------------------------

test('every card that can be a day\'s bird has a sentence or stands in the typed list with why, never both, and no other card has one', () => {
  assert.equal(new Set(pool.map(keyOf)).size, pool.length, 'two cards of the pool share a scientific name')
  const keys = new Set(pool.map(keyOf))
  const listed = new Map(pool.map(card => [card['Common name'], card]))
  for (const [name, reason] of Object.entries(NO_SENTENCE)) {
    assert.ok(listed.has(name), `the typed list names "${name}", which is no card that can be a day's bird`)
    assert.ok(typeof reason === 'string' && reason.trim().length >= 8, `the typed list gives no reason for ${name}`)
  }
  for (const card of pool) {
    const has = keyOf(card) in file.hints
    const none = card['Common name'] in NO_SENTENCE
    assert.ok(has || none, `${card['Common name']} has neither a sentence nor a place in the typed list. ${WAY_OUT}`)
    assert.ok(!(has && none), `${card['Common name']} has a sentence and stands in the typed list`)
  }
  // No promo-pack bird, no hummingbird and nothing that is no card: none of them is ever the day's bird.
  assert.deepEqual(Object.keys(file.hints).filter(key => !keys.has(key)), [], 'sentences of what is no card of the pool')
  assert.equal(Object.keys(file.hints).length + Object.keys(NO_SENTENCE).length, pool.length)
  assert.deepEqual(cards.filter(card => !inPool(card) && card['Scientific name'] in file.hints && !keys.has(card['Scientific name']))
    .map(card => card['Common name']), [])
  // The file's keys are in order, so that a changed sentence is a changed line and nothing else moves.
  assert.deepEqual(Object.keys(file.hints), Object.keys(file.hints).toSorted((a, b) => a < b ? -1 : 1))
})

test('no sentence holds a word of its bird\'s name or of its scientific name, but for the plain words; a plural counts as its word', () => {
  const faults = []
  for (const card of pool) {
    const hint = file.hints[keyOf(card)]
    if (hint === undefined) continue
    const held = namesIn(hint, [card['Common name'], card['Scientific name']])
    if (held.length) faults.push(`${card['Common name']}: "${hint}" holds ${held.join(', ')}`)
  }
  assert.deepEqual(faults, [], 'a sentence that names its bird belongs in NO_SENTENCE of scripts/daily/hints.mjs, with why')
})

test('the file is what the script makes of the card data and the language files today', () => {
  assert.equal(read(FILE), written(make(root)),
    `${FILE} is not what scripts/daily/hints.mjs makes: the card data, a language file or the rule has changed. ${WAY_OUT}`)
})

test('the script checks the file when it is started as a command, by a path that has a link in it too', () => {
  const said = /^hints: .+ is what the card data makes \(\d+ sentences, \d+ birds without one\)\.\n$/
  const direct = spawnSync(process.execPath, [join(root, 'scripts', 'daily', 'hints.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(direct.status, 0, direct.stderr)
  assert.match(direct.stdout, said)
  // Started by a path that has a link in it, the script once compared its two paths as they are written: it did nothing,
  // said nothing and ended without a fault, so a check passed a file it had not read and a run wrote none.
  const linked = mkdtempSync(join(tmpdir(), 'daily-hints-linked-'))
  symlinkSync(root, join(linked, 'tree'), 'dir')
  try {
    const byLink = spawnSync(process.execPath, [join(linked, 'tree', 'scripts', 'daily', 'hints.mjs'), '--check'], { encoding: 'utf8' })
    assert.equal(byLink.status, 0, byLink.stderr)
    assert.equal(byLink.stdout, direct.stdout, 'the same line, whichever way the script was started')
  } finally {
    unlinkSync(join(linked, 'tree'))
    rmdirSync(linked)
  }
})

// The rule's own words, and nothing else, may stand in a sentence where the printed text has others.
const RULE_WORDS = new Set(['this', 'these', 'bird', 'birds'])
/** A text as its words and its marks, in order: a possessive's ending is a piece of its own, a space is none. */
const pieces = text => (text.toLowerCase().match(/['’]s(?![\p{L}])|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? []).map(piece => piece.replace('’', '\''))

/**
 * Whether `hint` is `printed` with nothing changed but the bird's name: read side by side, every
 * piece of the hint is the printed text's next piece or one of the rule's words (a possessive's
 * ending after "bird" among them), and every piece of the printed text that the hint lacks is a
 * word of the bird's name, an article or a hyphen, next to where a rule's word stands.
 */
function onlyTheNameGaveWay(printed, hint, name) {
  const from = pieces(printed)
  const to = pieces(hint)
  const nameWords = wordsOf(name)
  const givesWay = piece => piece === '-' || ['the', 'a', 'an'].includes(piece) || nameWords.some(word => singulars(piece).has(word))
    || (piece === '\'s' && /['’]s(?![\p{L}])/u.test(name))
  const ruled = at => at >= 0 && at < to.length && RULE_WORDS.has(to[at])
  // reach[i][j]: the hint's first i pieces can be read against the printed text's first j.
  const reach = Array.from({ length: to.length + 1 }, () => new Array(from.length + 1).fill(false))
  reach[0][0] = true
  for (let i = 0; i <= to.length; i++) {
    for (let j = 0; j <= from.length; j++) {
      if (!reach[i][j]) continue
      if (i < to.length && j < from.length && to[i] === from[j]) reach[i + 1][j + 1] = true
      if (ruled(i)) reach[i + 1][j] = true
      if (i < to.length && to[i] === '\'s' && ruled(i - 1)) reach[i + 1][j] = true
      if (j < from.length && givesWay(from[j]) && (ruled(i) || ruled(i - 1))) reach[i][j + 1] = true
    }
  }
  return reach[to.length][from.length]
}

test('a sentence is its printed text, or differs from it only where the rule\'s words stand in the name\'s place; and it says something', () => {
  // The reading itself, on sentences with one fault each.
  const printed = 'The barred owl\'s haunting call sounds like “Who cooks for you?”'
  assert.ok(onlyTheNameGaveWay(printed, printed, 'Barred Owl'))
  assert.ok(onlyTheNameGaveWay(printed, 'This bird\'s haunting call sounds like “Who cooks for you?”', 'Barred Owl'))
  assert.ok(onlyTheNameGaveWay('Loon chicks ride on a parent\'s back.', 'This bird\'s chicks ride on a parent\'s back.', 'Common Loon'))
  assert.ok(onlyTheNameGaveWay('Night herons eat carrion.', 'These birds eat carrion.', 'Black-Crowned Night-Heron'))
  assert.ok(!onlyTheNameGaveWay(printed, 'This bird\'s haunting call sounds a bit like “Who cooks for you?”', 'Barred Owl'), 'a word was added')
  assert.ok(!onlyTheNameGaveWay(printed, 'This bird\'s call sounds like “Who cooks for you?”', 'Barred Owl'), 'a word was left out')
  assert.ok(!onlyTheNameGaveWay(printed, 'This bird\'s haunting song sounds like “Who cooks for you?”', 'Barred Owl'), 'a word was changed')
  assert.ok(!onlyTheNameGaveWay(printed, 'This bird\'s haunting call sounds like “Who cooks for you”', 'Barred Owl'), 'a mark was left out')
  assert.ok(!onlyTheNameGaveWay('It eats fish.', 'This bird eats fish.', 'Osprey'), 'the rule\'s words stand where no name stood')

  const faults = []
  for (const card of pool) {
    const hint = file.hints[keyOf(card)]
    if (hint === undefined) continue
    const printedText = String(card['Flavor text'] ?? '').trim()
    if (!printedText) faults.push(`${card['Common name']} has a sentence and no flavour text`)
    else if (!onlyTheNameGaveWay(printedText, hint, card['Common name']))
      faults.push(`${card['Common name']}: "${hint}" is not "${printedText}" with only the name taken out`)
    if ((hint.match(/[\p{L}\p{N}]+/gu) ?? []).length < 5) faults.push(`${card['Common name']}: "${hint}" has fewer than five words`)
    if (hint !== hint.trim() || /\s{2}/.test(hint)) faults.push(`${card['Common name']}: "${hint}" has room at an end or a doubled space`)
  }
  assert.deepEqual(faults, [])
})

// ---------------------------------------------------------------------------------------------
// Other languages. A language's own flavour text is the hint only where it needs no change.

/** Languages whose writing sets no spaces between words: there no word of a name can be told apart, so none of their texts is a hint. */
const NO_SPACES = new Set(['ja', 'zh', 'zh-Hans', 'zh-Hant', 'th', 'lo', 'km', 'my'])

/** The words of a text in any script: runs of letters and their marks, in small letters, without the marks that belong to no one script. */
const anyWords = text => text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []

/** A word that ends in a vowel of the scripts the site's languages are written in, read as `anyWords` leaves it. */
const ENDS_IN_A_VOWEL = /[aeiouyøæœıаеиоуыэюяєіъαεηιουω]$/u

/** Every run of four letters of a word, as a set. */
const fours = letters => new Set(letters.map((_, at) => letters.slice(at, at + 4)).filter(run => run.length === 4).map(run => run.join('')))

/**
 * The rule for a language that bends its words. A name's word of one or two letters is no word of
 * its own ("de", "à"). A text's word counts as a name's word when it is that word; when the two
 * begin with the same four letters, or with the same three and neither goes on for more than three
 * ("sowa" and "sowy", "uil" and "uilen"); or when one is inside the other, as it is or less its last
 * letter or two, with four letters left (a name written as one word: "Eulen" and "Kreischeule").
 *
 * For a word of the name the language itself gives the bird (`own`) more counts, because such a
 * name is often one word made of several and its kind's word comes back in other such words, with
 * an ending of any length: the two words have a run of four letters in common, wherever it stands
 * in either ("hackspettar" and "Guldspett"); the name word's last three letters stand at the end of
 * the text's word, or one or two letters before its end ("uilen" and "Kerkuil", "gräsänder" and
 * "Stillahavssvartand"); or they stand at its beginning. Where the name's word has four letters or
 * more and ends in a vowel, the three letters before that vowel are looked for in the same places,
 * because such a word can lose the vowel when it is bent ("purpurhøns" and "Sultanhøne"). The same
 * is asked once more of the two words with a doubled letter written once, "z" as "s" and "v" as
 * "f", which is how a kind's word changes when it is bent ("tikat" and "Kultatikka", "ganzen" and
 * "Sneeuwgans"). And two words
 * whose first three letters are the same are one word there however long either is: a word can
 * lose a vowel or take another ending in the stem's place when it is bent ("datlové" and "Datel",
 * "mažiausių" and "Mažasis"). Much of what that takes is chance, and a text that is taken by chance
 * shows the English sentence.
 */
function bent(word, name, own = false) {
  const a = [...word]
  const b = [...name]
  if (b.length <= 2) return false
  if (word === name) return true
  const same = a.findIndex((letter, at) => letter !== b[at])
  const begin = same === -1 ? a.length : same
  if (begin >= 4) return true
  if (begin === 3 && a.length - 3 <= 3 && b.length - 3 <= 3) return true
  if (own) {
    if (a.length >= 3 && a.slice(0, 3).join('') === b.slice(0, 3).join('')) return true
    const more = (one, other) => {
      if (other.length <= 2) return false
      const mine = fours(one)
      if ([...fours(other)].some(run => mine.has(run))) return true
      const shapes = [other.join('')]
      if (other.length >= 4 && ENDS_IN_A_VOWEL.test(shapes[0])) shapes.push(other.slice(0, other.length - 1).join(''))
      return shapes.some(shape => {
        const last = [...shape].slice(-3).join('')
        const at = left => one.slice(left, left + 3).join('') === last
        return at(0) || [0, 1, 2].some(after => one.length - 3 - after >= 0 && at(one.length - 3 - after))
      })
    }
    const once = text => [...text.replace(/z/g, 's').replace(/v/g, 'f').replace(/(.)\1+/gu, '$1')]
    return more(a, b) || more(once(word), once(name))
  }
  const shortened = (letters, least) => [letters, letters.slice(0, -1), letters.slice(0, -2)].filter(left => left.length >= least).map(left => left.join(''))
  return shortened(a, 4).some(part => name.includes(part)) || shortened(b, 4).some(part => word.includes(part))
}

/** The words of a translated text that count as words of the bird's name in its language (`own`) or of its English or scientific name. */
const bentIn = (text, own, others = []) => [...new Set(anyWords(text).filter(word =>
  anyWords(own).some(name => bent(word, name, true)) || others.flatMap(anyWords).some(name => bent(word, name))))]

test('the rule for bent words finds a name in a translated sentence', () => {
  assert.deepEqual(bentIn('Die Eulen leben in der Nähe von Häusern.', 'Ost-Kreischeule'), ['eulen'])
  // Chance counts too: "Menschen" and "Kreischeule" have "sche" in common, and the text then shows the English sentence.
  assert.deepEqual(bentIn('Die Eulen leben in der Nähe von Menschen.', 'Ost-Kreischeule'), ['eulen', 'menschen'])
  assert.deepEqual(bentIn('Stockenten gehören zu den häufigsten Enten der Welt.', 'Stockente'), ['stockenten', 'enten'])
  assert.deepEqual(bentIn('Sowy żyją blisko ludzi.', 'Sowa wschodnia'), ['sowy'])
  assert.deepEqual(bentIn('Ці птахи живуть поруч із людьми.', 'Сова східна', ['Megascops asio']), [])
  assert.deepEqual(bentIn('Le geai bleu cache des glands.', 'Geai bleu', ['Blue Jay']), ['geai', 'bleu'])
  assert.deepEqual(bentIn('Deze uilen jagen op ganzen en zwanen.', 'Kerkuil gans zwaan'), ['uilen', 'ganzen', 'zwanen'])
  assert.deepEqual(bentIn('Les pics tambourinent à la saison des amours.', 'Pic à dos blanc'), ['pics'])
  assert.deepEqual(bentIn('Blåmesar och andra mesar söker föda.', 'Blåmes'), ['blamesar', 'mesar'])
  // A word of the English name is looked for as it is, not by three letters at its end: "den" is no word of "Golden Eagle".
  assert.deepEqual(bentIn('Sie jagen in den Bergen.', 'Steinadler', ['Golden Eagle', 'Aquila chrysaetos']), [])
  assert.deepEqual(bentIn('Der Golden Eagle jagt Hasen.', 'Steinadler', ['Golden Eagle', 'Aquila chrysaetos']), ['golden', 'eagle'])
})

test('the rule finds the kind\'s word of a name written as one word, inside another such word and with an ending of any length', () => {
  // Words of listed texts that a rule which took at most two letters off a word let through.
  assert.deepEqual(bentIn('Dessa storkars varierade kost', 'Jabirustork'), ['storkars'])
  assert.deepEqual(bentIn('Disse storkene har et variert kosthold', 'Jabirustork'), ['storkene'])
  assert.deepEqual(bentIn('Disse vipenes utbredelsesområde', 'Bronsevipe'), ['vipenes'])
  assert.deepEqual(bentIn('Dessa hackspettar söker', 'Guldspett'), ['hackspettar'])
  assert.deepEqual(bentIn('yksi pienimmistä haikaroista', 'Pikkuhaikara'), ['haikaroista'])
  assert.deepEqual(bentIn('Tämä suuri hedelmiä syövä kyyhkynen', 'Uudenseelanninkyyhky'), ['kyyhkynen'])
  // A telling part of the name, which is no kind's word.
  assert.deepEqual(bentIn('eine hornartige Struktur', 'Nashornalk'), ['hornartige'])
  assert.deepEqual(bentIn('een hoornachtige structuur', 'Neushoornalk'), ['hoornachtige'])
  assert.deepEqual(bentIn('szarvszerű képződmény', 'Orrszarvú alka'), ['szarvszeru'])
  assert.deepEqual(bentIn('eikenøtter om høsten', 'Nøtteskrike'), ['eikenøtter'])
  // A kind's word of three letters, at the end of both words, at the beginning of one, and alone.
  assert.deepEqual(bentIn('parar sig med gräsänder', 'Stillahavssvartand'), ['grasander'])
  assert.deepEqual(bentIn('ferskvannsanden lever i elver', 'Brasilfiskand'), ['ferskvannsanden'])
  assert.deepEqual(bentIn('a sasoknak nagy fészkük van', 'Rétisas'), ['sasoknak'])
  assert.deepEqual(bentIn('deze uilen jagen', 'Kerkuil'), ['uilen'])
  // A kind's word that changes a letter when it is bent: a doubled letter once, "z" for "s", "v" for "f".
  assert.deepEqual(bentIn('nämä tikat etsivät muurahaisia', 'Kultatikka'), ['tikat'])
  assert.deepEqual(bentIn('de ganzen en de duiven', 'Sneeuwgans Holenduif'), ['ganzen', 'duiven'])
  assert.deepEqual(bentIn('andere mezen', 'Koolmees'), ['mezen'])
  // A name's word that is two letters with its doubled letter once is asked as it is alone: "so" is no last three letters.
  assert.deepEqual(bentIn('see sobib talle', 'Soo-loorkull'), [])
  assert.deepEqual(bentIn('sood ja rabad', 'Soo-loorkull'), ['sood'])
  // The script's rule and this file's reading are written apart, and say the same of these words.
  for (const [word, name, counts] of [['storkars', 'jabirustork', true], ['hackspettar', 'guldspett', true],
    ['grasander', 'stillahavssvartand', true], ['sasoknak', 'retisas', true], ['tikat', 'kultatikka', true], ['ganzen', 'sneeuwgans', true],
    ['sobib', 'soo', false], ['nationalfugl', 'glansfasan', false]]) {
    assert.equal(sameAnyWord(word, name, true), counts, `the script, of "${word}" and "${name}"`)
    assert.equal(bent(word, name, true), counts, `this file, of "${word}" and "${name}"`)
  }
  // That net is the name\'s in the language alone: against the English and the scientific name a like run of letters is chance.
  assert.deepEqual(bentIn('nationalfugl i Nepal', 'Glansfasan', ['Himalayan Monal', 'Lophophorus impejanus']), [])
  // Chance is taken with it: such a text shows the English sentence.
  assert.deepEqual(bentIn('pero no es un pájaro carpintero', 'Carpintero de Carolina'), ['pero', 'carpintero'])
})

test('a word of the name in the language is found where it begins as a text\'s word does, by three letters, and where it has lost its last vowel', () => {
  // Three listed texts that a rule which asked for four like first letters, or for three in two short words, let through.
  // Czech, Northern Flicker: "datlové" is the plural of "datel", which loses its "e" there.
  assert.deepEqual(bentIn('Tito datlové vyhledávají hmyz žijící na zemi, místo aby klovali do dřeva.', 'Datel zlatý'), ['datlove'])
  // Bulgarian, Common Little Bittern: "малките" is a form of "малък", which loses its "ъ".
  assert.deepEqual(bentIn('С височина от едва 38 см, това е една от най-малките чапли.', 'Малък воден бик'), ['малките'])
  // Lithuanian, the same bird: "mažiausių" is a form of "mažasis", with another ending in the stem's place.
  assert.deepEqual(bentIn('Vos 38 cm aukščio, tai vienas mažiausių garnių.', 'Mažasis baublys'), ['maziausiu'])
  // The script's rule and this file's reading are written apart, and say the same of these words.
  for (const [word, name, counts] of [['datlove', 'datel', true], ['малките', 'малък', true], ['maziausiu', 'mazasis', true],
    ['nocny', 'nocolot', true], ['parce', 'paruline', true], ['dale', 'datel', false], ['da', 'datel', false]]) {
    assert.equal(sameAnyWord(word, name, true), counts, `the script, of "${word}" and "${name}"`)
    assert.equal(bent(word, name, true), counts, `this file, of "${word}" and "${name}"`)
  }
  // Chance is taken with it: such a text shows the English sentence.
  assert.deepEqual(bentIn('Parce que ces oiseaux affectionnent les fourrés denses.', 'Paruline polyglotte'), ['parce'])
  // A listed text whose kind's word had lost the vowel it ends in. Danish, Pūkeko: "høns" is the plural of "høne".
  assert.deepEqual(bentIn('Disse fugle, også kendt som purpurhøns, kan danne sociale grupper.', 'Østlig Sultanhøne'), ['purpurhøns'])
  assert.deepEqual(bentIn('dessa duvor och andra hönor', 'Ringduva Präriehöna'), ['duvor', 'honor'])
  // A name's word that ends in no vowel is asked by its own last three letters alone, as before.
  assert.deepEqual(bentIn('de vogel trok naar het zuiden', 'Zwarte roodstaart'), [])
  for (const [word, name, counts] of [['purpurhøns', 'sultanhøne', true], ['duvor', 'ringduva', true], ['naar', 'roodstaart', false],
    ['hons', 'ona', false]]) {
    assert.equal(sameAnyWord(word, name, true), counts, `the script, of "${word}" and "${name}"`)
    assert.equal(bent(word, name, true), counts, `this file, of "${word}" and "${name}"`)
  }
  // Against the English and the scientific name three like first letters count in two short words alone, as they did.
  assert.deepEqual(bentIn('une espèce andalouse', 'Vautour des montagnes', ['Andean Condor', 'Vultur gryphus']), [])
  assert.equal(sameAnyWord('andalouse', 'andean'), false)
  assert.equal(bent('andalouse', 'andean'), false)
  // A telling part of three letters that these rules do not find is let stand, as "red" is beside "Reddish" in English.
  assert.deepEqual(bentIn('de rode veren op hun kop', 'Roodvoorhoofdkanarie'), [])
})

test('a language\'s own text is a hint only for a bird it names itself, and only where the text holds no word of the bird\'s names', () => {
  const languages = readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).map(name => name.replace(/\.json$/, ''))
  const byKey = new Map(pool.map(card => [keyOf(card), card]))
  const faults = []
  const listed = new Map(languages.map(code => [code, []]))
  for (const [key, codes] of Object.entries(file.own)) {
    assert.ok(key in file.hints, `${key} has a language's text for a hint and no sentence in English: the hints are the same in every language`)
    for (const code of codes.split(' ')) {
      assert.ok(listed.has(code), `${key} names "${code}", which is no language of the site`)
      listed.get(code).push(key)
    }
  }
  for (const code of languages) {
    const birds = JSON.parse(read(`src/assets/data/i18n/${code}.json`)).birds ?? {}
    if (NO_SPACES.has(code)) {
      assert.deepEqual(listed.get(code), [], `${code} is written without spaces between its words: none of its texts is a hint`)
      continue
    }
    for (const key of listed.get(code)) {
      const card = byKey.get(key)
      const entry = birds[card.id] ?? {}
      const own = String(entry['Common name'] ?? '').trim()
      const text = String(entry['Flavor text'] ?? '').trim()
      if (!text) faults.push(`${code}: ${card['Common name']} has no flavour text in the language's file`)
      if (!own) faults.push(`${code}: ${card['Common name']} has no name of the language's own, so its kind's word cannot be held out of a text`)
      // Where the printed text names the bird, its translation does too, in a form no rule can be sure to find.
      if (file.hints[key] !== String(card['Flavor text']).trim())
        faults.push(`${code}: ${card['Common name']} has a changed sentence in English, so its translated text is no hint`)
      const held = bentIn(text, own, [card['Common name'], card['Scientific name']])
      if (held.length) faults.push(`${code}: ${card['Common name']} (${own}): "${text}" holds ${held.join(', ')}`)
    }
  }
  assert.deepEqual(faults, [], `a language file has changed, or the rule has. ${WAY_OUT}`)
  // English itself is no language of the lists: its sentences are `hints`.
  assert.ok(!listed.has('en'))
})
