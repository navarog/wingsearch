// The "Suggest a better translation" issue form, .github/ISSUE_TEMPLATE/translation.yml, and the
// address the site opens it with (src/app/correction/correction-address.ts).
//
// GitHub offers a form only once its file is on the default branch, and nothing here asks GitHub.
// What can be held without it is held:
//
//   1. the file is read by the repository's reader of the small part of YAML such a form is written
//      in (scripts/bird-art/issue-form.mjs), and holds to what GitHub's documentation says of forms;
//   2. the form is the one that was ordered: its fields, their kinds, their order and which must be
//      filled in, with the reader's own wording empty and required;
//   3. the address the site writes names GitHub's own `template` and `title` and otherwise only ids
//      of fields of the form that a link can fill, and the form's file is the one it names;
//   4. the text as the site shows it is handed over only while the whole address stays short;
//   5. the button is a button: no file of the app writes the address into an element, and the one
//      place that opens it opens a tab that is told nothing of the page.
//
// Not checked here, because it needs the form on GitHub: whether GitHub takes the form, how it draws
// it, and whether the fields arrive filled. Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fieldsOf, readYaml, schemaProblems } from '../scripts/bird-art/issue-form.mjs'
import {
  ADDRESS_LIMIT, CORRECTION_FORM, CORRECTION_ISSUES, beginning, correctionAddress,
} from '../src/app/correction/correction-address.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = file => readFileSync(join(root, file), 'utf8')
const FORM_FILE = join('.github', 'ISSUE_TEMPLATE', CORRECTION_FORM)
const form = readYaml(read(FORM_FILE))
const fields = fieldsOf(form)

// The parameters GitHub reads from the address of a new issue for itself; a field with one of these
// ids could not be filled by a link.
const GITHUBS_OWN = ['title', 'body', 'labels', 'milestone', 'assignees', 'projects', 'template', 'type']

/** The parameters of an address, in its order: [name, value] as a reader of the address gets them. */
const parameters = address => [...new URL(address).searchParams.entries()]

test('the form is a file of the repository, and holds to what GitHub documents of an issue form', () => {
  assert.ok(existsSync(join(root, FORM_FILE)), `${FORM_FILE} is the form the site opens`)
  assert.deepEqual(schemaProblems(form), [])
  assert.equal(form.name, 'Suggest a better translation')
  // The title begins every such issue alike; the site's link puts the language's code and the card in its place.
  assert.equal(form.title, '[language] ')
})

test('the form names no label: GitHub puts one on an issue only where the repository has it, and creating one is the owner\'s', () => {
  assert.equal(form.labels, undefined)
  assert.equal(form.assignees, undefined)
  assert.equal(form.projects, undefined)
})

test('the form asks what was ordered, in that order, and no more', () => {
  assert.deepEqual(fields, {
    language: { label: 'Language', type: 'input', required: true },
    card: { label: 'Page number, English name or ruling', type: 'input', required: false },
    field: { label: 'Which text', type: 'input', required: false },
    current: { label: 'The text as the site shows it', type: 'textarea', required: false },
    suggestion: { label: 'Your wording', type: 'textarea', required: true },
    source: { label: 'Where your wording is from', type: 'input', required: true },
    printed: { label: 'Printed wording', type: 'checkboxes', required: false },
  })
  // The reader's own wording is theirs to write: the form puts nothing into it, and neither does the site's link.
  const suggestion = form.body.find(element => element.id === 'suggestion')
  assert.equal(suggestion.attributes.value, undefined)
  assert.equal(suggestion.attributes.placeholder, undefined)
  // The source says which of the two it can be.
  const source = form.body.find(element => element.id === 'source')
  assert.match(source.attributes.description, /"the printed edition" and which one/)
  assert.match(source.attributes.description, /"my own wording"/)
  // One box, and it may be left open: a wording of the reader's own is welcome too.
  const printed = form.body.find(element => element.id === 'printed')
  assert.deepEqual(printed.attributes.options, [{ label: 'This is the printed wording, letter for letter.', required: false }])
  // The issue is public, and the form says so before anything is typed.
  const said = form.body.filter(element => element.type === 'markdown').map(element => element.attributes.value).join('\n')
  assert.match(said, /This issue is public/)
})

test('a link can fill a field: every field has an id of its own that is no parameter of GitHub\'s', () => {
  for (const element of form.body.filter(one => one.type !== 'markdown')) {
    assert.match(element.id ?? '', /^[a-z][a-z-]*$/, `every field has an id: ${element.attributes.label}`)
    assert.ok(!GITHUBS_OWN.includes(element.id), `${element.id} is a parameter of GitHub's own`)
    // A `value` would stand in the field of a reader who came without the link.
    assert.equal(element.attributes.value, undefined, element.id)
  }
})

// The caution of test/bird-art-form.test.mjs, which says where it comes from: GitHub refuses a form
// whose one-line field or text box has a "forbidden word" in its label, names one such word and
// gives no list. That is why the field with the id `card` is not called "Card".
const READS_AS_A_REQUEST = /\b(?:pass(?:word|phrase|code)?s?|pwd|secrets?|tokens?|credentials?|keys?|pins?|log-?ins?|cards?|credit|debit|cvv|cvc|bank|iban|ssn|social security)\b/i

test('no label of a one-line field or a text box reads as a request for a secret or for payment data', () => {
  const labels = form.body.filter(one => ['input', 'textarea'].includes(one.type)).map(one => one.attributes.label)
  assert.equal(labels.length, 6)
  for (const label of labels) assert.doesNotMatch(label, READS_AS_A_REQUEST, label)
  assert.match('Card or ruling', READS_AS_A_REQUEST)
})

