// The symbols in the language files: every one a text asks for is a picture the site has.
//
// Card text names a symbol in square brackets: `[die]`, `[wetland]`. IconizePipe turns every
// `[name]` written in small letters, `-` and `_` into an <img> of assets/icons/png/<name>.webp,
// whatever the name is. So a marker that is misspelt (`[dice]` for `[die]`) is a broken picture
// on the card, and every other square bracket is printed as it stands: the two around a
// translated name (`[forrådet]`), and the one of a marker that lost its other bracket (`[die`,
// `[die)`). Nothing else notices either: the file is valid JSON, every id in it exists, and the
// browser tests open a handful of cards in each language.
//
// Two rules, for every text of the sheets the site reads (Birds, Bonuses, Other):
//   1. a marker, as the pipe reads one, names a picture in src/assets/icons/png;
//   2. a square bracket that is no part of a marker is printed as a letter, which is right only
//      where the English text of the same field prints such brackets too (`[specified food
//      type]` in appendix entries of the Asia birds, `[*]`, `[Fan Made]`). So what is left of
//      the brackets once the markers are taken out stands in pairs, one that opens and the next
//      one closing, and a text has no more such pairs than its English text. The full-width
//      brackets a Japanese keyboard types (`［die］`) are brackets here: the pipe draws nothing
//      for them.
// The English card data is the measure for rule 2, so it is held to rule 1 here as well, and to
// the pairs.
//
// The language files are made from the i18n/*.xlsx workbooks by `npm run i18n` (scripts/i18n: the
// workbooks are read into the translation memory, and the files are built from it). A failure
// here is corrected in the workbook and the file is made again, never by editing the JSON. The
// table of symbols a translator can use is in i18n/README.md.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const load = path => JSON.parse(read(path))

// A marker as the pipe reads one, and the pieces of a text that have to do with brackets: a
// marker, or one square bracket of either width that is no part of a marker.
const MARKER = /\[([a-z\-_]+)\]/g
const PIECES = /\[[a-z\-_]+\]|[\[\]［］]/g
const opens = bracket => bracket === '[' || bracket === '［'

/**
 * The square brackets of a text that the pipe leaves alone, as the page prints them. `pairs`
 * are the ones that stand as a pair, each with what is between the two (`[forrådet]`,
 * `[[egg]/[card]]`); `strays` are the others, each with the word it stands in (`muligt].`).
 */
const printed = text => {
  const left = [...text.matchAll(PIECES)].filter(piece => piece[0].length === 1)
  const pairs = []
  const strays = []
  for (let i = 0; i < left.length; i++) {
    const [bracket, next] = [left[i], left[i + 1]]
    if (opens(bracket[0]) && next && !opens(next[0])) {
      pairs.push(text.slice(bracket.index, next.index + 1))
      i++
    } else
      strays.push(text.slice(0, bracket.index).match(/\S*$/)[0] + bracket[0] + text.slice(bracket.index + 1).match(/^\S*/)[0])
  }
  return { pairs, strays }
}

// One line per piece of text, with how often it occurs: "[invertabrate] x3".
const tally = pieces => [...new Set(pieces)]
  .map(piece => `${piece}${pieces.filter(other => other === piece).length > 1 ? ` x${pieces.filter(other => other === piece).length}` : ''}`)
  .join(', ')

// What the check says of a text. KNOWN below names its texts by the same sentences.
const noSymbol = shown => `${shown} is no symbol: the site has no picture of that name`
const asLetters = (shown, allowed) =>
  `${shown} is printed as it stands, brackets and all, and the English text has ${allowed || 'no'} such brackets`
const halfOfAPair = shown => `a square bracket without its other half is printed as it stands: ${shown}`

/**
 * What is wrong with the brackets of one text: a list of sentences, empty when nothing is.
 * `english` is the English text of the same field, or nothing where there is none.
 */
const faults = (text, english, symbols) => {
  const unknown = [...text.matchAll(MARKER)].filter(marker => !symbols.has(marker[1])).map(marker => marker[0])
  const { pairs, strays } = printed(text)
  const allowed = printed(english ?? '').pairs.length
  return [
    ...(unknown.length ? [noSymbol(tally(unknown))] : []),
    ...(pairs.length > allowed ? [asLetters(tally(pairs), allowed)] : []),
    ...(strays.length ? [halfOfAPair(tally(strays))] : []),
  ]
}

