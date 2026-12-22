#!/usr/bin/env node
// The files the site loads, built from the translation memory:
//
//     i18n/tm/<code>.jsonl           ->  src/assets/data/i18n/<code>.json      the language file
//     i18n/tm/<code>.rulings.jsonl   ->  src/assets/data/rulings/<code>.json   the rulings, where a language has any (rulings.mjs)
//
// A language's texts of the part "The bird" of a card's page are a memory of their own too
// (i18n/tm/<code>.pages.jsonl). Their files are not built here and are not committed: pages.mjs
// builds them, with the site. What is written here is which birds have one, in the language file.
//
//     node scripts/i18n/build.mjs            every language that has a memory
//     node scripts/i18n/build.mjs de uk      these two
//     node scripts/i18n/build.mjs --check    write nothing; fail where a file is not what its memory builds
//     node scripts/i18n/build.mjs --tm <folder> --out <folder> [--shared]
//                                            another folder of memories, built into another folder
//
// A language file has the shape it always had (site.mjs), and beside each text that is not printed it
// says who wrote it, in a short form:
//
//     "m": ["Flavor text", "Note"]            the entry's fields that a machine translated
//     "c": {"Common name": "Wikidata"}        the entry's fields by people, each with its credit
//     "v": {"Common name": 343}               the entry's fields that are a visitor's own wording, sent
//                                             with the site's form: each with the number of its issue,
//                                             and with nobody's name (a line by people that has an
//                                             `issue`; since December 2026)
//     "o": ["Power text"]                     fields whose printed text was typed in for another card
//                                             that has the same English: with --shared, and without it
//                                             in a language whose memory a translation run made
//                                             (sharesPrinted below)
//     "m": true                               on a row of `other`: a machine translated it
//
// A field in none of them is the printed text of that card. A language whose every line is printed
// text has none of these marks, and its file is, byte for byte, what the workbook alone used to give.
//
// What is never built: an `orphan`; a machine's line where the workbook or a person has a text for the
// same card; a person's line of a card's own where a printed text was typed in for that card; a
// machine's line of a text that i18n/tm/<code>.english.jsonl says stays English; and, of the rulings,
// a translation with markup or a symbol its English text does not have.
//
// It reads the memories, the workbooks (for the order of the rows) and the English card data. It makes
// no request and needs nothing but Node.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Memory, byCodePoints, fromWorkbook } from './memory.mjs'
import { HAS_PAGES, pagesOf, readPages } from './pages.mjs'
import { HAS_RULINGS, buildRulings } from './rulings.mjs'
import { BIRD_FIELDS, BONUS_FIELDS, FLAGS, GOAL_FIELDS, memoryCodes, orderOf, places, readSite, said, workbookOf } from './site.mjs'

/** How an entry marks a field by who wrote it. A printed text has no mark. */
const MARK = { machine: 'm', community: 'c' }

/**
 * Which line of the memory each text of a file is built from, for whoever asks: `heard` is set
 * before `build` is called and taken away after it (sheets.mjs does, for the workbooks the site
 * serves), and is told the kind, the row's English name, the field and the line of every text that
 * is built. Nothing is built otherwise for it. One thing a file holds is built from no line and is
 * told to nobody: a flag that a bird has from the English card (see the flags in `build`).
 */
export const lineTaken = { heard: undefined }

/**
 * A card's name as its title: the first letter a capital, by the language's rules. A list of names
 * that people keep (a data set) often writes them with a small letter; the memory keeps the letters
 * of its source and the capital is put on here. Turkish: i is İ and ı is I. Dutch: "ij" is "IJ".
 */
export const asTitle = (name, language) => {
  const first = [...name][0] ?? ''
  if (first === first.toUpperCase() || first !== first.toLowerCase()) return name
  const code = String(language ?? '').split('-')[0].toLowerCase()
  if (code === 'tr' && 'iı'.includes(first)) return { i: 'İ', ı: 'I' }[first] + name.slice(1)
  if (code === 'nl' && name.startsWith('ij')) return `IJ${name.slice(2)}`
  return first.toUpperCase() + name.slice(first.length)
}

/** The texts a list says stay English: `kind` and English text of each line of <code>.english.jsonl. */
export const staysEnglish = text => new Set(text.split('\n').filter(row => row.trim()).map(row => JSON.parse(row))
  .map(({ kind, en }) => `${kind}\u0000${en}`))

