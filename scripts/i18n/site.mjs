// What a language file of this site holds, and which line of the memory each of its texts is.
//
// A language file (src/assets/data/i18n/<code>.json) has five parts:
//     birds        id -> English name, Common name, Power text, Flavor text, Note, and the four flags
//                  Anatomist, Cartographer, Historian, Photographer ("X" where the bird counts for that
//                  bonus card in this language's edition; the English card's flags for a bird that
//                  the workbook says nothing of, see entry() in build.mjs)
//     bonuses      id -> English name, Name, Condition, Explanatory text, VP, Note
//     goals        id -> English name, Name, Condition, Explanatory Text     (the site shows no goal)
//     other        English text of the interface -> Translated
//     parameters   name -> Value
// and holds only the rows that have a text. What each is in the memory:
//
//     Common name         {"kind":"name","en":"<English name>","t":…}
//     Power text          {"kind":"power","en":"<the card's English power text>","t":…}   (flavor, note alike)
//     a flag              {"kind":"flag","en":"Anatomist","ctx":"<English name>","t":"X"}
//     a bonus card        bonus.name, bonus.condition, bonus.explanatory, bonus.vp, bonus.note
//     a goal              goal.name (en: the row's English name); goal.condition and goal.explanatory
//                         have no English in the site's data: en is "" and ctx is the row's English name
//     the interface       {"kind":"ui","en":"<English text>","t":…}
//     parameters          the memory's header: they are settings, not texts
//     a text the English card does not have (a note that only this edition prints)
//                         en is "" and ctx is the card's English name
//
// A card's id is never written into the memory: ids are positions in the card list and move when a
// card is added. A line knows its card by the card's English name.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readWorkbook, table } from './workbook.mjs'

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

/** The folders of a checkout that the language tools read and write, under `root`. */
export const places = (root = ROOT) => ({
  root,
  workbooks: path.join(root, 'i18n'),
  memories: path.join(root, 'i18n', 'tm'),
  data: path.join(root, 'src', 'assets', 'data'),
  languageFiles: path.join(root, 'src', 'assets', 'data', 'i18n'),
  rulingsFiles: path.join(root, 'src', 'assets', 'data', 'rulings'),
  // The part "The bird" of a card's page: the birds' files and their record, which
  // scripts/bird-side/take-in.py writes, and the folder of their texts in a language (pages.mjs).
  birdSides: path.join(root, 'src', 'assets', 'data', 'bird-side'),
  record: path.join(root, 'scripts', 'bird-side', 'record'),
  pagesFiles: path.join(root, 'src', 'assets', 'data', 'bird-texts'),
})

// [the field of a language file, the kind of its line, the field of the English card]
export const BIRD_FIELDS = [['Common name', 'name', 'Common name'], ['Power text', 'power', 'Power text'],
  ['Flavor text', 'flavor', 'Flavor text'], ['Note', 'note', 'Note']]
export const FLAGS = ['Anatomist', 'Cartographer', 'Historian', 'Photographer']
export const BONUS_FIELDS = [['Name', 'bonus.name', 'Bonus card'], ['Condition', 'bonus.condition', 'Condition'],
  ['Explanatory text', 'bonus.explanatory', 'Explanatory text'], ['VP', 'bonus.vp', 'VP'], ['Note', 'bonus.note', 'Note']]
export const GOAL_FIELDS = [['Name', 'goal.name'], ['Condition', 'goal.condition'], ['Explanatory Text', 'goal.explanatory']]

// The kinds of a card's own text. A text of one of these that is printed on several cards has one
// line for all of them, and a line with `ctx` where one card reads otherwise.
export const NAMES = ['name', 'bonus.name']

