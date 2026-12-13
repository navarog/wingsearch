// The place the sign under a card opens (src/app/art-wanted/draw-ask.component): what a hand-made
// picture of a bird is asked to be, in a few lines, before the one link that leads on to the form a
// picture is sent with. The specs in the browser hold what a visitor sees. This holds what is about
// the files:
//
// - What the place says of the picture, its file, the rights and what happens next is what the form
//   says (.github/ISSUE_TEMPLATE/bird-art.yml, and CONTRIBUTING.md for the account): the file's
//   numbers, the two licences' names and words, the three statements, the review. The form and the
//   place's words are read together, and a number, a licence or a statement that is changed on one
//   side alone is named. The reading is tried on changed copies of both.
// - The place's words are a list with a note for each translator (scripts/art-wanted/strings.json),
//   which is the app's own words, a row of every workbook and a key of every language file; the
//   sign's first words are retired and stand nowhere.
// - The place is one heading, its texts, one link that leaves the site and one button; the sign is
//   one link that stays on the site; each tells the count its own name.
// - The front README and the guide of scripts/ say of the sign what is so: its words, where it is,
//   that the list has none, and that it opens a note on the site before the form.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readYaml } from '../scripts/bird-art/issue-form.mjs'
import { readWorkbook, table } from '../scripts/i18n/workbook.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
const filesUnder = folder => fs.readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)))
/** A template without its comments. */
const markup = text => text.replace(/<!--[\s\S]*?-->/g, '')
/** TypeScript without its comments. The files read here have no `//` or `/*` inside a string. */
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '')

const WORDS = 'src/app/art-wanted/draw-ask-words.ts'
const LIST = 'scripts/art-wanted/strings.json'
const SCRIPT = 'scripts/art-wanted/add-strings.py'
const FORM = '.github/ISSUE_TEMPLATE/bird-art.yml'

/**
 * The app's words, as the app has them. The file imports nothing and is plain constants, so it is
 * read as the module it is, without the two things of TypeScript it has.
 */
const wordsOf = async text => {
  const plain = text.replace(/ as const/g, '').replace(/: readonly string\[\]/g, '')
  assert.doesNotMatch(plain, /\bimport\b/, `${WORDS} imports nothing`)
  return import(`data:text/javascript,${encodeURIComponent(plain)}`)
}
const words = await wordsOf(read(WORDS))

// ---- the place's words against the form ----

/**
 * What is wrong between the form and the place's words: a sentence of the place that says of the
 * picture, its file, the rights or the review something the form does not say in those terms.
 * Nothing, where the two agree. `contributing` is the guide that says a GitHub account is needed.
 */
