// The "Bird art" issue form, .github/ISSUE_TEMPLATE/bird-art.yml: the form a player sends a
// picture of a bird with.
//
// GitHub offers a form only once the file is on the default branch, and nothing here asks
// GitHub. What can be held without it is held:
//
//   1. the file is read (scripts/bird-art/issue-form.mjs has a reader for the small part of YAML
//      the form is written in, because the repository has no YAML library), and the reader
//      refuses what it does not take;
//   2. the form holds to what GitHub's documentation says of issue forms, and each of the things
//      that documentation says GitHub refuses is shown to be found;
//   3. the form is the one that was ordered: what a link fills, what is asked, what must be
//      filled in, and no more;
//   4. the form and the script that reads its issues (scripts/bird-art/form.mjs) are one
//      contract: a heading renamed or a field added on either side fails here, and that is
//      shown on changed copies of both;
//   5. an issue as the form makes it is read by the script, and the maintainer's `check` is run
//      on three made-up issues: a complete one, one with a box left open, one changed by hand.
//
// Not checked here, because it needs the form on GitHub: how GitHub draws it, whether it takes
// it, and whether a link's `bird` and `card` arrive in their fields. Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'
import { run } from '../scripts/bird-art/bird-art.mjs'
import * as script from '../scripts/bird-art/form.mjs'
import { FIELDS, LABELS, LICENCES, NAME_MAX, NOT_ASKED_ANY_MORE, Refusal, STATEMENTS, parseIssueBody } from '../scripts/bird-art/form.mjs'
import {
  FORM_FILE, FormFault, configProblems, contractProblems, fieldsOf, issueText, readForm, readYaml, reference, schemaProblems,
} from '../scripts/bird-art/issue-form.mjs'
import { ABOUT, PACK_DIR, RECORD_FILE } from '../scripts/bird-art/pack.mjs'
import { LIMITS } from '../scripts/bird-art/picture.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const form = readForm(root)
const copy = value => structuredClone(value)
const field = (of, id) => of.body.find(element => element.id === id)

// ---------------------------------------------------------------------------------------------
// 1. Reading the file

test('the reader takes the part of YAML the form is written in', () => {
  const read = readYaml([
    '# a comment',
    'name: Bird art',
    'title: "Bird art: "',
    'quoted: "a \\"word\\", a back\\\\slash, a # and a colon: all text"',
    'single: \'it\'\'s text\'',
    'labels:',
    '  - "bird art"',
    '  - plain words',
    '',
    'body:',
    '  - type: markdown',
    '    attributes:',
    '      value: |',
    '        First line.',
    '',
    '          # indented, and no comment',
    '        Last line.',
    '  # a comment between two items',
    '  - type: input',
    '    id: bird',
    '    validations:',
    '      required: true',
    '      min_length: 20',
    'stripped: |-',
    '  no line end',
    '',
  ].join('\n'))
  assert.deepEqual(read, {
    name: 'Bird art',
    title: 'Bird art: ',
    quoted: 'a "word", a back\\slash, a # and a colon: all text',
    single: 'it\'s text',
    labels: ['bird art', 'plain words'],
    body: [
      { type: 'markdown', attributes: { value: 'First line.\n\n  # indented, and no comment\nLast line.\n' } },
      { type: 'input', id: 'bird', validations: { required: true, min_length: 20 } },
    ],
    stripped: 'no line end',
  })
  // The keys stay in the file's order, which is the order of the form's fields.
  assert.deepEqual(Object.keys(read), ['name', 'title', 'quoted', 'single', 'labels', 'body', 'stripped'])
  // Windows line ends are the same file.
  assert.deepEqual(readYaml('name: "a"\r\nbody:\r\n  - type: input\r\n'), { name: 'a', body: [{ type: 'input' }] })
})

test('the reader refuses what a YAML reader would read as something else than it looks like, with the line', () => {
  const faults = {
    // What YAML 1.1 reads as a truth value, as nothing, as a number or as a date.
    'label: yes': /line 1: yes without quotes is not text to YAML/,
    'label: No': /line 1: No without quotes is not text/,
    'label: on': /line 1: on without quotes is not text/,
    'label: OFF': /line 1: OFF without quotes is not text/,
    'label: True': /line 1: True without quotes is not text/,
    'label: null': /line 1: null without quotes is not text/,
    'label: ~': /line 1: ~ without quotes is not text/,
    'label: 1.3': /line 1: text that is more than plain words has to be in quotes: 1\.3/,
    'label: 010': /has to be in quotes: 010/,
    'label: -1': /has to be in quotes: -1/,
    'label: 1:30': /has to be in quotes: 1:30/,
    'label: 2026-12-05': /has to be in quotes: 2026-12-05/,
    'on: push': /line 1: the key on is not text to YAML \(GitHub forbids such keys\)/,
    'y: 1': /the key y is not text/,
    // Text that needs quotes.
    'label: Which bird?': /has to be in quotes: Which bird\?/,
    'label: a: b': /has to be in quotes: a: b/,
    'label: text # with a comment': /has to be in quotes: text # with a comment/,
    'label: "text" # with a comment': /line 1: something follows the closing quote/,
    'label: I\'m 13 or over': /has to be in quotes/,
    'label: "no end': /line 1: text in double quotes that does not end on its line/,
    'label: \'no end': /line 1: text in single quotes that does not end/,
    'label: "a\\nb"': /line 1: the escape \\n is not read here; only \\" and \\\\ are/,
    'label: "a\\u00e9"': /the escape \\u is not read here/,
    'label:  two spaces': /has to be in quotes/,
    // Shapes that are not read.
    'label: >\n  folded text': /line 1: only \| and \|- are read for text of several lines, not >/,
    'label: |+\n  kept': /not \|\+/,
    'label: |\nnext: "a"': /line 1: text of several lines has to be indented further than its key/,
    'labels: ["bird art"]': /has to be in quotes: \["bird art"\]/,
    'attributes: {label: a}': /has to be in quotes/,
    'label: &anchor a': /has to be in quotes/,
    'label: *anchor': /has to be in quotes/,
    'label: !!str a': /has to be in quotes/,
    'label: plain text\n  that goes on': /line 2: indented further than the lines it stands with/,
    'labels:\n- "not indented"': /line 1: nothing is given here; a list or the keys under a key are indented further than it/,
    'labels:\n  -\n    - "a"': /line 2: not an item of the list/,
    'labels:\n  - |\n    text': /line 2: text of several lines as an item of a list is not read here/,
    'body:\n  - type: input\n     id: bird': /line 3: indented further than the lines it stands with/,
    'body:\n  - type: input\n  id: bird': /line 3: not an item of the list/,
    'name: "a"\n  description: "b"': /line 2: indented further/,
    'name: "a"\n---\nbody: "b"': /line 2: not a line of the form `key: value`/,
    'name:"a"': /line 1: not a line of the form `key: value`/,
    '"name": "a"': /line 1: not a line of the form/,
    '- "a list at the top"': /line 1: the file has to begin with a key at the start of a line/,
    '  name: "a"': /line 1: the file has to begin with a key/,
    'name: "a"\nname: "b"': /line 2: the key name is written twice/,
    'name: "a"\n\tdescription: "b"': /line 2: a tab or a stray line end/,
    'name: "a" ': /line 1: a space at the end of the line/,
    'name:': /line 1: nothing is given here/,
    '': /the file is empty/,
    '# only a comment\n': /the file is empty/,
  }
  for (const [text, says] of Object.entries(faults)) {
    assert.throws(() => readYaml(text), error => error instanceof FormFault && says.test(error.message), `${JSON.stringify(text)} should be refused with ${says}`)
  }
})

