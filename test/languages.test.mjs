// The site's languages are one list, i18n/languages.json, and every file that is named after a language
// goes by the codes in it: the workbook a translator fills in, the language file made from it, the
// species links, the flag in the language picker.
//
//   npm run test:data
//
// A language's code is what `<html lang>` says, what `?lang=` and the `language` cookie hold and what the
// cards of that language are sorted by, so it has to be the code browsers know the language by. Danish
// was `dk` and Japanese `jp` for years: `dk` is Denmark and `jp` is Japan, and neither names a language,
// so a browser sorted both lists as if they were English. The old codes are still read (`formerly`)
// wherever a visitor may bring one, and name no file any more.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const languages = JSON.parse(readFileSync(join(root, 'i18n/languages.json'), 'utf8'))
const codes = languages.map(language => language.code)
const translated = codes.filter(code => code !== 'en')
/** What each language is today, by name (the file says what its fields mean). */
const today = JSON.parse(readFileSync(join(root, 'test/languages-today.json'), 'utf8'))

/** What the site reads of a language (src/app/store/languages.ts). */
const FIELDS = ['code', 'name', 'english', 'dir', 'formerly', 'state', 'edition', 'read', 'offer']

/** The names in `folder` that end in `ending`, without it. */
const named = (folder, ending) => readdirSync(join(root, folder))
  .filter(file => file.endsWith(ending)).map(file => file.slice(0, -ending.length)).sort()

test('every language has a code, its own name, its English name and a direction', () => {
  assert.ok(languages.length > 1)
  for (const language of languages) {
    assert.match(language.code, /^[a-z]{2,3}(-[A-Za-z0-9]+)*$/, JSON.stringify(language))
    assert.ok(language.name?.trim() && language.english?.trim(), `${language.code} has no name`)
    assert.ok(['ltr', 'rtl'].includes(language.dir), `${language.code}: dir is ${language.dir}`)
    assert.deepEqual(Object.keys(language).filter(key => !FIELDS.includes(key)), [],
      `${language.code} has a field the site does not read`)
  }
  assert.equal(new Set(codes).size, codes.length, 'a code is in the list twice')
  assert.ok(codes.includes('en'), 'English is a language of the list: it is the one the others fall back to')
})

// What a first visit goes by (src/app/store/language-choice.ts). A language that has shipped is shown by
// itself to a visitor whose browser asks for it, where a printed edition or a reader stands behind it
// (`edition`, `read`), and is offered in one line otherwise. A language that is only listed is in the
// picker, tagged "partly translated", and the site never picks it.
test('every language says whether it has shipped, and what stands behind it is text', () => {
  for (const language of languages) {
    assert.ok(['shipped', 'listed'].includes(language.state), `${language.code}: state is ${language.state}`)
    for (const field of ['edition', 'read', 'offer']) {
      if (field in language) assert.ok(typeof language[field] === 'string' && language[field].trim(), `${language.code}: ${field} is empty`)
    }
    // The line that offers a language is drawn on an English page, where the language's own file is not
    // loaded: the sentence has to come with the list.
    const offered = language.state === 'shipped' && language.code !== 'en' && !language.edition && !language.read
    if (offered) assert.ok(language.offer, `${language.code} has shipped without an edition or a reader, so it is offered: it needs its sentence (offer)`)
  }
  assert.equal(languages.find(language => language.code === 'en').state, 'shipped', 'English is the language every other falls back to')
})

