// The "Bird art" issue form as a file: read, held to what GitHub documents for issue forms, and
// compared with what form.mjs reads from an issue's text.
//
// GitHub offers a form only once the file is on the default branch, and it is GitHub that says
// whether the file is a form. Nothing here asks GitHub: the rules below are the ones of four
// pages of GitHub's documentation, as they were read on 4 December 2026:
//
//   [S] Syntax for issue forms: the keys at the top of a form
//   [F] Syntax for GitHub's form schema: the kinds of field, their attributes and validations
//   [E] Common validation errors when creating issue forms
//   [T] Configuring issue templates for your repository: the form's name, the chooser
//
// Those pages call issue forms a public preview that may change, so a form that passes here may
// still be refused there; what GitHub does with a form it refuses was not read on them.
// test/bird-art-form.test.mjs runs all of this in `npm run test:data`.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Where the form is, from the top of the repository. */
export const FORM_FILE = join('.github', 'ISSUE_TEMPLATE', 'bird-art.yml')

// ---------------------------------------------------------------------------------------------
// Reading the file
//
// The repository has no YAML library, and the form does not need one: it is written in a small
// part of YAML, and this reader takes that part and refuses the rest with the line's number. What
// it takes is read the same way by every YAML reader, GitHub's among them:
//
//   - `key: value` lines and `- ` lists, nested by two or more spaces; lines of `#` comments;
//   - text in double quotes on one line, with \" and \\ as its only escapes, or in single quotes
//     with '' for a quote;
//   - `|` (or `|-`) for text of several lines;
//   - without quotes only `true`, `false`, a whole number, or a plain word such as `markdown`.
//
// What YAML would read as something else than the text it looks like is refused: `yes`, `no`,
// `on`, `off`, `null` and `~` without quotes, numbers that are not whole, dates, a colon or a `#`
// in text without quotes, text that goes on in the next line, `>` text, `[...]` and `{...}`,
// anchors, tags, tabs, a key written twice.

/** A fault in the form file, with the number of its line. */
export class FormFault extends Error {}

// What YAML 1.1 reads as a truth value or as nothing, in any of its spellings.
const NOT_TEXT = /^(?:y|yes|n|no|on|off|true|false|null|~)$/i
// Text that may stand without quotes: a word, or words, of plain letters and digits.
const PLAIN = /^[A-Za-z][A-Za-z0-9_-]*(?: [A-Za-z0-9_-]+)*$/
const KEY = /^([A-Za-z_][A-Za-z0-9_-]*):(?: (.*))?$/

