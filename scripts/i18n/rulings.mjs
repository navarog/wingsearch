// A language's translated rulings as the file the site loads when a ruling is first shown:
//
//     i18n/tm/<code>.rulings.jsonl   ->  src/assets/data/rulings/<code>.json
//
//     { "rulings":  { "<a ruling's English text>": { "t": "<the translation>", "m": true } },
//       "headings": { "<a general ruling's English heading>": { "t": "…", "m": true } } }
//
// A text is found by its English, as a ruling is on the site: one id can stand on several texts, and
// a ruling whose English was edited has no translation until its line follows, so the site shows it
// in English and never a translation of what it used to say. "m" says a machine translated the text,
// "c" names the people who did; a text with neither is from a publisher's own translation.
//
// The English rulings are in the card data and are not touched: this file holds translations only.
// The files are in a folder of their own because every `.json` beside the language files is read as
// a language file, by the site's tests and by its scripts.
//
// build.mjs writes the file, and says in the language file that there is one (the parameter below):
// the site asks for a rulings file only in a language that has it (src/app/ruling-texts.service.ts).
//
// What is not built: an `orphan`, a machine's line of a text that stays English, and a translation
// with markup or a symbol that its English text does not have. The last is a problem, and the
// builder's command fails on it.

/** The parameter of a built language file that says the language has a rulings file. */
export const HAS_RULINGS = 'Translated rulings'

/** The kinds a line of a rulings memory can have, and the part of the file each is built into. */
const PARTS = { ruling: 'rulings', 'ruling.general': 'rulings', 'ruling.heading': 'headings' }

const TAG = /<[^>]*>/g
const SYMBOL = /\[[^\]\s]+\]/g

/**
 * A rulings memory as the file. `stays` are the texts that stay English (staysEnglish in build.mjs).
 * `problems` names every line that was not built, with the reason: a build with a problem fails.
 */
export const buildRulings = (memory, stays = new Set()) => {
  const file = new Map([['rulings', new Map()], ['headings', new Map()]])
  const problems = []
  for (const line of memory.sorted()) {
    if (line.orphan) continue
    if (line.from === 'machine' && stays.has(`${line.kind}\u0000${line.en}`)) continue
    const say = `${line.kind}${line.id ? ` ${line.id}` : ''} ${JSON.stringify(line.en.length > 60 ? `${line.en.slice(0, 60)}…` : line.en)}`
    const part = file.get(PARTS[line.kind])
    if (!part) {
      problems.push(`${say}: not a kind of line a rulings memory has`)
      continue
    }
    // A ruling is drawn as the markup it holds, and a link in it is followed. A translation may have
    // the tags of its English text and no other, or a line of the memory could put markup of its own
    // on the page. The same holds for a symbol (`[forest]`): the page draws whatever name stands in
    // the brackets, and a name that is no symbol is a broken picture.
    const foreign = pattern => {
      const allowed = new Set(line.en.match(pattern) ?? [])
      return (line.t.match(pattern) ?? []).filter(found => !allowed.has(found))
    }
    if (typeof line.t !== 'string' || !line.t.trim()) {
      problems.push(`${say}: the line has no translation`)
      continue
    }
    if (foreign(TAG).length) {
      problems.push(`${say}: the translation has markup its English text does not have: ${foreign(TAG).join(' ')}`)
      continue
    }
    if (foreign(SYMBOL).length) {
      problems.push(`${say}: the translation has a symbol its English text does not have: ${foreign(SYMBOL).join(' ')}`)
      continue
    }
    const built = { t: line.t, ...(line.from === 'machine' ? { m: true } : line.from === 'community' ? { c: line.by ?? '' } : {}) }
    const there = part.get(line.en)
    if (there && JSON.stringify(there) !== JSON.stringify(built)) {
      problems.push(`${say}: this English text has two translations, as a card's ruling and as a general one`)
      continue
    }
    part.set(line.en, built)
  }
  return { file, problems, count: file.get('rulings').size + file.get('headings').size }
}