// The state of the list today, by name: test/languages-today.json says of every language but English
// what a visitor whose browser asks for it gets on a first visit, and the list has to say the same. A
// language changes its state in both, one language at a time, so a line of the list that is changed
// alone, by a slip or by a merge, fails here.
test('today each language is what test/languages-today.json says: shown by itself, offered, or only listed', () => {
  // What the list says of a language, by the rule of src/app/store/language-choice.ts.
  const firstVisit = language => language.state !== 'shipped' ? 'english' : language.edition || language.read ? 'shown' : 'offered'
  const byTheList = Object.fromEntries(languages.filter(language => language.code !== 'en').map(language => [language.code, firstVisit(language)]))
  const byName = Object.fromEntries(Object.entries(today.languages).map(([code, language]) => [code, language.firstVisit]))
  assert.deepEqual(byTheList, byName, 'i18n/languages.json and test/languages-today.json say another thing of a language')
  for (const [code, language] of Object.entries(today.languages)) {
    assert.ok(['shown', 'offered', 'english'].includes(language.firstVisit), `${code}: firstVisit is ${language.firstVisit}`)
    assert.equal(typeof language.machineTexts, 'boolean', `${code}: machineTexts says whether the language has a machine's texts`)
    assert.deepEqual(Object.keys(language).filter(key => !['firstVisit', 'machineTexts', 'noGlyph', 'heldBack', 'englishTexts', 'untilRead'].includes(key)), [], `${code} says something no test reads`)
    // A language that is held back is only listed, though its texts are there, and says which cards hold it back.
    if (language.heldBack !== undefined) {
      assert.match(String(language.heldBack), /\(card \d+\)/, `${code}: heldBack names the cards that hold the language back`)
      assert.equal(language.firstVisit, 'english', `${code} is held back, so it is only listed`)
      assert.ok(language.machineTexts, `${code} is held back for texts that a translation run brought`)
    }
    // A language that shows too many of its card texts in English is only listed, though its texts are there, and says how many.
    if (language.englishTexts !== undefined) {
      assert.match(String(language.englishTexts), /^\d+ of \d+ card texts /, `${code}: englishTexts begins with how many of how many card texts are shown in English`)
      assert.equal(language.firstVisit, 'english', `${code} shows too many of its card texts in English, so it is only listed`)
      assert.ok(language.machineTexts, `${code}: englishTexts is said of a language that a translation run brought texts for`)
    }
    // A language that waits for a reader is only listed, whatever its count is, and says in words what it waits for.
    if (language.untilRead !== undefined) {
      assert.match(String(language.untilRead), /until a person has read its texts/, `${code}: untilRead says what the language waits for`)
      assert.equal(language.firstVisit, 'english', `${code} waits for a reader, so it is only listed`)
      assert.ok(language.machineTexts, `${code}: untilRead is said of a language whose card texts a translation run brought`)
    }
  }
  // A sentence that offers a language is drawn for a language that is offered and for no other, and
  // nobody is named as its reader who has not read it.
  for (const language of languages.filter(language => language.code !== 'en')) {
    if (byName[language.code] === 'offered') assert.ok(language.offer, `${language.code} is offered, so it has its sentence (offer)`)
    else assert.ok(!language.offer || today.languages[language.code].heldBack || today.languages[language.code].englishTexts,
      `${language.code}: a language has its sentence (offer) while it is offered, and keeps it only while its cards or its count of English card texts hold it back from that`)
    assert.ok(!language.read, `${language.code}: no person has read a language's texts for this list yet; say who and when in the same change as the test`)
  }
  // English is the language the site is written in: nobody is offered it, and nobody is named as its reader.
  const english = languages.find(language => language.code === 'en')
  assert.ok(!english.offer && !english.read, 'English has no sentence that offers it and no reader')
})

// What a language's built files hold has to be what the record says of it: a text that a machine
// translated is marked in the file (`m`), on a card's entry or on a row of the interface.
// How many of a language's card texts are shown in English: of the texts of a card that are not its
// name and whose English text has a word, those the language's built file has no text for. The states
// of the languages of a translation run were decided by that count: shipped where it is at most 2 in
// 100. A change of an English card text takes the run's line of that text out of the built file until
// the text is translated again, so a language can come to stand past that line. It then says so in
// today's record (englishTexts), with the two numbers, and this test holds them to the built file: on
// the day its texts have followed, it fails here and says that the line can go. And it fails on a
// language with a machine's texts that is past the line and does not say so, which is how a change of
// English texts that takes a shipped language past the line is noticed.
const CARD_TEXTS = { birds: ['Power text', 'Flavor text', 'Note'], bonuses: ['Condition', 'Explanatory text', 'VP', 'Note'] }
const cardData = file => JSON.parse(readFileSync(join(root, 'src/assets/data', file), 'utf8'))
/** Whether a text has a word: a letter is left when its [symbols], <tags> and {places} are taken out. */
const hasWord = text => typeof text === 'string' && /\p{L}/u.test(text.replace(/\[[^\]]*\]|<[^>]*>|\{[^}]*\}/g, ''))
/** [the card texts with a word that the language file has no text for, the card texts with a word] */
const shownInEnglish = (file, cards) => {
  let english = 0
  let all = 0
  for (const [part, fields] of Object.entries(CARD_TEXTS)) {
    for (const card of cards[part]) {
      for (const field of fields) {
        if (!hasWord(card[field])) continue
        all++
        const text = file[part]?.[card.id]?.[field]
        if (typeof text !== 'string' || text.trim() === '') english++
      }
    }
  }
  return [english, all]
}