/** The form file's content as a value: maps, lists, text, `true`, `false` and whole numbers. */
export function readYaml(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  if (lines.at(-1) === '') lines.pop()
  const fault = (index, what) => new FormFault(`line ${index + 1}: ${what}`)
  lines.forEach((line, index) => {
    if (/[\t\r]/.test(line)) throw fault(index, 'a tab or a stray line end; the file is indented with spaces')
    if (/ $/.test(line)) throw fault(index, 'a space at the end of the line')
  })
  const indentOf = line => line.length - line.trimStart().length
  let at = 0
  /** Moves to the next line that is neither empty nor a comment; says whether there is one. */
  const next = () => {
    while (at < lines.length && /^ *(#.*)?$/.test(lines[at])) at++
    return at < lines.length
  }

  function scalar(value, index) {
    if (value.startsWith('"')) {
      let out = ''
      for (let i = 1; i < value.length; i++) {
        const char = value[i]
        if (char === '"') {
          if (i !== value.length - 1) throw fault(index, 'something follows the closing quote')
          return out
        }
        if (char === '\\') {
          const escaped = value[++i]
          if (escaped !== '"' && escaped !== '\\') throw fault(index, `the escape \\${escaped ?? ''} is not read here; only \\" and \\\\ are`)
          out += escaped
        } else out += char
      }
      throw fault(index, 'text in double quotes that does not end on its line')
    }
    if (value.startsWith('\'')) {
      const body = /^'((?:[^']|'')*)'$/.exec(value)
      if (!body) throw fault(index, 'text in single quotes that does not end on its line, or with something after it')
      return body[1].replaceAll('\'\'', '\'')
    }
    if (value === 'true' || value === 'false') return value === 'true'
    if (/^(?:0|[1-9][0-9]*)$/.test(value)) return Number(value)
    if (NOT_TEXT.test(value)) throw fault(index, `${value} without quotes is not text to YAML; write it in quotes`)
    if (!PLAIN.test(value)) throw fault(index, `text that is more than plain words has to be in quotes: ${value}`)
    return value
  }

  /** Text of several lines under `key: |`: every line that is indented further than the key. */
  function block(header, index, keyIndent) {
    if (header !== '|' && header !== '|-') throw fault(index, `only | and |- are read for text of several lines, not ${header}`)
    const body = []
    let indent = null
    while (at < lines.length) {
      const line = lines[at]
      if (line === '') body.push('')
      else {
        if (indent === null) indent = indentOf(line)
        if (indentOf(line) < indent) break
        body.push(line.slice(indent))
      }
      at++
    }
    if (indent === null || indent <= keyIndent) throw fault(index, 'text of several lines has to be indented further than its key')
    while (body.at(-1) === '') body.pop()
    return body.join('\n') + (header === '|' ? '\n' : '')
  }

  /** What stands after `key:` or after `- `: a value on the same line, or what the next lines hold. */
  function value(rest, index, indent) {
    if (rest === undefined || rest === '') {
      if (!next() || indentOf(lines[at]) <= indent) throw fault(index, 'nothing is given here; a list or the keys under a key are indented further than it')
      return node(indentOf(lines[at]))
    }
    if (rest.startsWith('|') || rest.startsWith('>')) return block(rest, index, indent)
    return scalar(rest, index)
  }

  function node(indent) {
    return lines[at].slice(indent).startsWith('-') ? list(indent) : map(indent)
  }

  function map(indent) {
    const out = {}
    while (next() && indentOf(lines[at]) >= indent) {
      const index = at
      if (indentOf(lines[index]) > indent) throw fault(index, 'indented further than the lines it stands with')
      const entry = KEY.exec(lines[index].slice(indent))
      if (!entry) throw fault(index, 'not a line of the form `key: value`')
      const [, key, rest] = entry
      if (NOT_TEXT.test(key)) throw fault(index, `the key ${key} is not text to YAML (GitHub forbids such keys)`)
      if (Object.hasOwn(out, key)) throw fault(index, `the key ${key} is written twice`)
      at++
      out[key] = value(rest, index, indent)
    }
    return out
  }

  function list(indent) {
    const out = []
    while (next() && indentOf(lines[at]) >= indent) {
      const index = at
      if (indentOf(lines[index]) > indent) throw fault(index, 'indented further than the lines it stands with')
      const item = /^- (\S.*)$/.exec(lines[index].slice(indent))
      if (!item) throw fault(index, 'not an item of the list (`- ` and what it is, on one line)')
      if (KEY.test(item[1])) {
        // `- key: value` begins a map whose keys stand two columns further in: read it as one.
        lines[index] = ' '.repeat(indent + 2) + item[1]
        out.push(map(indent + 2))
      } else {
        at++
        if (item[1].startsWith('|') || item[1].startsWith('>')) throw fault(index, 'text of several lines as an item of a list is not read here')
        out.push(scalar(item[1], index))
      }
    }
    return out
  }

  if (!next()) throw new FormFault('the file is empty')
  if (indentOf(lines[at]) !== 0 || lines[at].startsWith('-')) throw fault(at, 'the file has to begin with a key at the start of a line')
  const form = map(0)
  if (next()) throw fault(at, 'could not be read as part of what stands above it')
  return form
}

/** The form as it is in a checkout. */
export const readForm = root => readYaml(readFileSync(join(root, FORM_FILE), 'utf8'))

/**
 * What is wrong with a config.yml beside the form, in sentences. The folder has none; one that is
 * added must leave an issue without a form possible. It is read with the reader above, which
 * takes a part of YAML only: GitHub's own example of such a file has `url: https://...` without
 * quotes, which is ordinary YAML and is refused here. That says nothing of what GitHub makes of
 * the file, so the sentence says whose reader stopped and how the file is written for it.
 */
export function configProblems(text) {
  let config
  try {
    config = readYaml(text)
  } catch (fault) {
    if (!(fault instanceof FormFault)) throw fault
    return [`config.yml could not be read here (${fault.message}). That is this repository's reader, not GitHub's: it takes a small part of YAML, `
      + 'in which every text that is more than plain words stands in double quotes (url: "https://example.org/"). Written that way, the file can be checked.']
  }
  // [T] With `blank_issues_enabled: false`, people without write access "will only see the configured templates".
  return config.blank_issues_enabled === false
    ? ['config.yml switches off issues without a form (blank_issues_enabled: false); such an issue must stay possible']
    : []
}