// The rows of the Other sheet that are printed on a card or on a box. Every other row is a text of
// the site's own pages, which the translators of the workbook wrote: no edition prints it.
export const PRINTED_OTHER = ['WHEN ACTIVATED', 'WHEN PLAYED', 'ONCE BETWEEN TURNS', 'ROUND END', 'GAME END', 'of cards',
  'Additional Asian Avians', 'Birds of Canada / Oiseaux du Canada',
  'Birds of Continental Europe / Ngā Manu o Aotearoa', 'Birds of New Zealand', 'Birds of U.S.A.',
  'British Birds']

/** A text that says something: not empty and not only spaces. */
export const said = value => typeof value === 'string' && value.trim() !== ''

const json = file => JSON.parse(fs.readFileSync(file, 'utf8'))

/** The cells of a workbook of `folder`, or undefined where the folder has none of that name. */
export const workbookOf = (folder, name) => {
  const file = path.join(folder, `${name}.xlsx`)
  return fs.existsSync(file) ? readWorkbook(fs.readFileSync(file)) : undefined
}

/** A sheet's ids in its own order, as the texts a language file is keyed by. */
const idsOf = (book, sheet, column) => table(book, sheet).rows.map(row => row[column]).filter(id => id !== null).map(String)

/**
 * The English side: the cards with their English texts, and the rows the template gives every
 * workbook. `at` are the folders of `places()`.
 */
export const readSite = (at = places()) => {
  const birds = new Map([...json(path.join(at.data, 'master.json')), ...json(path.join(at.data, 'hummingbirds.json'))]
    .map(card => [String(card.id), card]))
  const bonuses = new Map(json(path.join(at.data, 'bonus.json')).map(card => [String(card.id), card]))
  const template = workbookOf(at.workbooks, 'template')
  if (!template) throw new Error('i18n/template.xlsx is not there: it names the rows every workbook has')
  const goals = new Map(table(template, 'Goals').rows.filter(row => row.id !== null).map(row => [String(row.id), row['English name']]))
  const other = idsOf(template, 'Other', 'English name')
  const parameters = idsOf(template, 'Parameters', 'Name')
  // Which cards print one English text, by kind: a translation typed in for one of them is the
  // printed wording of that text.
  const cardsWith = new Map()
  const share = (cards, fields, name) => {
    for (const card of cards.values())
      for (const [, kind, theirs] of fields)
        if (said(card[theirs])) {
          const key = `${kind}\u0000${card[theirs]}`
          cardsWith.set(key, [...cardsWith.get(key) ?? [], card[name]])
        }
  }
  share(birds, BIRD_FIELDS, 'Common name')
  share(bonuses, BONUS_FIELDS, 'Bonus card')
  return { at, birds, bonuses, goals, other, parameters, cardsWith, template }
}

/**
 * The order a language file has its rows in: the order of the language's own workbook, where it has
 * one, else the template's. A card or a row the sheet lacks comes after the ones it has.
 */
export const orderOf = (site, book = site.template) => {
  const inOrder = (sheet, column, known) => {
    const ids = idsOf(book, sheet, column).filter(id => known.includes(id))
    return [...ids, ...known.filter(id => !ids.includes(id))]
  }
  return {
    birds: inOrder('Birds', 'id', [...site.birds.keys()]),
    bonuses: inOrder('Bonuses', 'id', [...site.bonuses.keys()]),
    goals: inOrder('Goals', 'id', [...site.goals.keys()]),
    other: inOrder('Other', 'English name', site.other),
  }
}

/** The codes of the languages that have a workbook, in order. */
export const workbookCodes = at => fs.readdirSync(at.workbooks).filter(file => file.endsWith('.xlsx'))
  .map(file => file.slice(0, -'.xlsx'.length)).filter(code => code !== 'template').sort()

/** The codes of the languages that have a memory, in order. */
export const memoryCodes = at => !fs.existsSync(at.memories) ? [] : fs.readdirSync(at.memories)
  .filter(file => file.endsWith('.jsonl') && file.split('.').length === 2).map(file => file.slice(0, -'.jsonl'.length)).sort()