/** What becomes of a language whose count has come back within the line, in the words of a failure. */
const follows = language => language.untilRead === undefined
  ? 'the language\'s state follows its count, in its line of the list, its line of that file and its row of the guide'
  : 'the language stays only listed, as its line of that file says (untilRead): every card text of it is a machine\'s, and no person has read them'

test('a language of a translation run says how many of its card texts are shown in English exactly where they are more than 2 in 100, with the numbers of its built file', () => {
  // The count itself, on made-up cards: a name, a text without a word and a card's empty field are no card texts.
  const made = {
    birds: [
      { id: 1, 'Common name': 'A', 'Power text': 'Draw 1 [card].', 'Flavor text': 'A bird.', Note: null },
      { id: 2, 'Common name': 'B', 'Power text': '[fish]', 'Flavor text': 'Another.', Note: 'An entry.' },
    ],
    bonuses: [{ id: 1000, 'Bonus card': 'C', Condition: 'Birds', 'Explanatory text': null, VP: '2[point]', Note: 'About it.' }],
  }
  assert.deepEqual(shownInEnglish({ birds: {}, bonuses: {} }, made), [6, 6])
  assert.deepEqual(shownInEnglish({
    birds: { 1: { 'Common name': 'Ein A', 'Power text': 'Zieh 1 [card].' }, 2: { Note: ' ' } },
    bonuses: { 1000: { Condition: 'Vögel', Note: 'Dazu.' } },
  }, made), [3, 6])

  const cards = { birds: [...cardData('master.json'), ...cardData('hummingbirds.json')], bonuses: cardData('bonus.json') }
  for (const [code, language] of Object.entries(today.languages)) {
    if (!language.machineTexts) continue
    const [english, all] = shownInEnglish(JSON.parse(readFileSync(join(root, `src/assets/data/i18n/${code}.json`), 'utf8')), cards)
    const within = english * 100 <= 2 * all
    if (language.englishTexts === undefined) {
      assert.ok(within, `${code}: its built file has no text for ${english} of ${all} card texts, which is more than 2 in 100. `
        + 'Such a language is only listed, and its line of test/languages-today.json says so (englishTexts), until the texts have a translation again')
      continue
    }
    const [, said, of] = String(language.englishTexts).match(/^(\d+) of (\d+) card texts /).map(Number)
    assert.deepEqual([said, of], [english, all],
      `${code}: test/languages-today.json says that ${said} of ${of} card texts are shown in English, and its built file has no text for ${english} of ${all}. `
      + (within
        ? `That is at most 2 in 100: englishTexts can go, and ${follows(language)}`
        : 'Put the two numbers right'))
    assert.ok(!within, `${code}: ${english} of ${all} card texts in English is at most 2 in 100: englishTexts can go, and ${follows(language)}`)
  }
})