// ---------------------------------------------------------------------------------------------
// What GitHub documents

// [S] "All issue form configuration files must begin with name, description, and body key-value pairs."
const TOP = { name: true, description: true, body: true, assignees: false, labels: false, title: false, type: false, projects: false }

// [F] The attributes of each kind of field (true: required) and the kind of value each takes.
const ATTRIBUTES = {
  markdown: { value: [true, 'text'] },
  textarea: { label: [true, 'text'], description: [false, 'text'], placeholder: [false, 'text'], value: [false, 'text'], render: [false, 'text'] },
  input: { label: [true, 'text'], description: [false, 'text'], placeholder: [false, 'text'], value: [false, 'text'] },
  dropdown: {
    label: [true, 'text'], description: [false, 'text'], multiple: [false, 'truth'], options: [true, 'list'], default: [false, 'number'],
  },
  checkboxes: { label: [true, 'text'], description: [false, 'text'], options: [true, 'list'] },
  upload: { label: [true, 'text'], description: [false, 'text'] },
}

// [F] The validations of each kind of field.
const VALIDATIONS = {
  markdown: {},
  textarea: { required: 'truth', min_length: 'number' },
  input: { required: 'truth', min_length: 'number' },
  dropdown: { required: 'truth' },
  checkboxes: { required: 'truth' },
  upload: { required: 'truth', accept: 'text' },
}

// [F] "Supported file types and size limits" of an upload field.
const UPLOADS = ['.zip', '.gz', '.tar.gz', '.pdf', '.docx', '.xlsx', '.pptx', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp',
  '.mp4', '.mov', '.webm', '.json', '.py', '.js', '.ts', '.log', '.txt', '.csv']

const isMap = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isText = value => typeof value === 'string' && value.trim() !== ''
const IS = {
  text: isText,
  truth: value => typeof value === 'boolean',
  number: value => Number.isInteger(value) && value >= 0,
  list: value => Array.isArray(value) && value.length > 0,
}
const A = { text: 'text that is not empty', truth: 'true or false', number: 'a whole number', list: 'a list that is not empty' }

/**
 * [E] "Labels are too similar": GitHub makes a reference of a label with Rails' `parameterize`,
 * and two labels that give the same reference clash. This is that method as far as it matters
 * for labels in Latin letters: accents off, small letters, everything else a dash.
 */
export const reference = label => label.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')

/**
 * Everything in a form that GitHub's documentation says it refuses, as sentences; an empty list
 * means the form holds to the three pages named at the top of this file.
 */