// ---------------------------------------------------------------------------------------------
// 2. What GitHub documents

// The example form of GitHub's page "Syntax for issue forms", as it was read on 4 December 2026.
// It has every kind of field, so it is the form that must pass.
const DOCS_EXAMPLE = {
  name: 'Bug Report',
  description: 'File a bug report.',
  title: '[Bug]: ',
  labels: ['bug', 'triage'],
  projects: ['octo-org/1', 'octo-org/44'],
  assignees: ['octocat'],
  type: 'bug',
  body: [
    { type: 'markdown', attributes: { value: 'Thanks for taking the time to fill out this bug report!\n' } },
    {
      type: 'input', id: 'contact',
      attributes: { label: 'Contact Details', description: 'How can we get in touch with you if we need more info?', placeholder: 'ex. email@example.com' },
      validations: { required: false },
    },
    {
      type: 'textarea', id: 'what-happened',
      attributes: { label: 'What happened?', description: 'Also tell us, what did you expect to happen?', placeholder: 'Tell us what you see!', value: 'A bug happened!' },
      validations: { required: true },
    },
    {
      type: 'dropdown', id: 'version',
      attributes: { label: 'Version', description: 'What version of our software are you running?', options: ['1.0.2 (Default)', '1.0.3 (Edge)'], default: 0 },
      validations: { required: true },
    },
    {
      type: 'dropdown', id: 'browsers',
      attributes: { label: 'What browsers are you seeing the problem on?', multiple: true, options: ['Firefox', 'Chrome', 'Safari', 'Microsoft Edge'] },
    },
    { type: 'textarea', id: 'logs', attributes: { label: 'Relevant log output', description: 'Please copy and paste any relevant log output.', render: 'shell' } },
    {
      type: 'checkboxes', id: 'terms',
      attributes: {
        label: 'Code of Conduct', description: 'By submitting this issue, you agree to follow our [Code of Conduct](https://example.com).',
        options: [{ label: 'I agree to follow this project\'s Code of Conduct', required: true }],
      },
    },
    {
      type: 'upload', id: 'screenshots',
      attributes: { label: 'Upload screenshots', description: 'If applicable, add screenshots to help explain your problem.' },
      validations: { required: false, accept: '.png,.jpg,.gif,.log,.txt,.zip' },
    },
  ],
}

test('the example form of GitHub\'s own documentation passes the check', () => {
  assert.deepEqual(schemaProblems(DOCS_EXAMPLE), [])
})