// A language whose every card text is a machine's is not shown by itself (answered on 13 December
// 2026). The list shows a language by itself where it has shipped with an edition or a reader behind
// it, and a language ships by its count. So a language with an edition recorded whose printed edition
// gave no card text (Turkish: its workbook has birds' names) would be shown by itself on the day a
// translation run has brought every card text, with not one of them read by a person. Its line of
// today's record says that it stays only listed until a person has read its texts (untilRead), and
// that line holds whatever its count is. On the day a person has read them the list names the reader
// (`read`): the line goes, and the language's state follows its count like any other's.
// And a language that is only listed although its count would make it shipped says why, in one of
// three ways: the cards that hold it back (heldBack), that it waits for a reader (untilRead), or the
// list has nothing behind it, neither an edition nor a reader nor a sentence that offers it, so that
// it cannot be offered.
/** [the card texts of a language file that are marked as a machine's, its other card texts] */
const machineAndOther = (file, cards) => {
  let machine = 0
  let other = 0
  for (const [part, fields] of Object.entries(CARD_TEXTS)) {
    for (const card of cards[part]) {
      for (const field of fields) {
        if (!hasWord(card[field])) continue
        const entry = file[part]?.[card.id]
        const text = entry?.[field]
        if (typeof text !== 'string' || text.trim() === '') continue
        if (entry.m?.includes(field)) machine++
        else other++
      }
    }
  }
  return [machine, other]
}
/** What is wrong with the states of the languages of `record` by those two rules: a sentence for each fault, which names the language. */
const stateFaults = (list, record, fileOf, cards) => {
  const faults = []
  for (const [code, language] of Object.entries(record)) {
    const listed = list.find(entry => entry.code === code) ?? {}
    const file = fileOf(code)
    const [machine, other] = machineAndOther(file, cards)
    const [english, all] = shownInEnglish(file, cards)
    const within = english * 100 <= 2 * all
    const machineOnly = machine > 0 && other === 0
    // Texts that no person has read: the list names no reader of them.
    const unread = machineOnly && !listed.read
    if (unread && language.firstVisit === 'shown')
      faults.push(`${code}: every one of its ${machine} card texts is a machine's, the list names no reader of them, and a first visit is shown the site in it by itself. `
        + 'A language whose every card text is a machine\'s is not shown by itself until a person has read its texts')
    if (unread && listed.edition && language.untilRead === undefined)
      faults.push(`${code}: every one of its ${machine} card texts is a machine's and the list has an edition for it and no reader, so its count alone would show it by itself. `
        + 'Its line of test/languages-today.json says that it stays only listed until a person has read its texts (untilRead)')
    if (language.untilRead !== undefined && !machineOnly)
      faults.push(`${code}: untilRead is said of a language whose every card text is a machine's, and its built file has ${other} card texts that are not: the line can go, and the language's state follows its count`)
    if (language.untilRead !== undefined && machineOnly && listed.read)
      faults.push(`${code}: untilRead says that the language waits for a reader, and the list names one (read): the line can go, and the language's state follows its count`)
    if (within && language.firstVisit === 'english' && language.heldBack === undefined && language.untilRead === undefined
      && (listed.edition || listed.read || listed.offer))
      faults.push(`${code}: ${english} of ${all} card texts are shown in English, which is at most 2 in 100 and would make it shipped, and it is only listed. `
        + 'Its line of test/languages-today.json says why: the cards that hold it back (heldBack), or that it waits for a reader (untilRead)')
  }
  return faults
}