// Known, and left as they are: texts that print a square bracket where the English card prints
// none. No picture is broken in them, and what belongs there instead is the translation's to
// say. A line goes when its text is corrected in the workbook: a line whose text no longer has
// the fault fails the test.
const KNOWN = {
  da: {
    // Acorn Woodpecker, "(hvis muligt]", and Emu, "(rundet op]": an aside closed with the
    // wrong bracket.
    'birds 2 Power text': halfOfAPair('muligt].'),
    'birds 286 Power text': halfOfAPair('op],'),
  },
  // Tropical Kingbird: "vliegen o[ een insect af".
  nl: { 'birds 693 Flavor text': halfOfAPair('o[') },
  // Common Moorhen, Goldcrest and Short-Toed Treecreeper: one sentence for the three,
  // "Descarte 1 [[egg]/[card]/[wild]].", where each English card names one of the three symbols.
  'pt-BR': {
    'birds 88 Power text': asLetters('[[egg]/[card]/[wild]]', 0),
    'birds 128 Power text': asLetters('[[egg]/[card]/[wild]]', 0),
    'birds 221 Power text': asLetters('[[egg]/[card]/[wild]]', 0),
  },
}

const SYMBOLS = new Set(readdirSync(new URL('src/assets/icons/png/', root))
  .filter(name => name.endsWith('.webp')).map(name => name.slice(0, -'.webp'.length)))

const dir = 'src/assets/data/i18n/'
const languages = readdirSync(new URL(dir, root)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -'.json'.length))

const byId = cards => Object.fromEntries(cards.map(card => [card.id, card]))
const BIRDS = byId([...load('src/assets/data/master.json'), ...load('src/assets/data/hummingbirds.json')])
const BONUSES = byId(load('src/assets/data/bonus.json'))

// The English text a field of a language file stands for. A bonus card's `Name` is its
// `Bonus card` in the card data, and `English name` is the card's name in either sheet.
const ENGLISH = {
  birds: (id, field) => BIRDS[id]?.[field === 'English name' ? 'Common name' : field],
  bonuses: (id, field) => BONUSES[id]?.[field === 'English name' || field === 'Name' ? 'Bonus card' : field],
  // A row of the Other sheet is keyed by its English text.
  other: key => key,
}

test('the pipe still reads a marker, and names its picture, the way this test assumes', () => {
  const pipe = read('src/app/iconize.pipe.ts')
  assert.ok(pipe.includes(String.raw`const marker = '\\[([a-z\\-\\_]+)\\]'`),
    'IconizePipe reads a marker another way now: change MARKER here to what it takes for one')
  assert.ok(pipe.includes('src="assets/icons/png/$1.webp"'),
    'IconizePipe draws a marker from another place now: change where SYMBOLS is read from')
})

test('there are symbols and language files to check', () => {
  assert.ok(SYMBOLS.has('die') && SYMBOLS.has('invertebrate') && SYMBOLS.size >= 60, `found ${SYMBOLS.size} symbols`)
  assert.ok(languages.length >= 11, `found only ${languages.join(', ')}`)
})

// The check is tried on texts made up for it: each kind of mistake the files have had, a
// marker that lost a bracket, and the brackets that are no mistake.
test('the check finds a misspelt marker and brackets that are not a marker, and passes the ones that are right', () => {
  const symbols = new Set(['die', 'nectar', 'wetland'])
  const wrong = [
    ['Ganhe 1 [dice] do comedouro.', 'Gain 1 [die] from the birdfeeder.'],
    ['tage 1 [forrådet] fra forrådet.', 'gain 1 [nectar] from the general supply.'],
    ['antes de ganhar o [tipo de comida específico].', 'before gaining the specific food type.'],
    ['Ganhe 1 [Die].', 'Gain 1 [die].'],
    ['Ganhe 1 [die 2].', 'Gain 1 [die].'],
    ['Ganhe 1 [die].', undefined, new Set()],
    // English brackets that are letters do not excuse a marker without a picture.
    ['avant de gagner [nourriture].', 'before gaining the [specified food type].'],
    ['avant de gagner [la nourriture] [spécifique].', 'before gaining the [specified food type].'],
    // A marker that is not closed, not opened, closed with another bracket, or in brackets itself.
    ['Ganhe 1 [die do comedouro.', 'Gain 1 [die] from the birdfeeder.'],
    ['Ganhe 1 die] do comedouro.', 'Gain 1 [die] from the birdfeeder.'],
    ['Ganhe 1 [die) do comedouro.', 'Gain 1 [die] from the birdfeeder.'],
    ['Ganhe 1 [[die]] do comedouro.', 'Gain 1 [die] from the birdfeeder.'],
    // Full-width brackets, both or one.
    ['［die］を1個得る。', 'Gain 1 [die].'],
    ['[die］を1個得る。', 'Gain 1 [die].'],
    // Half a pair, where the English text has a pair.
    ['avant de gagner [nourriture spécifique.', 'before gaining the [specified food type].'],
    ['avant de gagner ]nourriture spécifique[.', 'before gaining the [specified food type].'],
  ]
  for (const [text, english, known = symbols] of wrong)
    assert.notDeepEqual(faults(text, english, known), [], `nothing found wrong with ${JSON.stringify(text)}`)
  const right = [
    ['Ganhe 1 [die] do [wetland].', 'Gain 1 [die].'],
    ['avant de gagner [nourriture spécifique].', 'before gaining the [specified food type].'],
    ['un astérisque [*] à côté du coût.', 'an asterisk [*] next to the food cost.'],
    ['指定された［餌］を得る前に。', 'before gaining the [specified food type].'],
    ['Sem símbolos (nem um).', undefined],
  ]
  for (const [text, english] of right)
    assert.deepEqual(faults(text, english, symbols), [], JSON.stringify(text))
  // What it says: the name and how often, the pair as the page prints it, the word a lone
  // bracket stands in.
  assert.deepEqual(faults('[dice] e [dice]', '', symbols), [noSymbol('[dice] x2')])
  assert.deepEqual(faults('Descarte 1 [[die]/[nectar]].', 'Discard 1 [die].', symbols), [asLetters('[[die]/[nectar]]', 0)])
  assert.deepEqual(faults('Tag 1 [die] (hvis muligt].', 'Gain 1 [die], if available.', symbols), [halfOfAPair('muligt].')])
  assert.deepEqual(faults('[Die] [die', 'the [specified food type]', symbols), [halfOfAPair('[die')])
})