export function schemaProblems(form) {
  const problems = []
  const say = text => problems.push(text)
  if (!isMap(form)) return ['the form is not a set of keys']

  for (const key of Object.keys(form)) if (!Object.hasOwn(TOP, key)) say(`\`${key}\` is not a key of a form [S]`)
  for (const [key, required] of Object.entries(TOP)) if (required && !Object.hasOwn(form, key)) say(`the required key \`${key}\` is missing [S][E]`)
  for (const key of ['name', 'description', 'title', 'type']) {
    if (Object.hasOwn(form, key) && !isText(form[key])) say(`\`${key}\` must be text that is not empty [E]`)
  }
  // [T] "The name field must be more than 3 characters. If it's not, the template won't be shown when creating an issue."
  if (isText(form.name) && [...form.name.trim()].length <= 3) say('`name` must be more than 3 characters, or the form is not shown [T]')
  for (const key of ['labels', 'assignees', 'projects']) {
    if (!Object.hasOwn(form, key)) continue
    const items = Array.isArray(form[key]) ? form[key] : [form[key]]
    if (!items.length || !items.every(isText)) say(`\`${key}\` must be a list of texts, or one text with commas [S]`)
  }
  if (!Object.hasOwn(form, 'body')) return problems
  if (!Array.isArray(form.body) || !form.body.length) return [...problems, 'body cannot be empty [E]']
  if (form.body.every(element => isMap(element) && element.type === 'markdown')) say('body must contain at least one field that is not markdown [E]')

  const ids = new Map()
  // The label of every field that takes an answer, and of every box, with where it stands.
  const labels = []
  form.body.forEach((element, index) => {
    const at = `body[${index}]`
    if (!isMap(element)) return say(`${at} is not a set of keys`)
    for (const key of Object.keys(element)) {
      if (!['type', 'id', 'attributes', 'validations'].includes(key)) say(`${at}: \`${key}\` is not a permitted key [E]`)
    }
    const { type } = element
    if (!Object.hasOwn(element, 'type')) return say(`${at}: the required key \`type\` is missing [E]`)
    if (!Object.hasOwn(ATTRIBUTES, type)) return say(`${at}: \`${type}\` is not a kind of field [E]`)

    if (Object.hasOwn(element, 'id')) {
      const { id } = element
      if (type === 'markdown') say(`${at}: markdown takes no id [F]`)
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) say(`${at}: an id can only hold letters, digits, - and _ [E]`)
      else if (ids.has(id)) say(`${at}: ids must be unique, and \`${id}\` is also the id of body[${ids.get(id)}] [E]`)
      else ids.set(id, index)
    }

    const { attributes } = element
    if (!isMap(attributes)) return say(`${at}: the required key \`attributes\` is missing or holds no keys [F]`)
    const known = ATTRIBUTES[type]
    for (const [key, value] of Object.entries(attributes)) {
      if (!Object.hasOwn(known, key)) say(`${at}: \`${key}\` is not an attribute of ${type} [E]`)
      else if (!IS[known[key][1]](value)) say(`${at}: \`${key}\` must be ${A[known[key][1]]} [E]`)
    }
    for (const [key, [required]] of Object.entries(known)) {
      if (required && !Object.hasOwn(attributes, key)) say(`${at}: the required attribute \`${key}\` is missing [E]`)
    }
    if (type !== 'markdown' && isText(attributes.label)) {
      labels.push({ at, label: attributes.label, id: element.id })
      if (['input', 'textarea'].includes(type) && /password/i.test(attributes.label)) say(`${at}: the label holds a forbidden word, "password" [E]`)
    }

    const { options } = attributes
    if (type === 'dropdown' && Array.isArray(options)) {
      if (!options.every(option => typeof option === 'string')) say(`${at}: every option must be text; put true, yes and numbers in quotes [E]`)
      else {
        if (new Set(options).size !== options.length) say(`${at}: the options must be unique [E]`)
        if (options.some(option => option.trim().toLowerCase() === 'none')) say(`${at}: "None" is a reserved word and cannot be an option [E]`)
        if (Object.hasOwn(attributes, 'default') && options.some(option => ['none', 'n/a'].includes(option.trim().toLowerCase()))) {
          say(`${at}: with a default, "None" and "n/a" cannot be options [F]`)
        }
      }
      if (Number.isInteger(attributes.default) && !(attributes.default >= 0 && attributes.default < options.length)) {
        say(`${at}: the default is not the place of an option [F]`)
      }
    }
    if (type === 'checkboxes' && Array.isArray(options)) {
      options.forEach((option, place) => {
        const box = `${at}.options[${place}]`
        if (!isMap(option)) return say(`${box} is not a box with a label [F]`)
        for (const key of Object.keys(option)) if (!['label', 'required'].includes(key)) say(`${box}: \`${key}\` is not a key of a box [F]`)
        if (!isText(option.label)) return say(`${box}: the label must be text that is not empty [F]`)
        if (Object.hasOwn(option, 'required') && typeof option.required !== 'boolean') say(`${box}: \`required\` must be true or false [F]`)
        labels.push({ at: box, label: option.label, box: true })
      })
    }

    if (!Object.hasOwn(element, 'validations')) return
    if (!isMap(element.validations)) return say(`${at}: \`validations\` holds no keys [F]`)
    for (const [key, value] of Object.entries(element.validations)) {
      const kind = VALIDATIONS[type][key]
      if (!kind) say(`${at}: \`${key}\` is not a validation of ${type} [F]`)
      else if (!IS[kind](value)) say(`${at}: the validation \`${key}\` must be ${A[kind]} [F]`)
    }
    const { accept } = element.validations
    if (type === 'upload' && isText(accept)) {
      for (const kind of accept.split(',').map(part => part.trim())) {
        if (!UPLOADS.includes(kind)) say(`${at}: \`accept\` names ${kind}, which is not a kind of file an upload field takes [F]`)
      }
    }
  })

  // [E] "Body must have unique labels", "Labels are too similar", "Checkboxes must have unique
  // labels": GitHub makes a reference for every field (its id, or its label where it has none)
  // and for every box (its label), and no two of them may be the same.
  const references = labels.map(({ at, label, id }) => ({ at, label, own: id !== undefined, is: id ?? reference(label) }))
  references.forEach((one, place) => {
    const other = references.slice(0, place).find(earlier => earlier.is === one.is)
    // Two fields with one id are said above, where the ids are read.
    if (other && !(one.own && other.own)) {
      say(`${one.at}: the label "${one.label}" is ${one.label === other.label ? 'also' : 'too similar to'} the label of ${other.at} ("${other.label}") [E]`)
    }
  })
  return problems
}