test('each thing GitHub\'s documentation says it refuses in a form is found', () => {
  const broken = {
    'no name': [f => delete f.name, /the required key `name` is missing/],
    'no description': [f => delete f.description, /the required key `description` is missing/],
    'no body': [f => delete f.body, /the required key `body` is missing/],
    'an empty body': [f => { f.body = [] }, /body cannot be empty/],
    'a name that is not text': [f => { f.name = true }, /`name` must be text that is not empty/],
    'a name of three characters': [f => { f.name = 'Bug' }, /`name` must be more than 3 characters, or the form is not shown/],
    'a description of spaces': [f => { f.description = '  ' }, /`description` must be text that is not empty/],
    'a title that is a number': [f => { f.title = 1 }, /`title` must be text/],
    'a key the form does not have': [f => { f.hello = 'world' }, /`hello` is not a key of a form/],
    'labels that are not text': [f => { f.labels = [true] }, /`labels` must be a list of texts/],
    'only markdown': [f => { f.body = f.body.slice(0, 1) }, /at least one field that is not markdown/],
    'a field without a type': [f => delete f.body[1].type, /body\[1\]: the required key `type` is missing/],
    'a kind of field there is not': [f => { f.body[1].type = 'x' }, /body\[1\]: `x` is not a kind of field/],
    'a key a field does not have': [f => { f.body[1].required = true }, /body\[1\]: `required` is not a permitted key/],
    'an id with a space': [f => { f.body[1].id = 'first name' }, /body\[1\]: an id can only hold letters, digits, - and _/],
    'one id twice': [f => { f.body[2].id = 'contact' }, /body\[2\]: ids must be unique, and `contact` is also the id of body\[1\]/],
    'an id on markdown': [f => { f.body[0].id = 'top' }, /body\[0\]: markdown takes no id/],
    'no attributes': [f => delete f.body[1].attributes, /body\[1\]: the required key `attributes` is missing/],
    'markdown without its text': [f => delete f.body[0].attributes.value, /body\[0\]: the required attribute `value` is missing/],
    'a field without a label': [f => delete f.body[1].attributes.label, /body\[1\]: the required attribute `label` is missing/],
    'a label that is not text': [f => { f.body[1].attributes.label = true }, /body\[1\]: `label` must be text that is not empty/],
    'an empty description': [f => { f.body[1].attributes.description = '' }, /body\[1\]: `description` must be text that is not empty/],
    'an attribute the kind does not have': [f => { f.body[1].attributes.render = 'shell' }, /body\[1\]: `render` is not an attribute of input/],
    'a forbidden word in a label': [f => { f.body[1].attributes.label = 'Your Password' }, /body\[1\]: the label holds a forbidden word/],
    'one label twice, without ids': [f => {
      delete f.body[1].id
      delete f.body[2].id
      f.body[2].attributes.label = 'Contact Details'
    }, /body\[2\]: the label "Contact Details" is also the label of body\[1\]/],
    'two labels that are too similar': [f => {
      delete f.body[1].id
      delete f.body[2].id
      f.body[2].attributes.label = 'Contact details???'
    }, /body\[2\]: the label "Contact details\?\?\?" is too similar to the label of body\[1\]/],
    'a label that gives the id of another field': [f => {
      delete f.body[2].id
      f.body[2].attributes.label = 'Contact?'
    }, /body\[2\]: the label "Contact\?" is too similar to the label of body\[1\]/],
    'a box with the label of a field': [f => { f.body[6].attributes.options[0].label = 'Version' }, /body\[6\]\.options\[0\]: the label "Version" is also the label of body\[3\]/],
    'two boxes with one label': [f => { f.body[6].attributes.options.push({ label: 'I agree to follow this project\'s Code of Conduct' }) },
      /body\[6\]\.options\[1\]: the label .* is also the label of body\[6\]\.options\[0\]/],
    'a box without a label': [f => { f.body[6].attributes.options = [{ required: true }] }, /body\[6\]\.options\[0\]: the label must be text/],
    'a box with a key it does not have': [f => { f.body[6].attributes.options[0].id = 'agree' }, /options\[0\]: `id` is not a key of a box/],
    'a box whose required is not true or false': [f => { f.body[6].attributes.options[0].required = 'yes' }, /`required` must be true or false/],
    'no options': [f => { f.body[3].attributes.options = [] }, /body\[3\]: `options` must be a list that is not empty/],
    'one option twice': [f => { f.body[3].attributes.options = ['a', 'a'] }, /body\[3\]: the options must be unique/],
    'the option None': [f => { f.body[4].attributes.options.push('None') }, /body\[4\]: "None" is a reserved word/],
    'an option that is not text': [f => { f.body[3].attributes.options = [true, 'a'] }, /body\[3\]: every option must be text/],
    'a default that is no option': [f => { f.body[3].attributes.default = 2 }, /body\[3\]: the default is not the place of an option/],
    'n/a beside a default': [f => { f.body[3].attributes.options = ['a', 'n/a'] }, /with a default, "None" and "n\/a" cannot be options/],
    'multiple that is not true or false': [f => { f.body[4].attributes.multiple = 'yes' }, /body\[4\]: `multiple` must be true or false/],
    'required that is not true or false': [f => { f.body[1].validations.required = 'true' }, /body\[1\]: the validation `required` must be true or false/],
    'a least length that is no number': [f => { f.body[1].validations.min_length = '20' }, /`min_length` must be a whole number/],
    'a validation the kind does not have': [f => { f.body[3].validations.min_length = 3 }, /body\[3\]: `min_length` is not a validation of dropdown/],
    'accept on a text field': [f => { f.body[2].validations.accept = '.png' }, /body\[2\]: `accept` is not a validation of textarea/],
    'a kind of file an upload does not take': [f => { f.body[7].validations.accept = '.png,.exe' }, /body\[7\]: `accept` names \.exe/],
    'a validation on markdown': [f => { f.body[0].validations = { required: true } }, /body\[0\]: `required` is not a validation of markdown/],
  }
  for (const [name, [change, says]] of Object.entries(broken)) {
    const changed = copy(DOCS_EXAMPLE)
    change(changed)
    const problems = schemaProblems(changed)
    assert.ok(problems.some(problem => says.test(problem)), `${name}: expected ${says}, got ${JSON.stringify(problems)}`)
  }
  // Two fields may have one label when each has an id of its own, as the documentation says.
  const twice = copy(DOCS_EXAMPLE)
  twice.body[2].attributes.label = 'Contact Details'
  assert.deepEqual(schemaProblems(twice), [])
  assert.equal(reference('Contact details???'), 'contact-details')
  assert.equal(reference('Zoë\'s  Name?'), 'zoe-s-name')
})

test('the form holds to what GitHub documents for issue forms', () => {
  assert.deepEqual(schemaProblems(form), [])
  // A fault put into the form itself is found there as well.
  const changed = copy(form)
  field(changed, 'card').id = 'bird'
  assert.match(schemaProblems(changed).join('\n'), /ids must be unique, and `bird`/)
})

// ---------------------------------------------------------------------------------------------
// 3. The form that was ordered

test('the form has the title and the label its issues are found by', () => {
  assert.equal(form.name, 'Bird art')
  assert.equal(form.title, 'Bird art: ')
  assert.deepEqual(form.labels, ['bird art'])
  assert.ok(form.description.length <= 200, 'the chooser shows the description: one sentence')
  // The folder has no config.yml. One that is added must leave an issue without a form possible.
  const folder = join(root, dirname(FORM_FILE))
  for (const file of readdirSync(folder)) {
    if (/^config\.ya?ml$/.test(file)) assert.deepEqual(configProblems(readFileSync(join(folder, file), 'utf8')), [], file)
  }
})