// Every text, down to a ruling's, of the card data the site reads in English. A text is its
// own measure here, so what this holds is rule 1 and that no bracket stands without its pair.
test('English: every marker in the card data names a picture, and no bracket is half of a pair', () => {
  const bad = []
  const walk = (value, where) => {
    if (typeof value === 'string') bad.push(...faults(value, value, SYMBOLS).map(fault => `${where}: ${fault}`))
    else if (value && typeof value === 'object')
      for (const [key, inner] of Object.entries(value)) walk(inner, Array.isArray(value) ? where : `${where} ${key}`)
  }
  for (const file of ['master.json', 'hummingbirds.json', 'bonus.json'])
    for (const card of load(`src/assets/data/${file}`)) walk(card, `${file} ${card.id}`)
  walk(load('src/assets/data/general.json'), 'general.json')
  assert.deepEqual(bad, [])
})

for (const language of languages) {
  const file = load(`${dir}${language}.json`)

  test(`${language}: every marker names a picture, and no text has brackets its English text does not have`, () => {
    const bad = []
    for (const [sheet, english] of Object.entries(ENGLISH))
      for (const [row, fields] of Object.entries(file[sheet] ?? {}))
        for (const [field, value] of Object.entries(fields))
          if (typeof value === 'string')
            bad.push(...faults(value, english(row, field), SYMBOLS).map(fault => `${sheet} ${row} ${field}: ${fault}`))
    const known = Object.entries(KNOWN[language] ?? {}).map(([where, fault]) => `${where}: ${fault}`)
    assert.deepEqual(known.filter(fault => !bad.includes(fault)), [],
      'KNOWN in this file names a fault the text no longer has: take the line out')
    assert.deepEqual(bad.filter(fault => !known.includes(fault)), [],
      `correct each in i18n/${language}.xlsx and make the file again (scripts/transform/run.py language-to-json)`)
  })

  // A sheet this test has not heard of would go unchecked without a word.
  test(`${language}: the file has the five sheets this test knows`, () => {
    assert.deepEqual(Object.keys(file).sort(), ['birds', 'bonuses', 'goals', 'other', 'parameters'])
  })
}

test('every text the check knows to be wrong is in a language file there is', () => {
  assert.deepEqual(Object.keys(KNOWN).filter(language => !languages.includes(language)), [])
})

// Left out, and why. The Goals sheet is not checked: the site draws no goal ("`Goals` is not used
// by the site yet", i18n/README.md), and the sheets name their symbols in a way of their own
// (`[duet-token]`, `[beak-left]`, `[beak-right]`, `[dice]`), none of which is a picture; the
// English goals.json has such names too. The day the site reads the goals, those need pictures
// or other names, and the sheet belongs in ENGLISH above. This fails on that day.
test('the site still reads no goal, so the Goals sheet is still left out here', () => {
  const sources = readdirSync(new URL('src/app/', root), { recursive: true })
    .filter(name => /\.(ts|html)$/.test(name) && !/\.spec\.ts$/.test(name))
  assert.ok(sources.length > 50, `found only ${sources.length} files under src/app`)
  // The word in the code itself, however the goals are reached (`payload.goals`, `{ goals }`,
  // goals.json): two comments speak of goals, and comments are taken out first. It is the word
  // that is looked for, not a use of it, because a use can be written in too many ways to
  // know them all. So a file that only says the word, in a label on the page, fails this too.
  const code = source => source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/\/\/.*$/gm, '')
  const readers = sources.filter(name => /\bgoals\b/i.test(code(read(`src/app/${name}`))))
  assert.deepEqual(readers, [], 'these name goals outside a comment. If one of them reads the goals of a language file, '
    + 'add the Goals sheet to the check in this file; if it only says the word, leave that file out of this search by name')
})