test('a language whose every card text is a machine\'s is not shown by itself, and a language that is only listed against its count says why', () => {
  const cards = { birds: [...cardData('master.json'), ...cardData('hummingbirds.json')], bonuses: cardData('bonus.json') }
  const files = Object.fromEntries(Object.keys(today.languages).map(code =>
    [code, JSON.parse(readFileSync(join(root, `src/assets/data/i18n/${code}.json`), 'utf8'))]))
  const fileOf = code => files[code]
  assert.deepEqual(stateFaults(languages, today.languages, fileOf, cards), [])

  // The rules, tried on changed copies in memory: each fault has to be named, with its language.
  const named = (faults, code, words) => faults.length === 1 && faults[0].startsWith(`${code}: `) && faults[0].includes(words)
  const changed = (code, change) => ({ ...today.languages, [code]: change({ ...today.languages[code] }) })
  const without = (language, field) => { delete language[field]; return language }
  /** A language file in which every card text has a text: what a translation run leaves, each new text marked as a machine's. */
  const translatedAgain = code => {
    const file = structuredClone(files[code])
    for (const [part, fields] of Object.entries(CARD_TEXTS)) {
      for (const card of cards[part]) {
        for (const field of fields) {
          if (!hasWord(card[field])) continue
          const entry = file[part][card.id] ??= {}
          if (typeof entry[field] === 'string' && entry[field].trim() !== '') continue
          entry[field] = 'x'
          entry.m = [...entry.m ?? [], field]
        }
      }
    }
    return file
  }
  const withFile = (code, file) => other => other === code ? file : files[other]

  // A language that waits for a reader: one with an edition whose every card text is a machine's.
  // (Where the record has none, the rule is tried on the made-up language below.)
  const waiting = Object.keys(today.languages).filter(code => today.languages[code].untilRead !== undefined)
  for (const code of waiting) {
    // Its line taken out, as it stands today.
    const out = stateFaults(languages, changed(code, language => without(language, 'untilRead')), fileOf, cards)
    assert.ok(out.length > 0 && out.every(fault => fault.startsWith(`${code}: `)) && out.some(fault => fault.includes('untilRead')),
      `${code}: its untilRead taken out is not named`)
    // Its line taken out on the day its count is within the rule again: listed with no reason, and no reader.
    const again = withFile(code, translatedAgain(code))
    const lineOut = changed(code, language => without(without(language, 'untilRead'), 'englishTexts'))
    const faults = stateFaults(languages, lineOut, again, cards)
    assert.ok(faults.length > 0 && faults.every(fault => fault.startsWith(`${code}: `)) && faults.some(fault => fault.includes('untilRead')),
      `${code}: its untilRead taken out, with every card text translated again, is not named`)
    // And its state made to follow that count, in the list and in the record: shown by itself.
    const shipped = languages.map(entry => entry.code === code ? { ...entry, state: 'shipped' } : entry)
    const shown = changed(code, language => ({ ...without(without(language, 'untilRead'), 'englishTexts'), firstVisit: 'shown' }))
    assert.ok(stateFaults(shipped, shown, again, cards).some(fault => fault.startsWith(`${code}: `) && fault.includes('is not shown by itself')),
      `${code}: shown by itself with every card text a machine's is not named`)
    // The day a person has read its texts: the list names the reader, and the line that it waits has to go.
    const readBy = shipped.map(entry => entry.code === code ? { ...entry, read: 'a reader, on a day' } : entry)
    assert.ok(named(stateFaults(readBy, changed(code, language => ({ ...without(language, 'englishTexts'), firstVisit: 'shown' })), again, cards), code, 'the list names one'),
      `${code}: its untilRead beside a reader in the list is not named`)
    // Then the language follows its count: within the rule, with an edition and a reader, it is shown by itself.
    assert.deepEqual(stateFaults(readBy, shown, again, cards), [])
    // With its line, the day its count is within the rule is no fault: it stays only listed.
    assert.deepEqual(stateFaults(languages, changed(code, language => without(language, 'englishTexts')), again, cards), [])
  }

  // A language that its cards hold back: within its count, only listed, with an edition or a sentence in the list.
  const held = Object.keys(today.languages).filter(code => {
    const [english, all] = shownInEnglish(files[code], cards)
    return today.languages[code].heldBack !== undefined && today.languages[code].untilRead === undefined && english * 100 <= 2 * all
  })
  for (const code of held) {
    assert.ok(named(stateFaults(languages, changed(code, language => without(language, 'heldBack')), fileOf, cards), code, 'heldBack'),
      `${code}: its heldBack taken out is not named`)
  }
  // No language is held back within its count today? Then the rule is tried on a made-up one.
  const made = {
    birds: [{ id: 1, 'Common name': 'A', 'Power text': 'Draw 1 [card].', 'Flavor text': 'A bird.', Note: null }],
    bonuses: [{ id: 1000, 'Bonus card': 'C', Condition: 'Birds', 'Explanatory text': null, VP: '2[point] each', Note: null }],
  }
  const printed = { birds: { 1: { 'Power text': 'a', 'Flavor text': 'b' } }, bonuses: { 1000: { Condition: 'c', VP: 'd' } } }
  const machines = { birds: { 1: { 'Power text': 'a', 'Flavor text': 'b', m: ['Power text', 'Flavor text'] } }, bonuses: { 1000: { Condition: 'c', VP: 'd', m: ['Condition', 'VP'] } } }
  assert.deepEqual(machineAndOther(printed, made), [0, 4])
  assert.deepEqual(machineAndOther(machines, made), [4, 0])
  const one = (entry, line, file) => stateFaults([{ code: 'xx', ...entry }], { xx: { machineTexts: true, ...line } }, () => file, made)
  assert.deepEqual(one({ state: 'listed', edition: 'A publisher' }, { firstVisit: 'english', heldBack: 'the name of A (card 1) leaves its plate' }, printed), [])
  assert.ok(named(one({ state: 'listed', edition: 'A publisher' }, { firstVisit: 'english' }, printed), 'xx', 'heldBack'))
  assert.ok(named(one({ state: 'listed', offer: 'A sentence.' }, { firstVisit: 'english' }, printed), 'xx', 'heldBack'))
  // Nothing behind it in the list: it cannot be offered, and that is its reason.
  assert.deepEqual(one({ state: 'listed' }, { firstVisit: 'english' }, machines), [])
  // Every card text a machine's: offered is no fault, shown by itself is, and with an edition the line has to be there.
  assert.deepEqual(one({ state: 'shipped', offer: 'A sentence.' }, { firstVisit: 'offered' }, machines), [])
  assert.ok(one({ state: 'shipped', edition: 'A publisher' }, { firstVisit: 'shown' }, machines).some(fault => fault.includes('is not shown by itself')))
  // (Within its count as well, so both rules name it: no line that it waits, and no reason for being listed.)
  const unsaid = one({ state: 'listed', edition: 'A publisher' }, { firstVisit: 'english' }, machines)
  assert.ok(unsaid.length === 2 && unsaid.every(fault => fault.startsWith('xx: ') && fault.includes('untilRead')))
  assert.deepEqual(one({ state: 'listed', edition: 'A publisher' }, { firstVisit: 'english', untilRead: 'until a person has read its texts' }, machines), [])
  // Read by a person: the list names the reader, the line goes, and shown by itself is no fault.
  const reader = { edition: 'A publisher', read: 'a reader, on a day' }
  assert.deepEqual(one({ state: 'shipped', ...reader }, { firstVisit: 'shown' }, machines), [])
  assert.ok(named(one({ state: 'shipped', ...reader }, { firstVisit: 'shown', untilRead: 'until a person has read its texts' }, machines), 'xx', 'the list names one'))
  // A line that says every card text is a machine's of a file that has a printed one.
  assert.ok(named(one({ state: 'listed', edition: 'A publisher' }, { firstVisit: 'english', untilRead: 'until a person has read its texts' }, printed), 'xx', 'the line can go'))
})