function faults(formText, place, contributing) {
  const form = readYaml(formText)
  const field = id => form.body.find(part => part.id === id)?.attributes ?? {}
  const top = form.body.find(part => part.type === 'markdown')?.attributes.value ?? ''
  const found = []
  const need = (holds, what) => { if (!holds) found.push(what) }
  const [made, file] = place.PICTURE
  const lower = text => text.toLowerCase()

  // What a picture is for: shown with the bird, with a name that is public.
  need(/to be shown with that bird on Wingsearch/.test(form.description), 'the form no longer says that a picture is "to be shown with that bird on Wingsearch"')
  need(/can be shown on its page/.test(place.WHAT_FOR), 'the place no longer says that a picture "can be shown on its page"')
  need(!/\bwill be\b|\bis shown\b/.test(place.WHAT_FOR), 'the place promises that a picture is shown')
  const name = field('name').description ?? ''
  need(/^Shown with the picture exactly as you write it here/.test(name) && /It is public\./.test(name), 'the form no longer says that the name is shown with the picture and is public')
  need(/with the name you give, which is public\./.test(place.WHAT_FOR), 'the place no longer says that the name you give is shown and is public')

  // How it is made: the form's own words, in the form's own order.
  for (const said of ['drawn or painted, on paper or on a screen', 'no watermark of another site']) {
    need(lower(top).includes(said), `the form no longer says "${said}"`)
    need(lower(made).includes(said), `the place no longer says "${said}"`)
  }
  need(/made by hand/.test(top), 'the form no longer says "made by hand"')
  need(/hand-made/.test(place.WHAT_FOR), 'the place no longer says "hand-made"')

  // The file: every number is the form's, in the form's own phrase.
  const picture = field('picture').description ?? ''
  for (const phrase of [/One PNG or JPEG/, /at most \d+ MB/, /\d+ wide by \d+ tall/, /at least \d+ by \d+ pixels/]) {
    const [inForm] = phrase.exec(picture) ?? []
    need(inForm, `the form's description of the picture has no ${phrase}`)
    if (inForm) need(file.includes(inForm), `the form says "${inForm}" of the file, and the place does not: "${file}"`)
  }
  const numbers = text => text.match(/\d+(?:\.\d+)?/g) ?? []
  for (const number of numbers(file))
    need(numbers(picture).includes(number), `the place's line on the file has the number ${number}, which the form's description of the picture does not have`)
  need(/The background is transparent or one plain colour\./.test(picture), 'the form no longer says "The background is transparent or one plain colour."')
  need(/plain or transparent background/.test(file), 'the place no longer says "plain or transparent background"')
  need(/Keep the top fifth and the bottom quarter clear/.test(picture), 'the form no longer says "Keep the top fifth and the bottom quarter clear"')
  need(/top fifth and bottom quarter clear/.test(file), 'the place no longer says "top fifth and bottom quarter clear"')

  // The rights: the two licences by the form's own names and words, and whose the picture stays.
  const licence = field('licence')
  const options = licence.options ?? []
  need(options.length === place.LICENCES.length, `the form offers ${options.length} licences and the place names ${place.LICENCES.length}`)
  options.forEach((option, at) => {
    const [, called, says] = /^(.+?) \((.+)\)$/.exec(option) ?? []
    need(called, `the form's licence "${option}" is not a name and its words in brackets`)
    // The option speaks as its sender ("the picture", "me"); the place speaks to them ("it", "you").
    const asThePlaceSaysIt = `${called}: ${String(says).replace(/\bthe picture\b/g, 'it').replace(/\bme\b/g, 'you')}.`
    need(place.LICENCES[at] === asThePlaceSaysIt, `the form's licence "${option}" is "${asThePlaceSaysIt}" in the place's words, and the place says "${place.LICENCES[at]}"`)
  })
  const yours = (licence.description ?? '').match(/the picture stays yours/g) ?? []
  need(yours.length === options.length, `the form says "the picture stays yours" ${yours.length} times, for ${options.length} licences`)
  need(place.STAYS_YOURS === 'It stays yours under either licence.', `the place says of whose the picture stays: "${place.STAYS_YOURS}"`)

  // The three statements, word for word, in the form's order.
  const statements = (field('statements').options ?? []).map(option => option.label)
  need(statements.length === 3, `the form has ${statements.length} statements`)
  const asThePlaceSaysThem = `You state: ${statements.map(statement => `"${statement}"`).join(', ')}.`
  need(place.STATEMENTS === asThePlaceSaysThem, `the form's statements are ${asThePlaceSaysThem.slice(11)} and the place says: ${place.STATEMENTS}`)

  // What happens next: a review, an answer in the issue, shown only after it has passed, and the issue is public.
  for (const [inForm, inPlace] of [
    ['The maintainer reviews your picture', 'The maintainer reviews it'],
    ['You get an answer here, in this issue.', 'answers in the public issue'],
    ['The picture is shown on Wingsearch only after it has passed the review.', 'It is shown only after it has passed.'],
    ['This issue is public', 'the public issue'],
  ]) {
    need(top.includes(inForm), `the form no longer says "${inForm}"`)
    need(place.NEXT.includes(inPlace), `the place no longer says "${inPlace}"`)
  }
  // The place says no more of the review than the form does: nothing of how long it takes, and no promise.
  need(!/\b(days?|weeks?|soon|always|every picture|will be)\b/i.test(place.NEXT), 'the place says more of the review than the form does')

  // The account.
  need(/so it needs a GitHub account/.test(contributing), 'CONTRIBUTING.md no longer says that the form needs a GitHub account')
  need(place.ACCOUNT === 'You need a GitHub account.', `the place says of the account: "${place.ACCOUNT}"`)
  return found
}