/**
 * Whether a language's printed texts are given to every card that prints their English.
 *
 * A memory that a translation run made names, in its first line, the English it was made against
 * (`english`). Such a run writes no line of its own for a text that a workbook has: where a printed
 * text was typed in for some of the cards that print its English, the other cards have no line at
 * all and would stay English beside them. So such a language is built with those texts shared. A
 * memory that is made of its workbook alone has no such first line, and its cards keep the texts
 * that were typed in for them and no other, as they always did; `shared` (the command's `--shared`)
 * shares them in every language.
 */
export const sharesPrinted = (memory, shared = false) => shared || typeof memory.header.english === 'string'

/**
 * A memory as the language file the site loads.
 *
 *   order    the order of the rows (orderOf in site.mjs)
 *   stays    the texts that stay English (staysEnglish)
 *   shared   give a printed text to every card that has its English, also where it was typed in for
 *            some of them only (`on`); such a field is marked "o". Without it a card has the texts
 *            that were typed in for it and no other.
 */
export const build = (site, memory, { order = orderOf(site), stays = new Set(), shared = false } = {}) => {
  const counted = { official: 0, community: 0, machine: 0, sharedFields: 0, staysEnglish: 0 }
  const language = memory.header.language

  /**
   * The line of a text on a card, and how the entry marks it. Two lines can stand for one text of a
   * card, the card's own and the plain one, and the one that is taken is, in this order:
   *
   *   the printed text that was typed in for the card, the card's own line before the plain one;
   *   a line by people, the card's own before the plain one;
   *   with `shared`, the printed text that was typed in for another card with the same English;
   *   a machine's line, the card's own before the plain one.
   *
   * So a printed text stands wherever an edition has one for the card: a line from elsewhere under
   * the card's own name does not take the place of the text the workbook has for that card.
   */
  const pick = (kind, en, card) => {
    const stands = line => line && !line.orphan && !(line.from === 'machine' && stays.has(`${kind}\u0000${en}`))
    const own = memory.get(kind, en, card)
    const plain = en ? memory.get(kind, en) : undefined
    if (own?.from === 'machine' || plain?.from === 'machine')
      counted.staysEnglish += [own, plain].filter(line => line && !line.orphan && !stands(line)).length
    const typedFor = plain && (!plain.on || plain.on.includes(card))
    const candidates = [stands(own) ? [own, MARK[own.from]] : undefined,
      stands(plain) && (typedFor || shared) ? [plain, typedFor ? MARK[plain.from] : 'o'] : undefined].filter(Boolean)
    return candidates.find(([line, mark]) => line.from === 'official' && mark !== 'o')
      ?? candidates.find(([line]) => line.from === 'community')
      ?? candidates.find(([line]) => line.from !== 'machine') ?? candidates[0] ?? []
  }

  const entry = (card, fields, english, flags = []) => {
    const row = { 'English name': card }
    const marks = {}
    // Whether the workbook says anything of this card: a text it has for the card itself (and not
    // another card's printed text, "o"), or a flag.
    let typed = false
    for (const [mine, kind, theirs] of fields) {
      const [line, mark] = pick(kind, said(english[theirs]) ? english[theirs] : '', card)
      row[mine] = line ? line.t : null
      if (!line) continue
      if (fromWorkbook(line) && mark !== 'o') typed = true
      if (kind === 'name' && line.from === 'community' && !fromWorkbook(line)) row[mine] = asTitle(line.t, language)
      counted[line.from]++
      lineTaken.heard?.(kind, card, mine, line)
      if (mark === 'm') (marks.m ??= []).push(mine)
      // A line by people that came with an issue is a visitor's own wording: the entry says the
      // issue's number in the place of a credit, because the site knows no name for a visitor.
      if (mark === 'c' && line.issue !== undefined) (marks.v ??= {})[mine] = line.issue
      else if (mark === 'c') (marks.c ??= {})[mine] = line.by ?? ''
      if (mark === 'o') {
        (marks.o ??= []).push(mine)
        counted.sharedFields++
      }
    }
    // The four flags say whether a bird counts for a bonus card that goes by the bird's name, and the
    // site takes them from the language file for every bird the file has an entry for. A flag is a
    // cell of the workbook: an empty one says that the bird does not count in that edition. A bird
    // that the workbook says nothing of had no entry before a translation run and counted by its
    // English name. With a run's texts it has an entry, so its flags are the English card's there,
    // and it goes on counting as it did. A bird that has no line at all gets no flag here, and so
    // no entry, as before; a flag of the workbook alone still makes one, as before.
    const own = flags.map(flag => memory.get('flag', flag, card)).map(line => line && !line.orphan ? line : undefined)
    const asEnglish = !typed && !own.some(Boolean) && fields.some(([mine]) => row[mine] !== null)
    // A flag that comes from a line of the memory is a text of the language, and whoever listens is
    // told its line. A flag that is the English card's has no line and is told to nobody.
    flags.forEach((flag, at) => {
      row[flag] = asEnglish ? (said(english[flag]) ? english[flag] : null) : own[at] ? own[at].t : null
      if (!asEnglish && own[at]) lineTaken.heard?.('flag', card, flag, own[at])
    })
    return { ...row, ...marks }
  }

  /** Whether somebody filled a row in: one that holds its English name and nothing else says nothing. */
  const filled = ([, row]) => Object.entries(row).some(([field, value]) =>
    !['English name', 'm', 'c', 'o', 'v'].includes(field) && value !== null && String(value).trim() !== '')

  // A plain object lists keys that are whole numbers first and in rising order, whatever order they
  // were put in. The parts of a language file are in the order of the workbook's rows, so each is a Map.
  const birds = order.birds.map(id => [id, entry(site.birds.get(id)['Common name'], BIRD_FIELDS, site.birds.get(id), FLAGS)])
  const bonuses = order.bonuses.map(id => [id, entry(site.bonuses.get(id)['Bonus card'], BONUS_FIELDS, site.bonuses.get(id))])
  const goals = order.goals.map(id => {
    const name = site.goals.get(id)
    const row = { 'English name': name }
    for (const [mine, kind] of GOAL_FIELDS) {
      const line = kind === 'goal.name' ? memory.get(kind, name) : memory.get(kind, '', name)
      row[mine] = line && !line.orphan ? line.t : null
      if (row[mine] !== null) lineTaken.heard?.(kind, name, mine, line)
    }
    return [id, row]
  })
  const other = order.other.map(label => {
    const line = memory.get('ui', label)
    const built = line && !line.orphan && !(line.from === 'machine' && stays.has(`ui\u0000${label}`))
    if (built) counted[line.from]++
    if (built) lineTaken.heard?.('ui', label, 'Translated', line)
    return [label, { Translated: built ? line.t : null, ...(built && line.from === 'machine' ? { m: true } : {}) }]
  })
  const parameters = memory.header.parameters ?? Object.fromEntries(site.parameters.map(name => [name, { Value: null }]))
  return { counted, file: new Map([['birds', new Map(birds.filter(filled))], ['bonuses', new Map(bonuses.filter(filled))],
    ['goals', new Map(goals.filter(filled))], ['other', new Map(other)], ['parameters', new Map(Object.entries(parameters))]]) }
}