test('a language has a machine\'s texts exactly where test/languages-today.json says so, and then it has a rulings file', () => {
  for (const [code, language] of Object.entries(today.languages)) {
    const file = JSON.parse(readFileSync(join(root, `src/assets/data/i18n/${code}.json`), 'utf8'))
    const marked = [...Object.values(file.birds), ...Object.values(file.bonuses)].some(entry => entry.m?.length)
      || Object.values(file.other).some(row => row.m)
    assert.equal(marked, language.machineTexts, `${code}: its language file ${marked ? 'holds' : 'holds no'} text that a machine translated`)
    const rulings = existsSync(join(root, `src/assets/data/rulings/${code}.json`))
    assert.equal(!!file.parameters['Translated rulings']?.Value, rulings, `${code}: the language file says that there is a rulings file exactly when there is one`)
    if (rulings) assert.ok(language.machineTexts, `${code} has a rulings file, and every translated ruling of the site is a machine's today`)
  }
})

// The footer's sentence that the site is no official app of the publisher's is said in English in
// every language: it is a row of every language file, and no file has a text for it. A translation
// run leaves it as it is written, and a file that gains a text for it fails here, so that saying it
// in another language is a decision and no slip of a run or of a workbook.
const NOT_OFFICIAL = 'This is not an official Stonemaier Games app and has no official connection to Wingspan'
test('the sentence that the site is no official app is English in every language file', () => {
  assert.ok(readFileSync(join(root, 'src/app/app.component.html'), 'utf8').includes(`appWords="${NOT_OFFICIAL}"`), 'the footer says the sentence')
  const others = languages.filter(language => language.code !== 'en')
  assert.ok(others.length > 0)
  for (const { code } of others) {
    const { other } = JSON.parse(readFileSync(join(root, `src/assets/data/i18n/${code}.json`), 'utf8'))
    assert.ok(NOT_OFFICIAL in other, `${code}: the sentence is a row of the language file`)
    assert.equal(other[NOT_OFFICIAL].Translated ?? null, null, `${code}: the language file has a text for the sentence, which the site says in English in every language`)
    assert.ok(!other[NOT_OFFICIAL].m, `${code}: the row is marked as a machine's text`)
  }
})