test('a config.yml beside the form: one that switches off issues without a form is found, and one this reader cannot read is said to be that', () => {
  const written = (blank, url) => [
    ...(blank === undefined ? [] : [`blank_issues_enabled: ${blank}`]),
    'contact_links:',
    '  - name: GitHub Community Support',
    `    url: ${url}`,
    '    about: "Please ask and answer questions here."',
    '',
  ].join('\n')
  const inQuotes = '"https://github.com/orgs/community/discussions"'
  assert.deepEqual(configProblems(written(true, inQuotes)), [])
  assert.deepEqual(configProblems(written(undefined, inQuotes)), [])
  assert.deepEqual(configProblems(written(false, inQuotes)),
    ['config.yml switches off issues without a form (blank_issues_enabled: false); such an issue must stay possible'])
  // The example of GitHub's own page writes the address without quotes. That is ordinary YAML, which the
  // small reader does not take: the sentence names the line and says that the reader is this repository's.
  const [said, ...more] = configProblems(written(true, 'https://github.com/orgs/community/discussions'))
  assert.deepEqual(more, [])
  assert.match(said, /^config\.yml could not be read here \(line 4: text that is more than plain words has to be in quotes: https:\/\/github\.com\/orgs\/community\/discussions\)\./)
  assert.match(said, /this repository's reader, not GitHub's.*in double quotes \(url: "https:\/\/example\.org\/"\)/)
  // And so with the switch off: what cannot be read is not judged.
  assert.match(configProblems(written(false, 'https://example.org/'))[0], /could not be read here \(line 4: /)
})

test('a link can fill the bird and the card: both are one-line fields with the ids `bird` and `card`', () => {
  assert.equal(field(form, 'bird').type, 'input')
  assert.equal(field(form, 'card').type, 'input')
  // The parameters GitHub reads from the address of a new issue for itself; a field with one of these ids could not be filled by a link.
  const taken = ['title', 'body', 'labels', 'milestone', 'assignees', 'projects', 'template', 'type']
  for (const element of form.body.filter(one => one.type !== 'markdown')) {
    assert.match(element.id ?? '', /^[a-z][a-z-]*$/, `every field has an id: ${element.attributes.label}`)
    assert.ok(!taken.includes(element.id), `${element.id} is a parameter of GitHub's own`)
  }
  // Neither is filled in by the form itself: a `value` would stand in the field of a visitor who came without the link.
  assert.equal(field(form, 'bird').attributes.value, undefined)
  assert.equal(field(form, 'card').attributes.value, undefined)
})

// GitHub refuses a form in which the label of a one-line field or of a text box holds a "forbidden
// word": "some words commonly used by attackers are not permitted", so that nobody is asked for
// private information or credentials in a public issue. Its page names one such word, "password",
// and gives no list. So this list is not GitHub's. It is this repository's caution: the words a
// request for a secret or for payment data is made of. "Card number on Wingsearch" and "Name to
// credit" were two labels of this form, and whether GitHub takes them was never known.
const READS_AS_A_REQUEST = /\b(?:pass(?:word|phrase|code)?s?|pwd|secrets?|tokens?|credentials?|keys?|pins?|log-?ins?|cards?|credit|debit|cvv|cvc|bank|iban|ssn|social security)\b/i

test('no label of a one-line field or a text box reads as a request for a secret or for payment data', () => {
  const asked = one => ['input', 'textarea'].includes(one.type)
  const labels = form.body.filter(asked).map(one => one.attributes.label)
  assert.equal(labels.length, Object.values(FIELDS).filter(asked).length, 'every one-line field and text box is looked at')
  for (const label of labels) assert.doesNotMatch(label, READS_AS_A_REQUEST, label)
  // The two labels the form had are found, and so is the one word GitHub's page names.
  for (const label of ['Card number on Wingsearch', 'Name to credit', 'Password', 'Your API key', 'Login']) assert.match(label, READS_AS_A_REQUEST, label)
})

test('the tool\'s files and the form name no document that is not in the repository', () => {
  // "The guidelines" was a file of an earlier plan. What a player is asked stands in the form and in CONTRIBUTING.md.
  const folder = join(root, 'scripts', 'bird-art')
  const files = [...readdirSync(folder).map(file => join(folder, file)), join(root, FORM_FILE), join(root, 'CONTRIBUTING.md')]
  assert.ok(files.length >= 10)
  for (const file of files) assert.doesNotMatch(readFileSync(file, 'utf8'), /guidelines?/i, file.slice(root.length))
})

test('what must be filled in is the bird, the picture, the name, the licence and the three boxes, and nothing else', () => {
  const required = Object.entries(fieldsOf(form)).filter(([, one]) => one.required).map(([id]) => id)
  assert.deepEqual(required, ['bird', 'picture', 'name', 'licence', 'statements'])
  assert.deepEqual(Object.keys(fieldsOf(form)), ['bird', 'card', 'picture', 'name', 'link', 'licence', 'statements'])
})

/** Words with which an artist is asked for more than the three statements, or a maintainer is told to ask. */
const ASKS_FOR_MORE = new RegExp([
  '\\bsketch(?:es)?\\b', 'progress\\b', 'earlier (?:stage|state|version)', '\\bstages?\\b', 'time-?lapse', '\\bproofs?\\b', '\\bprov(?:e|es|ed|ing)\\b',
  '\\bevidence\\b', 'explain(?:s|ed)? (?:the|a|its|their) mark', 'reason to ask',
  'how (?:did |do )?(?:you|they|the artist|it|the picture|a picture|pictures|the file) (?:was |were |is |are )?(?:made?|make|drew|drawn|painted)',
].join('|'), 'i')

/**
 * Sections of README.md about another part of the site, which use one of those words for something
 * else: a passage of an old book is "proved letter for letter against the scan". They are not
 * searched, and each is held to saying nothing of the pictures that players send. A new section of
 * that kind is added here by its heading; a sentence about the players' pictures is never put
 * into one.
 */
const OTHER_PARTS_OF_THE_README = ['The bird side of a card\'s page']
const ABOUT_SENT_PICTURES = /birds-community|community-art|bird-art|issue form|players? (?:sen[dt]|who send)|sen[dt]s? (?:a|an|the|their|your) (?:picture|drawing|painting)/i

/** README.md in two: what is searched for such words, and its sections about other parts of the site. */
function readmeInTwo(readme) {
  const sections = readme.split(/^(?=## )/m)
  const other = sections.filter(section => OTHER_PARTS_OF_THE_README.some(heading => section.startsWith(`## ${heading}\n`)))
  return { searched: sections.filter(section => !other.includes(section)).join(''), other }
}

test('on whether a picture is the artist\'s own and made by hand, the three ticked statements are all that is asked', () => {
  // The owner's ruling: the artist ticks the boxes and the judging is the maintainer's. So the form has
  // no field for it, and no sentence of the form, of CONTRIBUTING.md, of the README or of the tool's
  // files asks an artist for more, or tells the maintainer to ask.
  assert.deepEqual(form.body.filter(element => element.type === 'textarea').map(element => element.id), ['picture'], 'one text box: the picture\'s')
  assert.ok(!Object.keys(FIELDS).includes('how'))
  const text = file => readFileSync(join(root, file), 'utf8')
  const folder = join('scripts', 'bird-art')
  const readme = readmeInTwo(text('README.md'))
  for (const section of readme.other) {
    assert.doesNotMatch(section, ABOUT_SENT_PICTURES, `README.md, "${section.split('\n')[0].slice(3)}": a section that is not searched speaks of the pictures players send`)
  }
  const read = {
    [FORM_FILE]: text(FORM_FILE),
    'CONTRIBUTING.md': text('CONTRIBUTING.md'),
    'README.md': readme.searched,
    'CLAUDE.md, "Bird art sent by players"': text('CLAUDE.md').split(/^### Bird art sent by players$/m)[1]?.split(/^## /m)[0] ?? '',
    // The other two files of tests, for the texts they expect of the tool.
    'test/bird-art.test.mjs': text(join('test', 'bird-art.test.mjs')),
    'e2e/bird-art.spec.ts': text(join('e2e', 'bird-art.spec.ts')),
    ...Object.fromEntries(readdirSync(join(root, folder)).map(file => [join(folder, file), text(join(folder, file))])),
  }
  assert.ok(Object.keys(read).length >= 15)
  // The one place that names what is no longer asked is the script's list of headings it reads over.
  const reader = join(folder, 'form.mjs')
  for (const heading of NOT_ASKED_ANY_MORE) {
    assert.match(heading, ASKS_FOR_MORE, heading)
    assert.equal(read[reader].split(heading).length, 2, `${reader} names "${heading}" once`)
    read[reader] = read[reader].replace(heading, '')
  }
  for (const [where, words] of Object.entries(read)) {
    assert.ok(words.length > 100, where)
    const found = words.replace(/\s+/g, ' ').match(new RegExp(`.{0,40}(?:${ASKS_FOR_MORE.source}).{0,40}`, 'i'))
    assert.equal(found?.[0], undefined, where)
  }
  // The pattern finds the sentences the form and the documents had.
  for (const had of [
    'a photo of the work in progress if you have one', 'a few words on how you made it, if you like', 'ask how the picture was made',
    'the artist\'s notes on how the picture was made', 'A mark is a reason to ask; no mark proves nothing', 'when the artist has explained the mark',
    'a sketch of an earlier stage', 'any proof',
  ]) assert.match(had, ASKS_FOR_MORE, had)
  // And not the words that are about something else: the kinds of JPEG, a program's name, the site's own pack.
  for (const other of ['a progressive picture', 'sketchbook', 'hand-drawn pictures', 'approved', 'improve the Service']) assert.doesNotMatch(other, ASKS_FOR_MORE, other)
  // README.md is searched whole but for the sections named above, and a section is left out by its heading alone.
  const made = readmeInTwo(`# Site\nA\n## Bird pictures\nB\n## ${OTHER_PARTS_OF_THE_README[0]}\nproved against the scan\n## License\nC\n### ${OTHER_PARTS_OF_THE_README[0]}\nD\n`)
  assert.equal(made.searched, `# Site\nA\n## Bird pictures\nB\n## License\nC\n### ${OTHER_PARTS_OF_THE_README[0]}\nD\n`)
  assert.deepEqual(made.other, [`## ${OTHER_PARTS_OF_THE_README[0]}\nproved against the scan\n`])
  assert.ok(readme.searched.includes('The bird pictures that players sent'), 'the part of README.md about the players\' pictures is searched')
  // What a section that is left out may not hold.
  for (const about of ['the pictures in src/assets/cards/birds-community', 'community-art.json', 'scripts/bird-art', 'the issue form', 'pictures that players sent',
    'a player sends a picture', 'send your drawing']) assert.match(about, ABOUT_SENT_PICTURES, about)
  for (const not of ['The pictures in src/assets/bird-side are parts of pages of books', 'a plate by J. G. Keulemans', 'the descriptions of the pictures']) {
    assert.doesNotMatch(not, ABOUT_SENT_PICTURES, not)
  }
})

test('the documents quote no label that the form had before', () => {
  // A label is quoted across a line break as well, so the lines are joined before they are searched.
  const folder = join(root, 'scripts', 'bird-art')
  const files = [...readdirSync(folder).map(file => join(folder, file)), join(root, FORM_FILE), join(root, 'CONTRIBUTING.md'), join(root, 'CLAUDE.md'),
    join(root, 'e2e', 'README.md'), join(root, 'e2e', 'bird-art.spec.ts')]
  for (const file of files) {
    const words = readFileSync(file, 'utf8').replace(/\s+/g, ' ')
    for (const old of ['Card number on Wingsearch', 'Name to credit']) assert.ok(!words.includes(old), `${file.slice(root.length)} quotes "${old}"`)
  }
  assert.ok('The form\'s own "Card\nnumber on Wingsearch" is read the same way'.replace(/\s+/g, ' ').includes('Card number on Wingsearch'))
})

test('the picture goes into a text box that takes files, and its words name the files the script takes', () => {
  const picture = field(form, 'picture')
  assert.equal(picture.type, 'textarea')
  // GitHub: with `render`, "the text area will not expand for file attachments".
  assert.equal(picture.attributes.render, undefined, 'the box takes files')
  const words = picture.attributes.description
  assert.match(words, /goes into this text box/)
  // Dragging and pasting are not all it names: a phone has no dragging, and a visitor there adds a file with a control.
  assert.match(words, /\bdrag\b.*\bpaste\b.*\bor use the box's own control for adding a file\b/, 'a way to add the file without dragging it')
  assert.match(words, /PNG or JPEG/)
  assert.ok(words.includes(`at most ${LIMITS.bytes / 2 ** 20} MB`), 'the largest file')
  assert.ok(words.includes(`at least ${LIMITS.minWidth} by ${LIMITS.minHeight} pixels`), 'the smallest picture')
  assert.match(words, /upright, 2 wide by 3 tall/)
  assert.match(words, /transparent or one plain colour/)
  assert.ok(field(form, 'name').attributes.description.includes(`at most ${NAME_MAX} characters`), 'the longest name')
  assert.match(field(form, 'link').attributes.description, /https:\/\//)
})

test('the licence is a choice of exactly two, made by the person and not by the form', () => {
  const licence = field(form, 'licence')
  assert.equal(licence.type, 'dropdown')
  assert.equal(licence.attributes.options.length, 2)
  assert.equal(licence.attributes.default, undefined, 'nothing is chosen until the person chooses')
  assert.notEqual(licence.attributes.multiple, true)
  assert.match(licence.attributes.options[0], /^CC BY 4\.0 /)
  assert.match(licence.attributes.options[1], /^Wingsearch only /)
  // One sentence for each, with the deed's address for the first and the three things the second means.
  const words = licence.attributes.description
  assert.ok(words.includes('https://creativecommons.org/licenses/by/4.0/'))
  assert.match(words, /Wingsearch only: .*show it with your credit.*public repository.*takes it off the site when you ask/)
  assert.deepEqual(Object.values(LICENCES), ['CC-BY-4.0', 'Wingsearch-only'])
})

test('the three boxes are the three that were asked for, each required, and nothing more is said about age', () => {
  const boxes = field(form, 'statements').attributes.options
  assert.deepEqual(boxes, [
    { label: 'I made this myself', required: true },
    { label: 'It is not AI-generated', required: true },
    { label: 'I\'m 13 or over', required: true },
  ])
  // No age is asked and nothing else is said of it: the one mention is the box.
  const everything = JSON.stringify(form)
  assert.equal(everything.match(/\b(?:age[ds]?|years? old|13|18|adult|parent|guardian|birthday|born)\b/gi)?.join(), '13')
})

test('the top of the form says what happens next, what the picture must be, and that the issue is public', () => {
  assert.equal(form.body[0].type, 'markdown')
  const top = form.body[0].attributes.value
  assert.deepEqual(top.match(/^\d\. .*$/gm), [
    '1. The maintainer reviews your picture, with the help of an AI assistant.',
    '2. You get an answer here, in this issue.',
    '3. The picture is shown on Wingsearch only after it has passed the review.',
  ])
  assert.match(top, /must show the bird of the card, be made by hand .*, and carry no watermark of another site/)
  assert.match(top, /This issue is public.*nothing private/)
  // No promise of a time.
  assert.doesNotMatch(JSON.stringify(form), /\b(?:within|days?|weeks?|hours?|soon|quickly|shortly)\b/i)
  // The only other markdown is this one: everything else takes an answer.
  assert.deepEqual(form.body.map(element => element.type),
    ['markdown', 'input', 'input', 'textarea', 'input', 'input', 'dropdown', 'checkboxes'])
})

test('the form links to the site\'s own repository and to the licence\'s deed, and to nothing else', () => {
  const addresses = [...new Set(JSON.stringify(form).match(/https?:\/\/[^\s)"\\]*/g))].map(address => address.replace(/[.,]$/, ''))
  assert.deepEqual(addresses.sort(), [
    'https://',
    'https://creativecommons.org/licenses/by/4.0/',
    'https://github.com/navarog/wingsearch/blob/master/CONTRIBUTING.md#sending-your-own-picture',
  ])
  // The part of CONTRIBUTING.md that the form sends its reader to is there, under that heading.
  const contributing = readFileSync(join(root, 'CONTRIBUTING.md'), 'utf8')
  assert.match(contributing, /^### Sending your own picture$/m)
  assert.equal(reference('Sending your own picture'), 'sending-your-own-picture')
  // And it names the form by the address that opens it.
  assert.ok(contributing.includes('https://github.com/navarog/wingsearch/issues/new?template=bird-art.yml'))
  assert.equal(FORM_FILE, join('.github', 'ISSUE_TEMPLATE', 'bird-art.yml'))
})

// ---------------------------------------------------------------------------------------------
// 4. The form and the script are one contract

test('the form and the script that reads its issues agree: fields, labels, order, kinds, licences, boxes', () => {
  assert.deepEqual(contractProblems(form, script), [])
  assert.deepEqual(fieldsOf(form), FIELDS)
  assert.deepEqual(Object.values(LABELS), form.body.filter(element => element.type !== 'markdown').map(element => element.attributes.label))
  assert.deepEqual(field(form, 'licence').attributes.options, Object.keys(LICENCES))
  assert.deepEqual(field(form, 'statements').attributes.options.map(option => option.label), STATEMENTS)
  // The script finds a heading by its label, so no two fields may have one label.
  assert.equal(new Set(Object.values(LABELS)).size, Object.keys(LABELS).length)
})

test('a change on the form\'s side alone is found', () => {
  const changes = {
    'a heading renamed': [f => { field(f, 'name').attributes.label = 'Credit' },
      /the field `name` has the label "Credit" in the form and "Name to show with the picture" in the script/],
    'a field added': [f => f.body.splice(5, 0, { type: 'input', id: 'email', attributes: { label: 'Your email' } }),
      /the form has a field `email` \("Your email"\) that the script does not read/],
    'a field added without an id': [f => f.body.push({ type: 'textarea', attributes: { label: 'Anything else?' } }),
      /the form has a field `\(the field without an id, 8\)` \("Anything else\?"\) that the script does not read/],
    'a field taken out': [f => f.body.splice(f.body.indexOf(field(f, 'link')), 1),
      /the script reads a field `link` \("Link for your name"\) that the form does not have/],
    'the text box that was taken out put back': [f => f.body.splice(f.body.indexOf(field(f, 'name')), 0,
      { type: 'textarea', id: 'how', attributes: { label: NOT_ASKED_ANY_MORE[0] }, validations: { required: false } }),
    /the form has a field `how` \(".*"\) that the script does not read/],
    'an id renamed': [f => { field(f, 'card').id = 'card-id' }, /the script reads a field `card` .* that the form does not have/],
    'two fields in the other order': [f => {
      const [at, to] = [f.body.indexOf(field(f, 'name')), f.body.indexOf(field(f, 'link'))]
      ;[f.body[at], f.body[to]] = [f.body[to], f.body[at]]
    }, /the form has its fields in the order .*link, name.*, and the script reads them in the order .*name, link/],
    'the name made a box of several lines': [f => { field(f, 'name').type = 'textarea' }, /the field `name` is textarea in the form and input in the script/],
    'the picture made an upload field': [f => { field(f, 'picture').type = 'upload' }, /the field `picture` is upload in the form and textarea in the script/],
    'the licence no longer required': [f => { field(f, 'licence').validations.required = false },
      /the field `licence` can be left empty in the form, and the script reads it as one that must be/],
    'the link required': [f => { field(f, 'link').validations.required = true },
      /the field `link` must be filled in in the form, and the script reads it as one that can be left empty/],
    'a licence reworded': [f => { field(f, 'licence').attributes.options[0] = 'CC BY 4.0' }, /the form offers the licences \["CC BY 4\.0",/],
    'a third licence': [f => field(f, 'licence').attributes.options.push('CC0 1.0 (public domain)'), /the form offers the licences .*CC0 1\.0/],
    'a box reworded': [f => { field(f, 'statements').attributes.options[1].label = 'No AI tool made it' }, /the form has the boxes .*No AI tool made it/],
    'a box added': [f => field(f, 'statements').attributes.options.push({ label: 'I have read the rules', required: true }), /the form has the boxes .*I have read the rules/],
    'a box taken out': [f => field(f, 'statements').attributes.options.pop(), /the form has the boxes \["I made this myself","It is not AI-generated"\]/],
    'a box that may be left open': [f => { field(f, 'statements').attributes.options[2].required = false },
      /the field `statements` can be left empty in the form, and the script reads it as one that must be/],
  }
  for (const [name, [change, says]] of Object.entries(changes)) {
    const changed = copy(form)
    change(changed)
    const problems = contractProblems(changed, script)
    assert.ok(problems.some(problem => says.test(problem)), `${name}: expected ${says}, got ${JSON.stringify(problems)}`)
  }
})

test('a change on the script\'s side alone is found', () => {
  const changes = {
    'a heading renamed': [s => { s.FIELDS.name.label = 'Credit' }, /the field `name` has the label "Name to show with the picture" in the form and "Credit" in the script/],
    'a field added': [s => { s.FIELDS.email = { label: 'Your email', type: 'input', required: false } },
      /the script reads a field `email` \("Your email"\) that the form does not have/],
    'a field taken out': [s => delete s.FIELDS.link, /the form has a field `link` \("Link for your name"\) that the script does not read/],
    'the text box that was taken out put back': [s => { s.FIELDS.how = { label: NOT_ASKED_ANY_MORE[0], type: 'textarea', required: false } },
      /the script reads a field `how` \(".*"\) that the form does not have/],
    'two fields in the other order': [s => {
      const { name, link, ...rest } = s.FIELDS
      s.FIELDS = { link, name, ...rest }
    }, /the form has its fields in the order .*name, link.*, and the script reads them in the order link, name/],
    'a kind changed': [s => { s.FIELDS.link.type = 'textarea' }, /the field `link` is input in the form and textarea in the script/],
    'the card required': [s => { s.FIELDS.card.required = true }, /the field `card` can be left empty in the form, and the script reads it as one that must be/],
    'a licence reworded': [s => { s.LICENCES = { 'CC BY 4.0': 'CC-BY-4.0', [Object.keys(LICENCES)[1]]: 'Wingsearch-only' } }, /and the script takes \["CC BY 4\.0",/],
    'a licence taken out': [s => { s.LICENCES = { [Object.keys(LICENCES)[0]]: 'CC-BY-4.0' } }, /the form offers the licences/],
    'a box reworded': [s => { s.STATEMENTS[2] = 'I am 13 or over' }, /and the script looks for .*I am 13 or over/],
    'a box added': [s => s.STATEMENTS.push('I have read the rules'), /and the script looks for .*I have read the rules/],
  }
  for (const [name, [change, says]] of Object.entries(changes)) {
    const changed = { FIELDS: copy(FIELDS), LICENCES: copy(LICENCES), STATEMENTS: copy(STATEMENTS) }
    change(changed)
    const problems = contractProblems(form, changed)
    assert.ok(problems.some(problem => says.test(problem)), `${name}: expected ${says}, got ${JSON.stringify(problems)}`)
  }
})

// ---------------------------------------------------------------------------------------------
// 5. An issue as the form makes it

/** The address GitHub gives a file that was dragged into a text box of an issue. */
const UPLOADED = 'https://github.com/user-attachments/assets/1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed'

/** The answers of a complete submission, by the form's field ids. */
const COMPLETE = {
  bird: 'Acorn Woodpecker',
  card: '2',
  picture: `![acorn-woodpecker.png](${UPLOADED})`,
  name: 'Jane Example',
  link: 'https://example.org/jane',
  licence: Object.keys(LICENCES)[1],
  statements: [true, true, true],
}

const refuses = (work, says) => assert.throws(work, error => error instanceof Refusal && says.test(error.message), `expected a refusal that says ${says}`)

test('an issue as the form makes it is read by the script, field for field', () => {
  assert.deepEqual(parseIssueBody(issueText(form, COMPLETE)), {
    bird: 'Acorn Woodpecker', card: 2, pictures: [UPLOADED], name: 'Jane Example', link: 'https://example.org/jane', licence: 'Wingsearch-only', ticked: 3,
  })
  // What may be left empty is left empty: GitHub writes "_No response_" there.
  const least = issueText(form, { bird: 'Acorn Woodpecker', picture: COMPLETE.picture, name: 'Jane Example', licence: Object.keys(LICENCES)[0], statements: [true, true, true] })
  assert.equal(least.match(/^_No response_$/gm).length, 2)
  assert.deepEqual(parseIssueBody(least), { bird: 'Acorn Woodpecker', pictures: [UPLOADED], name: 'Jane Example', link: '', licence: 'CC-BY-4.0', ticked: 3 })
  // The headings of the text are the form's labels, in the form's order, and the script's.
  assert.deepEqual(least.match(/^### .*$/gm), Object.values(LABELS).map(label => `### ${label}`))
})

test('an issue without all three boxes, without a licence, or changed by hand is refused in words that can be quoted', () => {
  for (let open = 0; open < 3; open++) {
    const ticked = [true, true, true].map((tick, place) => place !== open)
    refuses(() => parseIssueBody(issueText(form, { ...COMPLETE, statements: ticked })), new RegExp(`^This box is not ticked: "${STATEMENTS[open]}"\\.`))
  }
  refuses(() => parseIssueBody(issueText(form, { ...COMPLETE, statements: [] })), /^These boxes are not ticked: "I made this myself", "It is not AI-generated", "I'm 13 or over"\./)
  refuses(() => parseIssueBody(issueText(form, { ...COMPLETE, licence: '' })), /^No licence is chosen\./)
  const text = issueText(form, COMPLETE)
  // By hand: a heading renamed or taken out, a box reworded, a licence typed in, two fields put the other way round, another text altogether.
  refuses(() => parseIssueBody(text.replace('### Name to show with the picture', '### Credit')), /has no heading "Name to show with the picture": it was not made with the form, or it was changed/)
  refuses(() => parseIssueBody(text.replace(/### Link for your name\n\n.*\n\n/, '')), /has no heading "Link for your name"/)
  refuses(() => parseIssueBody(text.replace('- [X] It is not AI-generated', '- [X] It is AI-generated')), /are not the form's 3, word for word: the text was changed/)
  refuses(() => parseIssueBody(text.replace(Object.keys(LICENCES)[1], 'All rights reserved')), /The licence is not one of the two the form offers: "All rights reserved"/)
  const parts = text.split(/(?=^### )/m)
  refuses(() => parseIssueBody([parts[1], parts[0], ...parts.slice(2)].join('')), /in another order than the form: it was changed/)
  refuses(() => parseIssueBody('Here is my picture of an Acorn Woodpecker. I made it myself, use it as you like.'), /has no heading "Which bird\?": it was not made with the form/)
  // A form with a field more makes a text with a heading more; the script would take it for part of the answer above it,
  // which is why the two are held to each other here and not left to the day an issue arrives.
  const more = copy(form)
  more.body.push({ type: 'input', id: 'email', attributes: { label: 'Your email' } })
  assert.match(issueText(more, { ...COMPLETE, email: 'jane@example.org' }), /### Your email\n\njane@example\.org\n$/)
})

// A PNG file of one plain colour, of the size and shape the form asks for.
function plainPng(width, height) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(12 + body.length)
    out.writeUInt32BE(body.length, 0)
    out.write(type, 4, 'latin1')
    body.copy(out, 8)
    out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc(height * (1 + width * 4), 255))), chunk('IEND', Buffer.alloc(0))])
}

test('the maintainer\'s check on three made-up issues: a complete one, one with a box left open, one changed by hand', async t => {
  // A copy of what the script reads of a checkout, with an empty pack, and the three issues beside it.
  const dir = mkdtempSync(join(tmpdir(), 'bird-art-form-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const data = join(dir, 'src', 'assets', 'data')
  mkdirSync(join(dir, PACK_DIR), { recursive: true })
  mkdirSync(data, { recursive: true })
  for (const file of ['master.json', 'hummingbirds.json', 'i18n']) cpSync(join(root, 'src', 'assets', 'data', file), join(data, file), { recursive: true })
  writeFileSync(join(dir, RECORD_FILE), JSON.stringify({ about: ABOUT, pictures: {} }, null, 2) + '\n')
  const picture = join(dir, 'acorn-woodpecker.png')
  const [width, height] = [LIMITS.minWidth, LIMITS.minHeight]
  writeFileSync(picture, plainPng(width, height))

  // No browser is started here (e2e/bird-art.spec.ts runs the command with one): the picture is
  // "decoded" by a stand-in that hands over a blue oval on a clear ground of the file's size.
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (((x + 0.5) / width - 0.5) ** 2 / 0.3 ** 2 + ((y + 0.5) / height - 0.45) ** 2 / 0.2 ** 2 <= 1) pixels.set([40, 90, 160, 255], (y * width + x) * 4)
    }
  }
  const open = async () => ({ sandboxed: true, decode: async () => ({ natural: { width, height }, width, height, data: pixels }), close: async () => {} })
  const check = async text => {
    const body = join(dir, 'issue.md')
    writeFileSync(body, text)
    const said = []
    const ended = await run(['check', picture, '--issue-body', body], { root: dir, out: line => said.push(line), open })
      .then(code => ({ code }), error => ({ error }))
    return { ...ended, said: said.join('\n') }
  }

  // 1. Complete: nothing fails, and row 10 says what the form said.
  const complete = await check(issueText(form, COMPLETE))
  assert.equal(complete.error, undefined, String(complete.error))
  assert.equal(complete.code, 0)
  assert.match(complete.said, /"acorn-woodpecker\.png" for card 2, Acorn Woodpecker \(Melanerpes formicivorus\), a bird card/)
  const row10 = /^10 {2}Licence and statements +(pass|FAIL|for the eye) +(.*)$/m.exec(complete.said)
  assert.deepEqual(row10?.slice(1), ['pass', 'Wingsearch-only; 3 boxes ticked; name "Jane Example" (12 characters); link "https://example.org/jane"; '
    + `picture in the issue "${UPLOADED}"`])
  assert.match(complete.said, /Nothing failed\./)
  assert.deepEqual(readdirSync(join(dir, PACK_DIR)), [], 'a check writes nothing')

  // 2. A box left open: refused before the picture is looked at, in a sentence for the issue.
  const open2 = await check(issueText(form, { ...COMPLETE, statements: [true, false, true] }))
  assert.ok(open2.error instanceof Refusal)
  assert.equal(open2.error.message, 'This box is not ticked: "It is not AI-generated". The picture can only be used when all 3 are.')
  assert.equal(open2.said, '')

  // 3. Changed by hand: a heading of the form is gone.
  const byHand = await check(issueText(form, COMPLETE).replace('### Licence\n\n', ''))
  assert.ok(byHand.error instanceof Refusal)
  assert.equal(byHand.error.message, 'The issue\'s text has no heading "Licence": it was not made with the form, or it was changed.')

  // And what is for the eye in the answers is said so: a card number that is not one, a
  // picture's box without a file, a second file.
  const notes = await check(issueText(form, { ...COMPLETE, card: 'the woodpecker one', picture: 'I will send it by email.' }))
  assert.equal(notes.code, 0)
  assert.match(notes.said, /^10 {2}Licence and statements +for the eye +.*no file uploaded under "Your picture"; the form's card number/m)
  assert.match(notes.said, /the form's card number, "the woodpecker one", is not a number and was not used; the form asks for one picture: see which file the issue means$/m)
  const two = await check(issueText(form, { ...COMPLETE, picture: `${COMPLETE.picture}\n![other](${UPLOADED.replace('1b9d', '2c8e')})` }))
  assert.match(two.said, /^10 .* for the eye +.*2 files uploaded under "Your picture"; .*see which file the issue means$/m)

  // An issue that still carries the heading the form no longer has, with a file under it, and
  // one written with the typographic apostrophe: each is the complete issue to the check.
  const old = issueText(form, COMPLETE).replace('### Name to show', `### ${NOT_ASKED_ANY_MORE[0]}\n\nOn paper.\n\n![more](${UPLOADED.replace('1b9d', '2c8e')})\n\n### Name to show`)
  const curly = issueText(form, COMPLETE).replaceAll('\'', '\u2019')
  assert.notEqual(curly, issueText(form, COMPLETE))
  for (const text of [old, curly]) {
    const same = await check(text)
    assert.equal(same.code, 0, String(same.error))
    assert.equal(same.said, complete.said)
  }
  assert.ok(existsSync(picture))
})