/**
 * The bytes of a built file: what `simplejson.dump(result, fp, indent=2)` wrote for the language
 * files, which is ASCII only, two spaces a level and no line end after the last brace. A Map is
 * written as an object with its keys in the Map's order.
 */
export const dump = value => {
  const text = one => JSON.stringify(one).replace(/[\u007f-\uffff]/g, unit => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`)
  const write = (one, indent) => {
    const inner = `${indent}  `
    if (Array.isArray(one)) return one.length ? `[\n${one.map(part => `${inner}${write(part, inner)}`).join(',\n')}\n${indent}]` : '[]'
    if (one !== null && typeof one === 'object') {
      const entries = one instanceof Map ? [...one] : Object.entries(one)
      return entries.length ? `{\n${entries.map(([key, part]) => `${inner}${text(String(key))}: ${write(part, inner)}`).join(',\n')}\n${indent}}` : '{}'
    }
    return text(one)
  }
  return write(value, '')
}

/**
 * Builds the files of `codes` (every language with a memory where none is named), or with `check`
 * writes nothing. Returns, by language, what was built and whether the files on disk were that.
 */
export const run = ({ at = places(), codes = [], check = false, shared = false, memories = at.memories, out = undefined } = {}) => {
  const site = readSite(at)
  const languageFiles = out ?? at.languageFiles
  const rulingsFiles = out ? path.join(out, 'rulings') : at.rulingsFiles
  const result = {}
  const all = fs.existsSync(memories) ? memoryCodes({ memories }) : []
  let birds
  for (const code of codes.length ? codes : all) {
    const beside = name => path.join(memories, `${code}.${name}`)
    if (!fs.existsSync(beside('jsonl'))) throw new Error(`${code}: no memory (${path.relative(at.root, beside('jsonl'))})`)
    const memory = Memory.load(beside('jsonl'))
    const stays = fs.existsSync(beside('english.jsonl')) ? staysEnglish(fs.readFileSync(beside('english.jsonl'), 'utf8')) : new Set()
    const order = orderOf(site, workbookOf(at.workbooks, code))
    const { file, counted } = build(site, memory, { order, stays, shared: sharesPrinted(memory, shared) })
    // A language that has translated rulings says so in its language file, and the site asks for the
    // rulings file of no other language.
    const rulings = fs.existsSync(beside('rulings.jsonl')) ? buildRulings(Memory.load(beside('rulings.jsonl')), stays) : undefined
    if (rulings?.count) file.get('parameters').set(HAS_RULINGS, { Value: true })
    // A language that has texts of the part about the bird names the birds whose part has a file, and
    // the site asks for the file of no other bird. The files themselves are pages.mjs's to write.
    const pages = fs.existsSync(beside('pages.jsonl')) ? pagesOf(birds ??= readPages(at), memories, code, stays) : undefined
    if (pages?.files.size) file.get('parameters').set(HAS_PAGES, { Value: [...pages.files.keys()] })
    const wanted = [[path.join(languageFiles, `${code}.json`), dump(file)]]
    if (rulings?.count) wanted.push([path.join(rulingsFiles, `${code}.json`), dump(rulings.file)])
    const differs = []
    for (const [name, text] of wanted) {
      const before = fs.existsSync(name) ? fs.readFileSync(name, 'utf8') : undefined
      if (before === text) continue
      differs.push(path.relative(at.root, name))
      if (check) continue
      fs.mkdirSync(path.dirname(name), { recursive: true })
      fs.writeFileSync(name, text)
    }
    // A rulings file that no memory builds any more is a file the site would go on loading.
    const left = path.join(rulingsFiles, `${code}.json`)
    if (!rulings?.count && fs.existsSync(left)) {
      differs.push(`${path.relative(at.root, left)} (no rulings memory builds it)`)
      if (!check) fs.unlinkSync(left)
    }
    result[code] = { differs, counted, birds: file.get('birds').size, bonuses: file.get('bonuses').size, goals: file.get('goals').size,
      interface: [...file.get('other').values()].filter(row => row.Translated !== null).length,
      rulings: rulings?.count ?? 0, problems: rulings?.problems ?? [], pages: pages?.files.size ?? 0, pagesProblems: pages?.problems ?? [] }
  }
  return result
}

const main = argv => {
  const value = flag => argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined
  const taken = new Set(['--tm', '--out'].flatMap(flag => argv.includes(flag) ? [argv.indexOf(flag), argv.indexOf(flag) + 1] : []))
  const codes = argv.filter((word, at) => !word.startsWith('--') && !taken.has(at))
  const check = argv.includes('--check')
  const result = run({ codes, check, shared: argv.includes('--shared'),
    memories: value('--tm') ? path.resolve(value('--tm')) : undefined, out: value('--out') ? path.resolve(value('--out')) : undefined })
  let wrong = 0
  for (const [code, built] of Object.entries(result).sort(([a], [b]) => byCodePoints(a, b))) {
    const by = built.counted
    const counted = `${built.birds} birds, ${built.bonuses} bonus cards, ${built.goals} goals, ${built.interface} texts of the interface; `
      + `texts: ${by.official} printed, ${by.community} by people, ${by.machine} by a machine`
      + (built.rulings ? `; ${built.rulings} rulings and headings` : '')
      + (built.pages ? `; the part about the bird of ${built.pages} birds` : '')
    for (const problem of built.problems) console.error(`${code}, a ruling that is not built: ${problem}`)
    for (const problem of built.pagesProblems) console.error(`${code}, the pages: ${problem}`)
    if (built.problems.length || built.pagesProblems.length) wrong++
    if (!built.differs.length) console.log(`${code}: as the memory builds it. ${counted}`)
    else if (!check) console.log(`${code}: written ${built.differs.join(', ')}. ${counted}`)
    else {
      wrong++
      console.error(`${code}: not what the memory builds: ${built.differs.join(', ')}`)
    }
  }
  if (wrong) {
    if (check) console.error('\nThe language files are made, not written: run `npm run i18n`, which reads the workbooks into the memory and builds the files again.')
    process.exitCode = 1
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