test('every code is one a browser knows the language by', () => {
  for (const code of codes) {
    assert.deepEqual(Intl.getCanonicalLocales(code), [code], `${code} is not written the way the tag is`)
    // A code that names no language (`dk`, `jp`) is not in what Intl has data for, and text in it is
    // sorted, hyphenated and read aloud as the browser's default language.
    assert.deepEqual(Intl.Collator.supportedLocalesOf([code]), [code], `no browser sorts by "${code}"`)
    assert.deepEqual(Intl.DisplayNames.supportedLocalesOf([code]), [code], `no browser has a name for "${code}"`)
  }
})

test('the English name of a language is the one its code has', () => {
  const names = new Intl.DisplayNames(['en'], { type: 'language' })
  for (const language of languages)
    assert.equal(names.of(language.code), language.english, language.code)
})

test('a code the site once used names no language of today, and one language only', () => {
  const former = languages.flatMap(language => language.formerly ?? [])
  assert.equal(new Set(former).size, former.length, 'a former code stands for two languages')
  for (const code of former) {
    assert.ok(!codes.includes(code), `${code} is a language of the list and a former code of another`)
    assert.equal(code, code.toLowerCase().trim(), `${code}: a former code is compared in lower case`)
  }
  // The three the site had. Taking one out breaks every link and every cookie written with it.
  assert.deepEqual(languages.find(language => language.code === 'da').formerly, ['dk'])
  assert.deepEqual(languages.find(language => language.code === 'ja').formerly, ['jp'])
  // `pt` was Portuguese while the site had one Portuguese, the Brazilian edition's.
  assert.deepEqual(languages.find(language => language.code === 'pt-BR').formerly, ['pt'])
})

test('the workbooks, the language files, the species links and the flags are named by the list, and nothing else is', () => {
  assert.deepEqual(named('i18n', '.xlsx').filter(name => name !== 'template'), [...translated].sort(),
    'i18n/<code>.xlsx: one workbook for every language but English, beside the template')
  assert.deepEqual(named('src/assets/data/i18n', '.json'), [...translated].sort(),
    'src/assets/data/i18n/<code>.json: made from the workbooks by the language notebook')
  assert.deepEqual(named('src/assets/data/species', '.json'), [...codes].sort(),
    'src/assets/data/species/<code>.json: made by scripts/species/species-links.py')
})

// Every language has its flag. The picker draws it on its button and at the start of every row of its
// list (src/app/language-picker), from `assets/icons/i18n/<code>.webp`, so a language without the file
// is a broken picture there. The flags are the pictures the language select showed, 80px high and
// drawn 16px high; the `.jpg` beside each is its master and is not shipped.
// The folder can hold a flag before its language is in the list (scripts/flags/flags.json is the record
// of those, and test/flags.test.mjs holds every file of the folder to where it is from). Such a flag is
// no file of the site yet: a build ships a flag for every language of the list and for nothing else.
const FLAGS = 'src/assets/icons/i18n'

