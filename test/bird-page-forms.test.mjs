// The two issue forms a bird's page links to, and the files beside the app that they have to agree
// with, which a spec in the browser cannot read:
//
// - .github/ISSUE_TEMPLATE/bird-page.yml proposes the part "The bird" for a bird that has none, and
//   .github/ISSUE_TEMPLATE/bird-page-correction.yml corrects or adds to a part that is there. Each
//   is read from its file with the repository's own reader of issue forms and held to what GitHub
//   documents of a form.
// - The site's links (src/app/bird-page-forms). A link fills in two fields of a form, by their ids,
//   and names the form's file and the title of its issue.
// - The format of a bird's page (scripts/bird-side/build/page/sections.py): its ten parts, in its
//   order and under its names, are the proposing form's ten boxes and the first ten lines of the
//   correcting form's list of parts. A change of the format fails here until the forms follow.
// - The label. Both forms carry "bird page". No form but the "Bird art" form carries "bird art":
//   issues with that label are read as pictures.
// - CONTRIBUTING.md, which links each form and which each form links, and which gives no share and
//   no count of the birds that have the part: the next batch of pages would make it untrue.
// - Every guide of the repository, which says that the part stands on some birds' pages only while
//   a bird of the card data has none.
// - The guides (CLAUDE.md, e2e/README.md, CONTRIBUTING.md, scripts/README.md): where one speaks of
//   the forms, every file it names is a file of the repository, and CLAUDE.md says which kind of
//   source the forms take that the rules of a bird's page do not know.
// - The language files: every string of the two links is a row of the `Other` sheet in every language.
// - The pages written at build time (tools/card-pages), which say what the app says of a bird
//   without the part, with the app's address.
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CORRECT_TEMPLATE, CORRECT_TITLE, PAGE_FORMS, PROPOSE_TEMPLATE, PROPOSE_TITLE, correctPageUrl, proposePageUrl,
} from '../src/app/bird-page-forms/bird-page-forms.ts'
import { SUBMIT_FORM, SUBMIT_TEMPLATE } from '../src/app/fan-art/fan-art-words.ts'
import { readYaml, schemaProblems } from '../scripts/bird-art/issue-form.mjs'
import { birdPageFormStrings } from '../scripts/bird-page-forms/list-strings.mjs'
import { wordsOf } from '../scripts/fan-art/list-strings.mjs'
import * as pages from '../tools/card-pages/card-pages.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = path => readFileSync(join(root, path), 'utf8')
const FORMS = join('.github', 'ISSUE_TEMPLATE')
const form = file => readYaml(read(join(FORMS, file)))
const proposing = form(PROPOSE_TEMPLATE)
const correcting = form(CORRECT_TEMPLATE)
const BOTH = [[PROPOSE_TEMPLATE, proposing], [CORRECT_TEMPLATE, correcting]]

const cards = pages.loadCards(join(root, 'src', 'assets', 'data'))
const birds = cards.filter(card => card.CardType !== 'Bonus')
const withPart = pages.loadBirdSides(join(root, 'src', 'assets', 'data'))
const languages = readdirSync(join(root, 'src/assets/data/i18n')).filter(name => name.endsWith('.json'))

/** The fields of a form that take an answer, in the form's order. */
const fields = read => read.body.filter(element => element.type !== 'markdown')
const field = (read, id) => fields(read).find(element => element.id === id)
/** What a form says above its fields. */
const above = read => read.body.filter(element => element.type === 'markdown').map(element => element.attributes.value).join('\n')

// ---- the format ----