test('the address the site writes is the form\'s: its file, and fields of it that a link can fill', () => {
  const address = correctionAddress({ language: 'de', title: 'Blue-and-Yellow Macaw', card: 614, field: 'Common name', current: 'Gelbbrustara' })
  assert.ok(address.startsWith(`${CORRECTION_ISSUES}?`))
  assert.equal(CORRECTION_ISSUES, 'https://github.com/navarog/wingsearch/issues/new')
  assert.deepEqual(parameters(address), [
    ['template', 'translation.yml'],
    ['title', '[de] Blue-and-Yellow Macaw'],
    ['language', 'de'],
    ['card', '614'],
    ['field', 'Common name'],
    ['current', 'Gelbbrustara'],
  ])
  // Every name but GitHub's own two is the id of a one-line field or a text box of the form.
  for (const [name] of parameters(address).slice(2)) {
    assert.ok(['input', 'textarea'].includes(fields[name]?.type), `${name} is a field of the form that a link can fill`)
  }
  // And none of them is the field the reader's own wording goes into, or the two about where it is from.
  for (const kept of ['suggestion', 'source', 'printed']) assert.equal(new URL(address).searchParams.get(kept), null, kept)
})

test('the address is written as a browser reads it, whatever a name or a text holds', () => {
  const all = { language: 'ja', title: 'Abbott\'s Booby (1)', card: 'ruling 20201003', field: 'Ruling: "A & B"', current: 'アボットカツオドリ #1 + 2 = 100%?\nx' }
  const address = correctionAddress(all)
  // Nothing but letters, digits, `-._~` and percent escapes stands in a value: an apostrophe, a bracket and a `+` among them.
  const written = address.slice(address.indexOf('?') + 1)
  assert.match(written, /^(?:[a-z]+=[A-Za-z0-9\-._~%]*)(?:&[a-z]+=[A-Za-z0-9\-._~%]*)*$/)
  assert.deepEqual(Object.fromEntries(parameters(address)), {
    template: 'translation.yml', title: '[ja] Abbott\'s Booby (1)', language: 'ja', card: all.card, field: all.field, current: all.current,
  })
})

test('what is not known is left out, and the language alone still opens the form', () => {
  assert.deepEqual(parameters(correctionAddress({ language: 'ar' })), [['template', 'translation.yml'], ['title', '[ar]'], ['language', 'ar']])
  assert.deepEqual(parameters(correctionAddress({ language: 'de', title: 'Osprey', card: 182, field: 'Power text' })).map(([name]) => name),
    ['template', 'title', 'language', 'card', 'field'])
})

test('the text as it is shown is handed over only while the whole address is shorter than 2,000 characters', () => {
  assert.equal(ADDRESS_LIMIT, 2000)
  const about = { language: 'th', title: 'Ruling 20201003', card: 'ruling 20201003', field: 'Ruling' }
  const without = correctionAddress(about)
  // A Thai letter is nine characters of an address.
  const most = Math.floor((ADDRESS_LIMIT - 1 - without.length - '&current='.length) / 9)
  const fits = correctionAddress({ ...about, current: 'ก'.repeat(most) })
  assert.ok(fits.length < ADDRESS_LIMIT)
  assert.equal(new URL(fits).searchParams.get('current'), 'ก'.repeat(most))
  // One letter more, and the address says everything but the text.
  const tooLong = correctionAddress({ ...about, current: 'ก'.repeat(most + 1) })
  assert.equal(tooLong, without)
  // No address the function writes is as long as the limit, whatever the text.
  for (const length of [0, 1, 150, 215, 216, 217, 400, 1900, 5000]) {
    assert.ok(correctionAddress({ ...about, current: 'x'.repeat(length) }).length < ADDRESS_LIMIT, `a text of ${length} letters`)
  }
})

test('a ruling is told from the others of its id by the first words of its English text', () => {
  assert.equal(beginning('A short ruling.'), 'A short ruling.')
  assert.equal(beginning('<b>Bold</b> words and a <span applink="/card/12">link</span>  to   a card.'), 'Bold words and a link to a card.')
  const long = beginning('When this bird\'s power is activated, the player may choose not to tuck a card from the deck at all.')
  assert.ok(long.length <= 61, long)
  assert.match(long, /^When this bird's power is activated, the player may choose…$/)
})

// ---------------------------------------------------------------------------------------------
// The button

const appFiles = (folder = join('src', 'app')) => readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? appFiles(join(folder, entry.name)) : [join(folder, entry.name)])

test('the form is opened by a button: no template holds its address, and no element is given it', () => {
  const template = read('src/app/correction/correction.component.html')
  assert.match(template, /<button type="button" class="correction"/)
  assert.doesNotMatch(template, /<a\b|href|routerLink|applink/)
  // The address is made in one file and handed to one function, in the button's own code.
  const makers = appFiles().filter(file => /\.(ts|html)$/.test(file) && !file.endsWith('.spec.ts'))
    .filter(file => /correctionAddress\(|CORRECTION_ISSUES|issues\/new\?template=translation/.test(read(file)))
  assert.deepEqual(makers.sort(), ['src/app/correction/correction-address.ts', 'src/app/correction/correction.component.ts'])
  const code = read('src/app/correction/correction.component.ts')
  assert.match(code, /this\.newTab\(correctionAddress\(this\.form\)\)/)
  // The new tab is told nothing of the page it was opened from.
  assert.match(code, /window\.open\(address, '_blank', 'noopener,noreferrer'\)/)
  // No template of the app writes a link to a new issue with this form.
  for (const file of appFiles().filter(file => file.endsWith('.html'))) {
    assert.doesNotMatch(read(file), /translation\.yml/, file)
  }
})

test('the address builder imports nothing, so that this test reads the file the site runs', () => {
  assert.doesNotMatch(read('src/app/correction/correction-address.ts'), /^\s*import\b/m)
})