/** Whether `name`, a path inside src/assets, is one that the glob `pattern` of angular.json fits. */
const fits = (pattern, name) => new RegExp('^' + pattern.split('**/').map(part => part.split('**').map(piece =>
  piece.split('*').map(text => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')).join('(?:.*/)?') + '$').test(name)

test('every language has its flag, the picker draws it by the language\'s code, and every build ships it', () => {
  for (const { code, english } of languages) {
    const file = `${FLAGS}/${code}.webp`
    assert.ok(existsSync(join(root, file)), `${english} (${code}) has no flag: add ${file}, a WebP picture 80px high like the flags beside it. `
      + 'The language picker draws it on its button and in the language\'s row')
    const bytes = readFileSync(join(root, file))
    assert.ok(bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP', `${file} is not a WebP picture`)
  }
  const waiting = named(FLAGS, '.webp').filter(code => !codes.includes(code))

  // The picker names the flag in two places, each by the code of the language it stands for, with no
  // name of its own (the language's name stands beside it) and with its size.
  const template = readFileSync(join(root, 'src/app/language-picker/language-picker.component.html'), 'utf8')
  const drawn = [...template.matchAll(/<img\b[^>]*>/g)].map(match => match[0])
  assert.deepEqual(drawn.map(img => /\bsrc="assets\/icons\/i18n\/\{\{ ([\w.()]+) \}\}\.webp"/.exec(img)?.[1]), ['current().code', 'language.code'],
    'the picker draws a flag on its button, for the language in use, and one in a row, for the row\'s language')
  for (const img of drawn) {
    assert.match(img, /\balt=""/, `${img}: a flag has an empty alt`)
    assert.match(img, /\bwidth="\d+" height="\d+"/, `${img}: a flag has its width and its height, so that nothing moves when it arrives`)
  }

  // A build configuration replaces a list whole, so every list of copied assets has to take the flags.
  const copies = []
  const look = value => {
    if (Array.isArray(value)) value.forEach(look)
    else if (value && typeof value === 'object') {
      if (value.glob === '**/*' && value.input === 'src/assets') copies.push(value)
      Object.values(value).forEach(look)
    }
  }
  look(JSON.parse(readFileSync(join(root, 'angular.json'), 'utf8')))
  assert.ok(copies.length >= 2, 'the copies of src/assets were not found in angular.json')
  for (const copy of copies) {
    for (const code of codes) {
      const left = (copy.ignore ?? []).filter(pattern => fits(pattern, `icons/i18n/${code}.webp`))
      assert.deepEqual(left, [], `a build does not copy the flag of ${code}: this copy of src/assets leaves it out`)
    }
    // A build ships every flag it copies, and every visitor's service worker fetches it.
    for (const code of waiting) {
      assert.ok((copy.ignore ?? []).some(pattern => fits(pattern, `icons/i18n/${code}.webp`)),
        `a build copies ${FLAGS}/${code}.webp, the flag of no language of the list: leave it out of this copy of src/assets with the line "icons/i18n/${code}.*" until the language is in the list`)
    }
  }
  // The measure itself: it knows a pattern that leaves the flags out, and one that leaves out their masters only.
  assert.ok(fits('icons/i18n/**', 'icons/i18n/de.webp') && fits('**/*.webp', 'icons/i18n/de.webp') && fits('icons/*/de.webp', 'icons/i18n/de.webp'))
  assert.ok(!fits('**/*.jpg', 'icons/i18n/de.webp') && !fits('fonts/**', 'icons/i18n/de.webp') && !fits('icons/*.webp', 'icons/i18n/de.webp'))
})

test('the app has no list of languages of its own', () => {
  // The select, the address and the cookie read src/app/store/languages.ts, which reads the list. A
  // second list in the app is how a language gets a file and no entry in the select, or the other way.
  const own = readFileSync(join(root, 'src/app/store/languages.ts'), 'utf8')
  assert.match(own, /from '\.\.\/\.\.\/\.\.\/i18n\/languages\.json'/)

  const walk = folder => readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(join(folder, entry.name)) : [join(folder, entry.name)])
  const others = codes.filter(code => code !== 'en')
  const lists = []
  const read = walk('src/app').filter(name => name.endsWith('.ts') && !name.endsWith('.spec.ts') && !name.endsWith('store/languages.ts'))
  for (const file of read) {
    // Three or more of the codes as quoted words on one line is a list of languages.
    readFileSync(join(root, file), 'utf8').split('\n').forEach((line, at) => {
      const quoted = [...line.matchAll(/['"`]([a-z]{2})['"`]/g)].map(match => match[1])
      if (new Set(quoted.filter(word => others.includes(word))).size >= 3)
        lists.push(`${file}:${at + 1}`)
    })
  }
  assert.deepEqual(lists, [], 'a list of language codes outside i18n/languages.json')
})