// The parts of a bird's page, read from where the build of the pages holds them: `ORDER`, the ten
// parts in the one order every page keeps, and `PARTS`, each part's usual title. Read by the
// lines' own words; a file that is written another way gives nothing, and the test says so.
function format() {
  const source = read('scripts/bird-side/build/page/sections.py')
  const order = source.match(/^ORDER = \[([^\]]*)\]$/m)?.[1].match(/'([a-z]+)'/g)?.map(quoted => quoted.slice(1, -1)) ?? []
  const block = source.match(/^PARTS = \{\n([\s\S]*?)^\}$/m)?.[1] ?? ''
  const titles = Object.fromEntries([...block.matchAll(/^\s+'([a-z]+)': \('([^']*)', [^)]*\),$/gm)].map(([, id, title]) => [id, title]))
  return { order, titles }
}

test('the format of a bird\'s page is read: ten parts in their order, each with its title, and the sources after them', () => {
  const { order, titles } = format()
  assert.equal(order.length, 10, 'scripts/bird-side/build/page/sections.py: ORDER is not read as ten parts; this test reads the file another way than it is written')
  assert.deepEqual(Object.keys(titles), [...order, 'sources'], 'PARTS: a title for each part of ORDER, and the sources')
  // The lead is headed by the bird's own line on a page, so the format has no title for it.
  assert.deepEqual(order.filter(id => !titles[id]), ['lead'])
  assert.equal(titles.sources, 'Sources')
})

test('the proposing form has a box for each of the ten parts, in the format\'s order and under the format\'s names', () => {
  const { order, titles } = format()
  const boxes = fields(proposing)
  // After the bird and the number of its page, which a link fills in.
  assert.deepEqual(boxes.slice(0, 2).map(box => box.id), ['bird', 'card'])
  const parts = boxes.slice(2, 2 + order.length)
  assert.deepEqual(parts.map(box => box.id), order, 'the ten boxes have the format\'s ids, in the format\'s order')
  for (const box of parts) {
    assert.equal(box.type, 'textarea', box.id)
    // A part the sender knows nothing of stays empty: none of the ten is required. GitHub cannot
    // ask for "at least one of these", so the form's own text asks for it.
    assert.notEqual(box.validations?.required, true, `${box.id}: a part is not required`)
    if (titles[box.id]) assert.equal(box.attributes.label, titles[box.id], `${box.id}: the format's name`)
  }
  // The lead has no name in the format: the form's own, and its description says which part it is.
  const lead = field(proposing, 'lead')
  assert.ok(lead.attributes.label.trim())
  assert.match(lead.attributes.description, /\blead\b/)
  assert.match(above(proposing), /Fill in at least one of the ten/)
  // No other box of the form is a part's: the parts are those ten.
  assert.deepEqual(boxes.slice(2 + order.length).map(box => box.id), ['sources', 'licence', 'plate', 'statements'])
})

test('the correcting form lists the ten parts in the format\'s order, and after them the sources, the map and the picture', () => {
  const { order, titles } = format()
  const part = field(correcting, 'part')
  assert.equal(part.type, 'dropdown')
  assert.equal(part.validations?.required, true)
  const { options } = part.attributes
  assert.equal(options.length, order.length + 3)
  order.forEach((id, place) => {
    if (titles[id]) assert.equal(options[place], titles[id], `${id}: the format's name`)
  })
  // The lead, which has no name in the format, is the first of the list.
  assert.equal(order[0], 'lead')
  assert.match(options[0], /first lines/)
  assert.deepEqual(options.slice(order.length), ['The sources', 'The map', 'The picture'])
  // What the page says now, what it should say, and where that is from.
  assert.deepEqual(fields(correcting).map(box => box.id), ['bird', 'card', 'part', 'now', 'should', 'source', 'licence', 'plate', 'statements'])
  assert.notEqual(field(correcting, 'now').validations?.required, true, 'something that is added has nothing the page says now')
  assert.equal(field(correcting, 'should').validations?.required, true)
  assert.equal(field(correcting, 'source').validations?.required, true)
})

// ---- what GitHub takes ----

test('each form is one GitHub takes, by what GitHub documents of issue forms', () => {
  for (const [file, read] of BOTH) assert.deepEqual(schemaProblems(read), [], file)
  assert.notEqual(proposing.name, correcting.name)
  assert.notEqual(proposing.title, correcting.title)
})

// A label that reads as a request for a secret or for payment data: GitHub refuses a form for a
// "forbidden word" in the label of a one-line field or a text box and documents only `password`.
// The list is the repository's own caution, the one test/bird-art-form.test.mjs holds its form to.
const READS_AS_A_REQUEST = /\b(?:pass(?:word|phrase|code)?s?|pwd|secrets?|tokens?|credentials?|keys?|pins?|log-?ins?|cards?|credit|debit|cvv|cvc|bank|iban|ssn|social security)\b/i

test('no label of a one-line field or a text box reads as a request for a secret or for payment data', () => {
  for (const [file, read] of BOTH) {
    for (const box of fields(read).filter(one => ['input', 'textarea'].includes(one.type)))
      assert.doesNotMatch(box.attributes.label, READS_AS_A_REQUEST, `${file}: ${box.id}`)
  }
})

// ---- the label ----

test('both forms carry the label "bird page", and no form but the "Bird art" form carries "bird art"', () => {
  for (const [file, read] of BOTH) assert.deepEqual(read.labels, ['bird page'], file)
  // Issues labelled "bird art" are read as pictures. Every other form of the folder is looked at
  // as it is written, without its comments: a label is an item of a list or stands after `labels:`.
  const others = readdirSync(join(root, FORMS)).filter(file => /\.ya?ml$/.test(file) && file !== SUBMIT_TEMPLATE)
  assert.ok(others.includes(PROPOSE_TEMPLATE) && others.includes(CORRECT_TEMPLATE))
  for (const file of others) {
    const lines = read(join(FORMS, file)).split('\n').filter(line => !/^\s*#/.test(line))
    const start = lines.findIndex(line => /^labels:/.test(line))
    if (start < 0) continue
    const end = lines.findIndex((line, place) => place > start && /^[A-Za-z_]/.test(line))
    const labels = lines.slice(start, end < 0 ? lines.length : end).join('\n')
    assert.doesNotMatch(labels, /bird[\s_-]*art/i, `${file} carries the label of the "Bird art" form`)
  }
  assert.deepEqual(form(SUBMIT_TEMPLATE).labels, ['bird art'], 'the "Bird art" form\'s own label')
})

// ---- what each form asks ----

// The site's own rule about the Cornell Lab's sites, as the rules of a bird's page have it.
test('each form says what can be used, in the words of the rules of a bird\'s page', () => {
  const rules = read('scripts/bird-side/RULES-SECTIONS.md').replace(/\*\*/g, '')
  assert.match(rules, /Nothing of the Cornell Lab's sites is on a page but links/, 'the rule is no longer in RULES-SECTIONS.md in these words')
  for (const [file, read] of BOTH) {
    const text = above(read)
    assert.match(text, /Nothing of the Cornell Lab's sites \(eBird, All About Birds\) is on a page but links\./, file)
    assert.match(text, /free and open sources only/, file)
    assert.match(text, /in your own words/i, file)
    assert.match(text, /Never copy a sentence/, file)
    assert.match(text, /A page under another licence, or one that forbids copying, can be named as a link, and nothing of it is copied\./, file)
  }
})

test('each form says what happens next, and no more than that', () => {
  for (const [file, read] of BOTH) {
    const text = above(read)
    assert.match(text, /What happens next:/, file)
    assert.match(text, /with the help of an AI assistant/, file)
    assert.match(text, /checked against the source you name/, file)
    assert.match(text, /You get an answer here, in this issue\./, file)
    assert.match(text, /may be shortened, reworded or not used/, file)
    assert.match(text, /This issue is public, and so is everything you put into it\./, file)
    // Nothing is promised of when, and nothing of being shown.
    assert.doesNotMatch(text, /\b(?:days?|weeks?|soon|will be (?:shown|published|added))\b/i, file)
  }
  assert.match(above(proposing), /Nothing is shown on Wingsearch before that\./)
  assert.match(above(correcting), /Nothing on Wingsearch changes before that\./)
})

test('each form asks for the source of every fact and its kind, and for the licence of a source of another kind', () => {
  for (const [file, read, id] of [[PROPOSE_TEMPLATE, proposing, 'sources'], [CORRECT_TEMPLATE, correcting, 'source']]) {
    const sources = field(read, id)
    assert.equal(sources.type, 'textarea', file)
    assert.equal(sources.validations?.required, true, `${file}: the sources are required`)
    const asked = sources.attributes.description
    for (const kind of [/A Wikipedia article: its address\./, /A Wikidata item: its address\./,
      /A book in the public domain: its title, its year, the page, and where its scan is\./, /Another page: its address and the licence that page states\./])
      assert.match(asked, kind, file)
    // The licence of a source that is none of the first three: a choice, and "I do not know" is one.
    const licence = field(read, 'licence')
    assert.equal(licence.type, 'dropdown', file)
    assert.deepEqual(licence.attributes.options, ['Public domain', 'CC0', 'CC BY', 'CC BY-SA', 'I do not know'], file)
    assert.notEqual(licence.validations?.required, true, `${file}: only where a source is another page`)
    assert.match(licence.attributes.description, /something else than a Wikipedia article, a Wikidata item or a book in the public domain/, file)
  }
})

test('each form asks, for an old plate or painting, where it is from and why it is free, and sends a picture of the sender\'s own to the "Bird art" form', () => {
  for (const [file, read] of BOTH) {
    const plate = field(read, 'plate')
    assert.equal(plate.type, 'textarea', file)
    assert.notEqual(plate.validations?.required, true, file)
    const asked = plate.attributes.description
    for (const what of [/the picture's address/, /who painted it/, /the work it is from and its year/, /where the scan is from/,
      /the licence as that page states it/, /why the picture is free/, /in the public domain or under a free licence, as they are/])
      assert.match(asked, what, file)
    assert.ok(asked.includes(`${SUBMIT_FORM}?template=${SUBMIT_TEMPLATE}`), `${file}: the address of the "Bird art" form`)
  }
})

test('each form has three statements to tick, and each is needed', () => {
  for (const [file, read] of BOTH) {
    const statements = field(read, 'statements')
    assert.equal(statements.type, 'checkboxes', file)
    assert.deepEqual(statements.attributes.options, [
      { label: 'The facts are in my own words, and no sentence is copied', required: true },
      { label: 'Each fact names where it is from', required: true },
      { label: 'I know that this issue is public', required: true },
    ], file)
  }
})

// ---- the links ----

// The parameters of a link that fill a field of a form in, and the field each is to fill.
const FILLED = ['bird', 'card']
// The parameters GitHub reads from the address of a new issue for itself: a field with one of these
// ids would be filled in with them.
const GITHUBS_OWN = ['title', 'body', 'labels', 'milestone', 'assignees', 'projects', 'template']

const LINKS = [
  ['proposes', proposePageUrl, pages.proposePageUrl, PROPOSE_TEMPLATE, PROPOSE_TITLE, proposing],
  ['corrects', correctPageUrl, null, CORRECT_TEMPLATE, CORRECT_TITLE, correcting],
]

test('each link opens the site\'s own issue form, and names in it the bird and the card and nothing else', () => {
  assert.equal(PAGE_FORMS, 'https://github.com/navarog/wingsearch/issues/new')
  assert.equal(PAGE_FORMS, SUBMIT_FORM, 'where the "Fan art" part opens its own form')
  for (const [what, url, , template, title] of LINKS) {
    for (const card of birds) {
      const written = url(card['Common name'], card.id)
      const address = new URL(written)
      assert.equal(address.origin + address.pathname, PAGE_FORMS)
      // Nothing of the visitor: no language, no setting, no address of the page.
      assert.deepEqual([...address.searchParams.keys()], ['template', 'title', ...FILLED], `${what}: ${card['Common name']}`)
      assert.equal(address.searchParams.get('template'), template)
      assert.equal(address.searchParams.get('title'), title + card['Common name'])
      assert.equal(address.searchParams.get('bird'), card['Common name'])
      assert.equal(address.searchParams.get('card'), String(card.id))
      assert.equal(address.hash, '')
      // Every character that is not a letter, a digit or one of `-._~` is escaped, an apostrophe too.
      // Read in the address as the site writes it: `URL` escapes an apostrophe itself.
      assert.match(written.slice(PAGE_FORMS.length), /^\?[A-Za-z0-9%=&._~-]+$/, `${what}: ${card['Common name']}`)
    }
  }
})

test('the links are written out for a name with an apostrophe, for one with a letter outside the plain Latin ones and for a hummingbird', () => {
  const id = name => birds.find(card => card['Common name'] === name).id
  const hummingbird = cards.find(card => card.CardType === 'Hummingbird' && card['Common name'] === 'Amethyst Woodstar')
  assert.ok(hummingbird, 'the Amethyst Woodstar is a hummingbird card')
  const from = 'https://github.com/navarog/wingsearch/issues/new?template='
  assert.equal(proposePageUrl('Abbott\'s Booby', id('Abbott\'s Booby')),
    `${from}bird-page.yml&title=Bird%20page%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263`)
  assert.equal(proposePageUrl('Kererū', id('Kererū')), `${from}bird-page.yml&title=Bird%20page%3A%20Kerer%C5%AB&bird=Kerer%C5%AB&card=300`)
  assert.equal(proposePageUrl('Amethyst Woodstar', hummingbird.id),
    `${from}bird-page.yml&title=Bird%20page%3A%20Amethyst%20Woodstar&bird=Amethyst%20Woodstar&card=2000`)
  assert.equal(correctPageUrl('Abbott\'s Booby', id('Abbott\'s Booby')),
    `${from}bird-page-correction.yml&title=Bird%20page%20correction%3A%20Abbott%27s%20Booby&bird=Abbott%27s%20Booby&card=263`)
  assert.equal(correctPageUrl('Kererū', id('Kererū')),
    `${from}bird-page-correction.yml&title=Bird%20page%20correction%3A%20Kerer%C5%AB&bird=Kerer%C5%AB&card=300`)
  assert.equal(correctPageUrl('Amethyst Woodstar', hummingbird.id),
    `${from}bird-page-correction.yml&title=Bird%20page%20correction%3A%20Amethyst%20Woodstar&bird=Amethyst%20Woodstar&card=2000`)
})

test('each link opens a form the repository has, and fills in fields the form has', () => {
  for (const [what, , , template, title, read] of LINKS) {
    assert.ok(existsSync(join(root, FORMS, template)), `the link that ${what} opens "${template}", and the repository has no such form`)
    // The title the link gives the issue begins as the form's own title does.
    assert.equal(read.title, title, `${template}: the form's own title`)
    for (const name of FILLED) {
      const filled = field(read, name)
      assert.ok(filled, `${template}: the link fills in "${name}", and the form has no field with that id`)
      // GitHub fills in what can hold a text: a list of choices takes a text only if it is one of them.
      assert.equal(filled.type, 'input', `${template}: the field "${name}" is a ${filled.type}`)
    }
    assert.equal(field(read, 'bird').validations?.required, true, template)
    // The number may be left empty by somebody who opens the form without the site's link.
    assert.notEqual(field(read, 'card').validations?.required, true, template)
    for (const taken of GITHUBS_OWN) assert.ok(!field(read, taken), `${template} has a field with the id "${taken}", which GitHub reads for itself`)
  }
})

// ---- the two places of the page ----

const TEMPLATES = ['propose-page', 'correct-page'].map(name => read(`src/app/bird-page-forms/${name}.component.html`))
const page = read('src/app/bird-card/bird-card-detail/bird-card-detail.component.html')

test('each link leaves the site in a tab of its own, tells the other site nothing of the page, and is not counted', () => {
  const links = TEMPLATES.flatMap(template => [...template.matchAll(/<a\b[^>]*>/g)].map(([tag]) => tag))
  assert.equal(links.length, 2, 'the link that proposes a page and the link that corrects one')
  for (const link of links) {
    assert.match(link, /target="_blank"/, link)
    const rel = link.match(/rel="([^"]*)"/)?.[1].split(' ') ?? []
    assert.ok(rel.includes('noopener') && rel.includes('noreferrer'), link)
    assert.match(link, /\[href\]="(proposeUrl|correctUrl)"/, link)
    // A screen reader is told that the link opens another site in a new tab.
    assert.match(link, /\[attr\.aria-label\]="words\('[^']+'\) \+ ' \(' \+ words\('opens GitHub in a new tab'\) \+ '\)'"/, link)
  }
  // What a link is given is the address as the function makes it, for the card's English name and
  // its id, with nothing put after it: not the visitor's language, and no other word of theirs.
  for (const [name, url] of [['propose-page', 'proposePageUrl'], ['correct-page', 'correctPageUrl']]) {
    const component = read(`src/app/bird-page-forms/${name}.component.ts`)
    const given = component.match(/get (?:propose|correct)Url\(\): string \{\s*return ([^\n]+)\n\s*\}/)?.[1]
    assert.equal(given, `${url}(englishName(this.card.id) ?? this.card['Common name'], this.card.id)`, `${name}: what the link is given`)
  }
  // No event and no parameter is counted: nothing here is handed to the analytics or to the count
  // without cookies, nothing is kept in the browser, and nothing of the page's address is read.
  for (const file of readdirSync(join(root, 'src/app/bird-page-forms')).filter(name => !name.endsWith('.spec.ts'))) {
    assert.doesNotMatch(read(`src/app/bird-page-forms/${file}`),
      /appAnalyticsEvent|Analytics|sendEvent|gtag|CountService|document\.cookie|localStorage|sessionStorage|location\.|navigator\.|HttpClient|fetch\(/, file)
  }
  for (const template of TEMPLATES) {
    assert.doesNotMatch(template, /innerHTML|iconize|bypassSecurity/, 'nothing here is markup')
    assert.doesNotMatch(template, /\|\s*translate\b/, 'the pipe is pure and does not run again when the language file arrives; use words()')
  }
})

test('the page has the block for a bird without the part, before the fan art, and hands the line to the frame of the part', () => {
  const bare = page.replace(/<!--[\s\S]*?-->/g, '')
  // Before the fan art: that part grows when the players' file comes late with a picture of the bird,
  // and the plate after it gets its credit late, so what stood after either would move under a reader.
  assert.match(bare, /@if \(proposable\) \{\s*<app-propose-page [^>]*\[card\]="data\.card"><\/app-propose-page>\s*\}\s*<app-fan-art [^>]*><\/app-fan-art>\s*@if \(plate\) \{/,
    'after what the card says and before the fan art')
  // Whether a bird has the part is known from the list in the bundle: nothing is asked for.
  assert.match(read('src/app/bird-card/bird-card-detail/bird-card-detail.component.ts'),
    /get proposable\(\): boolean \{\s*return !this\.birdSides\.has\(this\.data\.card\['Scientific name'\]\)\s*\}/)
  // The line is not written into the part's markup: the frame is handed it, and puts it after the part.
  assert.match(bare, /<app-bird-side [^>]*\[after\]="correct"><\/app-bird-side>/)
  assert.match(bare, /<ng-template #correct>\s*<app-correct-page \[card\]="data\.card"><\/app-correct-page>\s*<\/ng-template>/)
  assert.equal(bare.split('<app-correct-page').length - 1, 1)
  assert.equal(bare.split('<app-propose-page').length - 1, 1)
  // The line stands inside the part's element, and no id inside it may stand twice in a page: the
  // lands of a map are found by theirs. The arrow of a link that leaves the site is a picture with
  // an id, and the page draws it elsewhere, so the line has none, and no id of its own.
  const line = read('src/app/bird-page-forms/correct-page.component.html').replace(/<!--[\s\S]*?-->/g, '')
  assert.doesNotMatch(line, /<mat-icon|svgIcon|<svg|\bid=|\[id\]|\[attr\.id\]/, 'the line brings no id into the part')
})

// ---- the words ----

// TranslatePipe reads a key with its no-break spaces as plain ones.
const plain = key => key.replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ')

test('every string of the two places is a row of every language file', () => {
  const strings = birdPageFormStrings()
  assert.deepEqual(strings, [
    'The bird', 'There is no page about this bird yet. Anyone can propose one.', 'Propose a page for this bird', 'opens GitHub in a new tab',
    'You need a GitHub account. Write the facts in your own words and say where each is from.',
    'Something wrong or missing here?', 'Correct or add to this page',
  ])
  // A file for every language of the list but English, however many the list has.
  assert.equal(languages.length, JSON.parse(read('i18n/languages.json')).length - 1)
  for (const language of languages) {
    const other = new Set(Object.keys(JSON.parse(read(`src/assets/data/i18n/${language}`)).other).map(plain))
    assert.deepEqual(strings.filter(string => !other.has(string)), [], `${language} has no row for these; run scripts/bird-page-forms/add-strings.py`)
  }
  // The block's heading is the word the part itself is headed by, a row the sheets had.
  assert.ok(read('scripts/bird-side/build/page/sections/labels-approved.txt').split('\n').includes('The bird'))
})

// ---- the pages written at build time ----

// Pages come in batches, and with the last of them no bird is without the part. The words for such a bird are then held
// on no card: every other card is still held to saying nothing, and the test then skips itself and says so.
test('the page written at build time has the app\'s link and words for every bird without the part, and nothing for any other card', t => {
  assert.deepEqual([pages.PAGE_FORMS, pages.PROPOSE_TEMPLATE, pages.PROPOSE_TITLE], [PAGE_FORMS, PROPOSE_TEMPLATE, PROPOSE_TITLE])
  // The words are strings the app's block hands to the translation, letter for letter.
  const app = wordsOf(TEMPLATES[0])
  for (const [name, text] of Object.entries(pages.PROPOSE_WORDS)) assert.ok(app.includes(text), `${name}: the app does not say "${text}"`)
  assert.ok(withPart.size > 0 && withPart.size <= birds.length, 'some birds have the part')
  const without = birds.filter(card => !withPart.has(card['Scientific name'])).length
  for (const card of cards) {
    const { propose } = pages.describeCard(card, undefined, withPart)
    const summary = pages.renderSummary(pages.describeCard(card, undefined, withPart))
    if (card.CardType === 'Bonus' || withPart.has(card['Scientific name'])) {
      assert.equal(propose, null, card['Common name'] ?? card['Bonus card'])
      assert.doesNotMatch(summary, /bird-page|Propose a page|no page about this bird/)
      continue
    }
    assert.equal(pages.proposePageUrl(card['Common name'], card.id), proposePageUrl(card['Common name'], card.id), card['Common name'])
    assert.equal(propose.propose, proposePageUrl(card['Common name'], card.id))
    // The sentence, the link in a tab of its own and the line under it, before the fan art.
    const [said, note] = pages.renderPropose(propose)
    assert.equal(said, `<p>There is no page about this bird yet. Anyone can propose one. <a href="${propose.propose.replace(/&/g, '&amp;')}" `
      + 'target="_blank" rel="noopener noreferrer">Propose a page for this bird</a> (opens GitHub in a new tab)</p>')
    assert.equal(note, '<p class="card-summary-note">You need a GitHub account. Write the facts in your own words and say where each is from.</p>')
    assert.ok(summary.includes(`${said}\n${note}\n<h2>Fan art</h2>`), card['Common name'])
    // No link to the form that corrects a part: the page written here holds nothing of the part.
    assert.ok(!summary.includes(CORRECT_TEMPLATE))
  }
  // Without the list of the birds that have the part nothing is said, of any card.
  assert.equal(pages.describeCard(birds[0]).propose, null)
  if (!without) t.skip('not tried: no bird of the card data is without the part "The bird"')
})

// ---- the guide ----

test('CONTRIBUTING.md links each form, and each form links its section there', () => {
  const guide = read('CONTRIBUTING.md')
  for (const [file] of BOTH) assert.ok(guide.includes(`${PAGE_FORMS}?template=${file}`), `CONTRIBUTING.md does not link ${file}`)
  // GitHub makes a heading's anchor of its words: small letters, a hyphen for each space, and no other sign.
  const anchors = [...guide.matchAll(/^#{1,6} (.+)$/gm)].map(([, heading]) => heading.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-'))
  for (const [file, read] of BOTH) {
    const linked = above(read).match(/https:\/\/github\.com\/navarog\/wingsearch\/blob\/master\/CONTRIBUTING\.md#([a-z0-9-]+)/)?.[1]
    assert.ok(linked, `${file} does not link CONTRIBUTING.md`)
    assert.ok(anchors.includes(linked), `${file} links #${linked}, and CONTRIBUTING.md has no such heading: ${anchors.join(', ')}`)
  }
})

// The guide gives no share and no count of the birds that have the part. Pages come in batches:
// "Most birds have no such part yet" was true when it was written, with 193 of the 747 birds and
// hummingbirds having the part, and untrue one batch later, with 392, and no text had changed. What the section does say of the birds, that some have the
// part, that some have none or that every bird has it, is held to the data.
test('CONTRIBUTING.md gives no share and no count of the birds that have a page, and says what it says of them only while that is so', () => {
  const guide = read('CONTRIBUTING.md')
  const start = guide.indexOf('\n## Bird pages\n')
  assert.ok(start >= 0, 'CONTRIBUTING.md has no section "Bird pages"')
  const end = guide.indexOf('\n### ', start + 1)
  const lead = guide.slice(start, end < 0 ? guide.length : end)
  assert.match(lead, /"The bird"/, 'the section no longer begins with what the part is')
  assert.doesNotMatch(lead, /\b(?:most|few|fewer|half|majority|minority|a third|a quarter|per ?cent)\b|%|\b\d[\d,.]*\s+(?:of\s+the\s+)?(?:birds?|cards?|hummingbirds?)\b/i,
    'the section gives a share or a count of the birds that have the part, which the next batch of pages makes untrue')
  const without = birds.filter(card => !withPart.has(card['Scientific name'])).length
  const withIt = birds.length - without
  if (/\bsome birds\b/i.test(lead)) assert.ok(withIt > 0, 'CONTRIBUTING.md says that some birds have the part "The bird", and none has')
  if (/\bno such part\b|\bhave none\b/i.test(lead)) assert.ok(without > 0, 'CONTRIBUTING.md says that birds have no part "The bird" yet, and every bird has one')
  if (/\bevery (?:bird|card)\b/i.test(lead)) assert.equal(without, 0, 'CONTRIBUTING.md says that every bird has the part "The bird", and a bird of the card data has none')
})

// More guides than that one say where the part stands. "At the end of some birds' pages" was true while pages came
// in batches, and with the batch that left no bird without the part every guide that said so had to be made true.
// Two sentences of the guide of `scripts/` were not, because no test read them. So every Markdown file of the
// repository is read here, but the files of the pages' own build, which come in whole and are changed by no hand,
// and what a build or a run leaves in the tree:
// a guide may say that the part stands on some birds' pages only while a bird of the card data has none.
// The guide of the fonts says so still, in its list of the faces. It is named here until that guide is next
// changed, and the test fails once it says so no more, so that its name leaves with the sentence.
const SOME_PAGES = /\bsome\s+birds['\u2019](?:\s+and\s+(?:some\s+)?hummingbirds['\u2019])?\s+pages\b/i
const SAYS_SOME_PAGES_STILL = ['src/assets/fonts/README.md']
const NOT_GUIDES = ['dist', 'new_assets', 'node_modules', 'playwright-report', 'test-results',
  'scripts/bird-side/build', 'scripts/bird-side/map', 'scripts/bird-side/record']

function guides(folder = '') {
  const found = []
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const path = folder ? `${folder}/${entry.name}` : entry.name
    if (NOT_GUIDES.includes(path) || (entry.name.startsWith('.') && entry.name !== '.github')) continue
    if (entry.isDirectory()) found.push(...guides(path))
    else if (entry.isFile() && entry.name.endsWith('.md')) found.push(path)
  }
  return found.sort()
}

test('a guide says that the part "The bird" stands on some birds\' pages only while a bird of the card data has none', () => {
  // The reading, on sentences of its own: the wording across a line's end and with a typographic apostrophe is
  // read, and a sentence about one bird's page or about some birds is none.
  for (const says of ['at the end of some birds\' pages', 'at the end of some birds\'\n  pages', 'Some birds\u2019 pages end with it',
    'some birds\' and hummingbirds\' pages']) assert.match(says, SOME_PAGES, says)
  for (const other of ['at the end of a bird\'s page', 'some birds have a plate', 'every bird\'s page', 'only some cards\' pages have']) {
    assert.doesNotMatch(other, SOME_PAGES, other)
  }
  const files = guides()
  for (const guide of ['CLAUDE.md', 'CONTRIBUTING.md', 'README.md', 'docs/credits.md', 'e2e/README.md', 'i18n/README.md', 'scripts/README.md',
    'scripts/bird-side/README.md', ...SAYS_SOME_PAGES_STILL]) assert.ok(files.includes(guide), `${guide} is not among the guides that were read`)
  const without = birds.filter(card => !withPart.has(card['Scientific name'])).length
  for (const file of files) {
    const text = read(file)
    const place = text.search(SOME_PAGES)
    if (SAYS_SOME_PAGES_STILL.includes(file)) {
      assert.ok(place >= 0, `${file} no longer says that the part stands on some birds' pages: take it out of SAYS_SOME_PAGES_STILL`)
      continue
    }
    if (place < 0) continue
    const line = text.slice(0, place).split('\n').length
    assert.ok(without > 0, `${file}:${line} says that the part "The bird" stands on some birds' pages, and every bird of the card data has it`)
  }
})

// Where a guide speaks of the two forms, every file it names is a file of the repository. The
// guide named the pages' rules in a folder they are not in, and nothing said so.
const TOP_FOLDERS = ['.github', 'e2e', 'i18n', 'scripts', 'src', 'test', 'tools']

// The files a text names. A name in backquotes counts from one of the repository's own folders on.
// The target of a link counts from the guide's own folder on, unless it is an address or a place of
// the same file. A name with a place in it (`<id>`, `*`, `${…}`) names no one file and is left out.
function filesNamed(text, folder = '') {
  const named = new Set()
  for (const [, quoted] of text.matchAll(/`([^`\s]+)`/g)) {
    const path = quoted.replace(/[.,;:]+$/, '')
    if (path.includes('/') && TOP_FOLDERS.includes(path.split('/')[0])) named.add(path)
  }
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const path = target.replace(/#.*$/, '')
    if (path && !/^[a-z][a-z0-9+.-]*:/i.test(path)) named.add(join(folder, path))
  }
  return [...named].filter(path => !/[<>*{}$]/.test(path))
}

// The guide's section about the forms: from its heading to the next heading of its level or above.
function guideSection() {
  const guide = read('CLAUDE.md')
  const start = guide.indexOf('\n### A bird\'s page proposed by players\n')
  assert.ok(start >= 0, 'CLAUDE.md has no section "A bird\'s page proposed by players"')
  const end = guide.slice(start + 1).search(/\n#{1,3} /)
  return guide.slice(start, end < 0 ? guide.length : start + 1 + end)
}

test('where a guide speaks of the two forms, every file it names is a file of the repository', () => {
  const ABOUT_THE_FORMS = /bird-page-forms|bird-page(?:-correction)?\.yml/
  const contributing = read('CONTRIBUTING.md')
  const birdPages = contributing.slice(contributing.indexOf('\n## Bird pages\n')).split(/\n## /)[1] ?? ''
  const named = [
    ...filesNamed(guideSection()).map(path => ['CLAUDE.md', path]),
    ...filesNamed(birdPages).map(path => ['CONTRIBUTING.md', path]),
  ]
  for (const guide of ['CLAUDE.md', 'e2e/README.md', 'CONTRIBUTING.md', 'scripts/README.md']) {
    const lines = read(guide).split('\n').filter(line => ABOUT_THE_FORMS.test(line)).join('\n')
    named.push(...filesNamed(lines, dirname(guide)).map(path => [guide, path]))
  }
  // The reading is not empty: these are named today, each by the guide that is said.
  for (const [guide, path] of [
    ['CLAUDE.md', '.github/ISSUE_TEMPLATE/'], ['CLAUDE.md', 'scripts/bird-side/build/page/sections.py'],
    ['CLAUDE.md', 'scripts/bird-side/RULES-SECTIONS.md'], ['CLAUDE.md', 'scripts/bird-art/issue-form.mjs'],
    ['CLAUDE.md', 'test/bird-page-forms.test.mjs'], ['CONTRIBUTING.md', 'scripts/bird-side/README.md'],
    ['e2e/README.md', 'e2e/bird-page-forms.spec.ts'], ['scripts/README.md', 'scripts/bird-page-forms/'],
  ]) {
    assert.ok(named.some(([by, file]) => by === guide && file === path), `${guide} no longer names ${path} where it speaks of the forms, or this test no longer reads it`)
  }
  const missing = named.filter(([, path]) => !existsSync(join(root, path))).map(([guide, path]) => `${guide} names ${path}`)
  assert.deepEqual([...new Set(missing)], [], 'a guide names a file the repository does not have')
})

// The forms take one kind of source that the rules of a bird's page do not know: another page under
// a free licence. The guide says so, for whoever reads an issue, and has to stop saying it on the
// day the rules know such a source.
test('the guide says which kind of source the forms take that the rules of a bird\'s page do not know', () => {
  for (const [file, read] of BOTH) assert.match(above(read), /or another page that is in the public domain or under CC0, CC BY or CC BY-SA/, file)
  // The rules knew four kinds until the pages' build brought a fifth, a row of an open data set. The forms' other
  // page under a free licence is still none of them.
  const five = /A page rests on five kinds of source and on nothing else\./.test(read('scripts/bird-side/RULES-SECTIONS.md'))
  const says = /The forms take one kind of source that those rules do not know/.test(guideSection())
  assert.equal(says, five, five
    ? 'the rules of a bird\'s page know five kinds of source, the forms take a sixth, and CLAUDE.md does not say so'
    : 'the rules of a bird\'s page no longer say that a page rests on five kinds of source: read them, and say in CLAUDE.md what the forms take beyond them now')
  assert.match(guideSection(), /The rules say that a page rests on five kinds of source and on nothing else: an old book, Wikipedia, Wikidata, the game card and a row of an open data set\./)
})