// ---------------------------------------------------------------------------------------------
// The form and the script that reads its issues

/** The fields of a form that take an answer, as form.mjs describes its own: by id, in the form's order. */
export function fieldsOf(form) {
  return Object.fromEntries((form.body ?? []).filter(element => element.type !== 'markdown').map((element, place) => [
    element.id ?? `(the field without an id, ${place + 1})`,
    {
      label: element.attributes?.label,
      type: element.type,
      // A set of boxes is required when every box is.
      required: element.type === 'checkboxes'
        ? (element.attributes?.options ?? []).every(option => option.required === true)
        : element.validations?.required === true,
    },
  ]))
}

/**
 * Where the form and the script that reads its issues differ, as sentences; an empty list means
 * they are one contract. `script` is what form.mjs exports: FIELDS, LICENCES and STATEMENTS.
 */
export function contractProblems(form, { FIELDS, LICENCES, STATEMENTS }) {
  const problems = []
  const say = text => problems.push(text)
  const inForm = fieldsOf(form)
  for (const [id, field] of Object.entries(inForm)) {
    if (!Object.hasOwn(FIELDS, id)) say(`the form has a field \`${id}\` ("${field.label}") that the script does not read`)
  }
  for (const [id, field] of Object.entries(FIELDS)) {
    const other = inForm[id]
    if (!other) {
      say(`the script reads a field \`${id}\` ("${field.label}") that the form does not have`)
      continue
    }
    if (other.label !== field.label) say(`the field \`${id}\` has the label "${other.label}" in the form and "${field.label}" in the script`)
    if (other.type !== field.type) say(`the field \`${id}\` is ${other.type} in the form and ${field.type} in the script`)
    if (other.required !== field.required) {
      say(`the field \`${id}\` ${other.required ? 'must be filled in' : 'can be left empty'} in the form, and the script reads it as one that ${field.required ? 'must be' : 'can be left empty'}`)
    }
  }
  const [mine, theirs] = [Object.keys(inForm).filter(id => Object.hasOwn(FIELDS, id)), Object.keys(FIELDS).filter(id => Object.hasOwn(inForm, id))]
  if (mine.join() !== theirs.join()) say(`the form has its fields in the order ${mine.join(', ')}, and the script reads them in the order ${theirs.join(', ')}`)

  const byId = Object.fromEntries((form.body ?? []).filter(element => element.id).map(element => [element.id, element]))
  const offered = byId.licence?.attributes?.options ?? []
  if (JSON.stringify(offered) !== JSON.stringify(Object.keys(LICENCES))) {
    say(`the form offers the licences ${JSON.stringify(offered)}, and the script takes ${JSON.stringify(Object.keys(LICENCES))}`)
  }
  const boxes = (byId.statements?.attributes?.options ?? []).map(option => option?.label)
  if (JSON.stringify(boxes) !== JSON.stringify(STATEMENTS)) {
    say(`the form has the boxes ${JSON.stringify(boxes)}, and the script looks for ${JSON.stringify(STATEMENTS)}`)
  }
  return problems
}

/** What GitHub writes for a field that was left empty. */
const NO_ANSWER = '_No response_'

/**
 * The text of an issue that the form makes, as far as GitHub's page [S] says how: "their
 * responses for each input are converted to markdown and added to the body of an issue". Each
 * field's label is a heading, with the answer under it; a set of boxes is a list of `- [X]` and
 * `- [ ]` lines. `answers` is by field id: text, or for a set of boxes the list of which are ticked.
 * (Not compared with a real issue: see README.md, "What it does not see".)
 */
export function issueText(form, answers = {}) {
  return form.body.filter(element => element.type !== 'markdown').map(element => {
    const answer = answers[element.id]
    const body = element.type === 'checkboxes'
      ? element.attributes.options.map((option, place) => `- [${answer?.[place] ? 'X' : ' '}] ${option.label}`).join('\n')
      : answer || NO_ANSWER
    return `### ${element.attributes.label}\n\n${body}\n`
  }).join('\n')
}