const FORM_TEXT = read(FORM)
const GUIDE = read('CONTRIBUTING.md')

test('what the place says of a picture, its file, the rights and the review is what the form says', () => {
  assert.deepEqual(faults(FORM_TEXT, words, GUIDE), [])
})

test('a number, a licence or a statement that changes in the form alone is named, and so is one that changes in the place alone', () => {
  const changedForm = (from, to) => {
    assert.ok(FORM_TEXT.includes(from), `the form has "${from}"`)
    return faults(FORM_TEXT.replace(from, to), words, GUIDE)
  }
  const changedPlace = change => faults(FORM_TEXT, { ...words, ...change }, GUIDE)

  // The form alone.
  assert.match(changedForm('at most 10 MB', 'at most 12 MB').join('\n'), /the form says "at most 12 MB" of the file, and the place does not/)
  assert.match(changedForm('2 wide by 3 tall', '3 wide by 4 tall').join('\n'), /the form says "3 wide by 4 tall"/)
  assert.match(changedForm('at least 900 by 1350 pixels', 'at least 1000 by 1500 pixels').join('\n'), /the form says "at least 1000 by 1500 pixels"/)
  assert.match(changedForm('"CC BY 4.0 (anyone may use the picture, with credit to me)"', '"CC BY-SA 4.0 (anyone may use the picture, with credit to me)"').join('\n'),
    /the form's licence "CC BY-SA 4\.0 \(anyone may use the picture, with credit to me\)" is "CC BY-SA 4\.0: anyone may use it, with credit to you\." in the place's words/)
  assert.match(changedForm('(permission to show the picture on Wingsearch, with credit to me)', '(permission to show and print the picture, with credit to me)').join('\n'),
    /in the place's words, and the place says "Wingsearch only: permission to show it on Wingsearch, with credit to you\."/)
  assert.match(changedForm('label: "It is not AI-generated"', 'label: "No AI tool was used"').join('\n'), /the form's statements are "I made this myself", "No AI tool was used"/)
  assert.match(changedForm('label: "I\'m 13 or over"', 'label: "I\'m 16 or over"').join('\n'), /"I'm 16 or over"/)
  assert.match(changedForm('drawn or painted, on paper or on a screen', 'drawn or painted').join('\n'), /the form no longer says "drawn or painted, on paper or on a screen"/)
  assert.match(changedForm('The picture is shown on Wingsearch only after it has passed the review.', 'The picture is shown on Wingsearch.').join('\n'),
    /the form no longer says "The picture is shown on Wingsearch only after it has passed the review\."/)
  assert.match(changedForm('Keep the top fifth and the bottom quarter clear', 'Keep the top third clear').join('\n'), /the form no longer says "Keep the top fifth and the bottom quarter clear"/)

  // The place alone.
  const [made, file] = words.PICTURE
  assert.match(changedPlace({ PICTURE: [made, file.replace('10 MB', '20 MB')] }).join('\n'), /the form says "at most 10 MB" of the file, and the place does not/)
  assert.match(changedPlace({ PICTURE: [made, file.replace('900 by 1350', '900 by 1200')] }).join('\n'), /the number 1200, which the form's description of the picture does not have/)
  assert.match(changedPlace({ LICENCES: ['CC BY 4.0: anyone may use it.', words.LICENCES[1]] }).join('\n'), /and the place says "CC BY 4\.0: anyone may use it\."/)
  assert.match(changedPlace({ LICENCES: [words.LICENCES[0]] }).join('\n'), /the form offers 2 licences and the place names 1/)
  assert.match(changedPlace({ STATEMENTS: 'You state: "I made this myself", "I\'m 13 or over".' }).join('\n'), /the form's statements are/)
  assert.match(changedPlace({ NEXT: 'The maintainer reviews it and answers in the public issue within a few days. It is shown only after it has passed.' }).join('\n'),
    /the place says more of the review than the form does/)
  assert.match(changedPlace({ WHAT_FOR: words.WHAT_FOR.replace('can be shown', 'will be shown') }).join('\n'), /the place no longer says that a picture "can be shown on its page"/)
  assert.match(changedPlace({ PICTURE: ['Drawn, painted or made with any tool.', file] }).join('\n'), /the place no longer says "drawn or painted, on paper or on a screen"/)
})

// ---- the words: the app's, the list's, the workbooks' and the language files' ----

const list = JSON.parse(read(LIST))
const KEYS = Object.keys(list.strings)
const RETIRED = Object.keys(list.retired.strings)
const WORKBOOKS = fs.readdirSync(path.join(root, 'i18n')).filter(name => name.endsWith('.xlsx')).sort()
const LANGUAGES = fs.readdirSync(path.join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json')).sort()
const folded = text => String(text).replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ').replace(/\s+/g, ' ').trim()

test('the list of strings is the app\'s words, each with a note for its translator', () => {
  const app = [words.SIGN_WORDS, ...words.PLACE_TEXTS, words.CONTINUE, words.ACCOUNT]

  assert.deepEqual(KEYS, app, `${LIST} lists the sign's words, the place's texts in their order, the link and the line under it, as ${WORDS} has them`)
  assert.deepEqual(words.PLACE_TEXTS, [words.NO_PICTURE, words.WHAT_FOR, ...words.PICTURE, words.STAYS_YOURS, ...words.LICENCES, words.STATEMENTS, words.NEXT])
  assert.equal(new Set(KEYS).size, KEYS.length)
  for (const [text, note] of Object.entries(list.strings))
    assert.ok(typeof note === 'string' && note.trim().length > 20, `no note says where this string stands: "${text}"`)
  assert.ok(list.about.includes(SCRIPT) && fs.existsSync(path.join(root, SCRIPT)), `${LIST} names the script that adds its rows`)
  // The script reads the folder's list and every workbook the folder of workbooks holds, by no list of names.
  const script = read(SCRIPT)
  assert.match(script, /os\.path\.join\(HERE, 'strings\.json'\)/)
  assert.match(script, /for name in os\.listdir\(sync\.I18N\) if name\.endswith\('\.xlsx'\)/)
  assert.doesNotMatch(script, /\b(de|da|es|fr|ja|lt|nl|pl|pt|tr|uk)\.xlsx/, `${SCRIPT} names a workbook`)
})

test('every string is a row of the template and of every workbook, once, and a key of every language file', () => {
  assert.ok(WORKBOOKS.includes('template.xlsx') && WORKBOOKS.length === LANGUAGES.length + 1)
  for (const name of WORKBOOKS) {
    const rows = table(readWorkbook(fs.readFileSync(path.join(root, 'i18n', name))), 'Other').rows.map(row => folded(row['English name']))
    assert.deepEqual(KEYS.filter(text => rows.filter(row => row === folded(text)).length !== 1), [],
      `i18n/${name} has not exactly one row for these; run ${SCRIPT}`)
  }
  for (const language of LANGUAGES) {
    const { other } = JSON.parse(read(`src/assets/data/i18n/${language}`))
    assert.deepEqual(KEYS.filter(text => !Object.hasOwn(other, text)), [], `src/assets/data/i18n/${language} has no key for these; run ${SCRIPT}`)
  }
})

test('the list of strings brings no translation, and the script writes none but what a list brings', () => {
  // A translator's later text in a workbook is welcome, so no language file is held to an empty row
  // here: what is held is that neither the list nor the script puts a translation into one.
  assert.equal(list.translations, undefined, `${LIST} brings no translation`)
  assert.deepEqual(Object.keys(list).sort(), ['about', 'retired', 'strings'], `${LIST} holds its note, its strings and the retired ones, and nothing else`)
  // The script writes into a workbook's translation cells from one place, the list's own block.
  const script = read(SCRIPT)
  assert.deepEqual([...script.matchAll(/\.get\('translations'/g)].length, 1, `${SCRIPT} reads translations from the list's block alone`)
})

test('the sign\'s first words are retired: in no workbook, no language file, no translation memory and no file of the app', () => {
  assert.deepEqual(RETIRED, ['Draw this bird for Wingsearch?'])
  for (const text of RETIRED) {
    assert.ok(!KEYS.includes(text))
    for (const name of WORKBOOKS) {
      const rows = table(readWorkbook(fs.readFileSync(path.join(root, 'i18n', name))), 'Other').rows.map(row => folded(row['English name']))
      assert.ok(!rows.includes(folded(text)), `i18n/${name} still has the row "${text}"; run ${SCRIPT}`)
    }
    for (const language of LANGUAGES)
      assert.ok(!Object.hasOwn(JSON.parse(read(`src/assets/data/i18n/${language}`)).other, text), `src/assets/data/i18n/${language} still has "${text}"`)
    for (const file of [...filesUnder('i18n/tm'), ...filesUnder('src/app'), ...filesUnder('tools')].filter(file => /\.(jsonl|ts|html|mjs)$/.test(file)))
      assert.ok(!read(file).includes(text), `${file} still says "${text}"`)
  }
})

test('the front README and the scripts\' guide say of the sign what is so: its words, under the card of a bird\'s page, none in the list, and the note it opens', () => {
  const front = read('README.md')
  const bullets = front.split('\n').filter(line => line.startsWith('- **Would you draw a bird?**'))
  assert.equal(bullets.length, 1, 'README.md has one bullet on the sign that asks for hand-made art')
  const [bullet] = bullets
  // The sign's words as the app has them, between quotation marks, and none of the words it had before.
  assert.ok(bullet.includes(`"${words.SIGN_WORDS}"`), `README.md does not give the sign's words as ${WORDS} has them: "${words.SIGN_WORDS}"`)
  // Where the sign is: on the bird's page, under its card, and not in the list.
  assert.match(bullet, /the bird's page has a small sign under its card/, 'README.md does not say that the sign is under the card of the bird\'s page')
  assert.match(bullet, /The list has no sign\./, 'README.md does not say that the list has no sign')
  assert.doesNotMatch(bullet, /in the list and on the bird's page|its silhouette carries/, 'README.md still puts the sign into the list or onto the silhouette')
  // What the sign does: it opens a note on the site, and one link leads on from there to the form.
  assert.match(bullet, /The sign opens a short note on the site/, 'README.md does not say that the sign opens a note on the site')
  assert.match(bullet, /from there one link leads to the form/, 'README.md does not say that the form is one link further')
  assert.doesNotMatch(bullet, /\bIt leads to the form\b/, 'README.md still says that the sign leads to the form')
  assert.ok(bullet.includes('(CONTRIBUTING.md#sending-your-own-picture)') && bullet.includes('(src/app/art-wanted/art-wanted.json)'))

  const guide = read('scripts/README.md')
  assert.match(guide, /has a sign under the card that asks for hand-made art/, 'scripts/README.md does not say where the sign is')
  assert.doesNotMatch(guide, /carries a sign on its silhouette/, 'scripts/README.md still puts the sign onto the silhouette')

  // No guide for readers still gives the words the sign had. (CLAUDE.md names them once, where it says that they are retired.)
  for (const file of ['README.md', 'scripts/README.md', 'CONTRIBUTING.md', 'e2e/README.md', ...filesUnder('docs').filter(name => name.endsWith('.md'))])
    for (const text of RETIRED)
      assert.ok(!read(file).includes(text), `${file} still gives the sign's words as "${text}"`)
  const retiredInGuide = read('CLAUDE.md').split('\n').filter(line => RETIRED.some(text => line.includes(text)))
  assert.equal(retiredInGuide.length, 1, 'CLAUDE.md names the retired words once')
  assert.match(retiredInGuide[0], /are retired/)

  // The reading is tried on the bullet as it was, and on one with the old words in the new sentence.
  const before = '- **Would you draw a bird?** Where no free painted plate was found for a bird, its silhouette carries a small sign in the display '
    + '"Historical plates", in the list and on the bird\'s page: "Draw this bird for Wingsearch?". It leads to the form a hand-made picture is sent with.'
  assert.ok(!before.includes(`"${words.SIGN_WORDS}"`))
  assert.match(before, /in the list and on the bird's page|its silhouette carries/)
  assert.match(before, /\bIt leads to the form\b/)
  assert.ok(!bullet.replace(`"${words.SIGN_WORDS}"`, `"${RETIRED[0]}"`).includes(`"${words.SIGN_WORDS}"`))
})

test('the translators\' guide has a line for each string and says to promise nothing the English does not', () => {
  const guide = read('i18n/README.md')
  for (const text of KEYS)
    assert.ok(guide.split('\n').some(line => line.startsWith(`| ${text}|`)), `i18n/README.md has no line of its table for "${text}"`)
  for (const text of RETIRED)
    assert.ok(!guide.includes(text), `i18n/README.md still speaks of "${text}"`)
  assert.match(guide, /promise nothing that the English does not/)
})

// ---- the place and the sign as they are written ----

const place = markup(read('src/app/art-wanted/draw-ask.component.html'))
const sign = markup(read('src/app/art-wanted/art-wanted.component.html'))
const tags = (template, name) => template.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? []

test('the place is one heading, its texts, one link that leaves the site and one button', () => {
  assert.equal((place.match(/<h[1-6]\b/g) ?? []).length, 1, 'one heading')
  const links = tags(place, 'a')
  assert.equal(links.length, 1, 'the place has one link')
  assert.match(links[0], /\[href\]="formUrl"/)
  assert.match(links[0], /target="_blank"/)
  assert.match(links[0], /rel="noopener noreferrer"/)
  assert.match(links[0], /\[attr\.aria-label\]="formLabel"/)
  const buttons = tags(place, 'button')
  assert.equal(buttons.length, 1, 'one control leads back to the card')
  assert.match(buttons[0], /appWords="Close"/)
  assert.match(buttons[0], /\(click\)="leave\(\$event\)"/)
  assert.doesNotMatch(place, /routerLink|\[innerHTML\]|<img\b|<picture\b|<svg\b|<input\b|<form\b/, 'nothing else leads anywhere, and no picture is drawn')
  // The one icon is the site's mark of a link that leaves it, a file the site had.
  assert.deepEqual(tags(place, 'mat-icon'), ['<mat-icon svgIcon="externalLink" aria-hidden="true">'])
  // The address is the one function the site has for the form, with the card's English name; the link's name says where it leads.
  const component = code(read('src/app/art-wanted/draw-ask.component.ts'))
  assert.match(component, /return submitArtUrl\(englishName\(this\.card\.id\) \?\? this\.card\['Common name'\], this\.card\.id\)/)
  assert.match(component, /return `\$\{this\.translate\.transform\(CONTINUE\)\} \(\$\{this\.translate\.transform\('opens GitHub in a new tab'\)\}\)`/)
  // That the site has no painted picture of the bird is said under a condition, and of such a card alone.
  assert.match(place, /@if \(noPicture\) \{\s*<p class="none" \[appWords\]="noPictureWords"><\/p>\s*\}/)
  assert.match(component, /return noPaintedPicture\(this\.card\.id\) && !this\.data\.sent\(\)/)
  assert.match(code(read('src/app/art-wanted/art-wanted.ts')),
    /^export const noPaintedPicture = \(id: number\): boolean => artWanted\(id\) && !hasRobbieDrawing\(id\)$/m)
})

test('every text of the place is said through the lookup, by its own element', () => {
  // Nothing is written between the tags: each text is handed to `appWords`, which marks English inside another language.
  // But for the bird's name, and the one space that parts it from the words over it for a screen reader.
  const between = place.replace(/\{\{card\['Common name'\]\}\}/, ' ').replace(/&ngsp;/, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/@if \([^)]*\) \{|\}/g, ' ').trim()
  assert.equal(between, '', `the place's template writes a text itself: "${between.slice(0, 60)}"`)
  // A line of the two lists is handed over by its place in its list, so that the list is seen to be a list of texts.
  for (const member of ['sign', 'noPictureWords', 'whatFor', 'picture[0]', 'picture[1]', 'staysYours', 'licences[0]', 'licences[1]',
    'statements', 'next', 'goOn', 'account'])
    assert.ok(place.includes(`[appWords]="${member}"`), `the place says \`${member}\` through the lookup`)
  assert.equal(words.PICTURE.length, 2, 'the picture has two lines')
  assert.equal(words.LICENCES.length, 2, 'the form has two licences')
  assert.match(place, /<span class="bird" \[appEnglish\]="nameInEnglish">\{\{card\['Common name'\]\}\}<\/span>/, 'the bird\'s name says when it is the English one')
})

test('the place says what it says in few words', () => {
  const count = text => text.trim().split(/\s+/).length
  const above = words.PLACE_TEXTS.map(count).reduce((sum, n) => sum + n, 0)
  assert.ok(above <= 136, `the place's texts above its link are ${above} words; they are to stay about 130`)
  assert.ok(count(words.SIGN_WORDS) <= 3, 'the sign is a few words')
})

test('the sign is one link that stays on the site, to the card\'s own address with the place\'s name after it', () => {
  const links = tags(sign, 'a')
  assert.equal(links.length, 1, 'the sign is one link')
  assert.match(links[0], /\[routerLink\]="\['\/card', card\.id\]"/)
  assert.match(links[0], /\[fragment\]="place"/)
  assert.match(links[0], /\[attr\.aria-label\]="label"/)
  assert.doesNotMatch(sign, /\bhref\b|target=|<(button|mat-card|input)\b|\(click\)/, 'it leaves the site nowhere, and nothing but the link takes a press')
  const component = code(read('src/app/art-wanted/art-wanted.component.ts'))
  assert.match(component, /readonly place = PLACE_FRAGMENT/)
  assert.doesNotMatch(component, /submitArtUrl|github/i, 'the sign knows nothing of the form')
  assert.match(component, /return `\$\{this\.words\(SIGN_WORDS\)\} \$\{this\.card\['Common name'\]\}`/, 'its name is its words and the bird\'s name')
  assert.equal(words.PLACE_FRAGMENT, 'draw-this-bird')
  // The page opens the place for that address and for no other.
  const page = code(read('src/app/bird-card/bird-card-detail/bird-card-detail.component.ts'))
  assert.match(page, /const asked = url\.startsWith\('\/card\/'\) && this\.router\.parseUrl\(url\)\.fragment === PLACE_FRAGMENT/)
})

test('the sign and the link to the form each tell the count their own name', () => {
  assert.deepEqual(sign.match(/appCount="[^"]*"/g), ['appCount="art-wanted-sign"'])
  assert.match(tags(sign, 'a')[0], /appCount="art-wanted-sign"/)
  assert.deepEqual(place.match(/appCount="[^"]*"/g), ['appCount="art-wanted-form"'])
  assert.match(tags(place, 'a')[0], /appCount="art-wanted-form"/)
  assert.doesNotMatch(sign + place, /countOf/, 'neither says which card it was')
  const service = read('src/app/count.service.ts')
  for (const name of ['art-wanted-sign', 'art-wanted-form'])
    assert.match(service, new RegExp(`\\n {2}'${name}',\\n`), `${name} is a name of the count's list`)
  // Each is on a page that only some cards have, so neither is said where a card's own number is not sent.
  assert.match(read('src/app/count-families.ts'), /\n {2}'art-wanted-sign', 'art-wanted-form',\n\] as const\n/)
})
