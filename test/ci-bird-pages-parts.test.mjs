// The job `bird-pages` of the workflow (.github/workflows/ci.yml) runs test/bird-side.test.mjs as parts,
// side by side: a matrix of one key, `part`. The tests of that file that run a script are dealt over the
// parts by their kind. The part `others` runs every such test but the test of the planted faults, and
// each part `faults-k-of-n` runs that test on share k of n of the script's list of faults
// (scripts/bird-side/test_check.py --part k/n). The tests that run no script run in every part.
//
// A part is a name, and names that do not agree fail quietly: with a share missing from the list its
// faults are planted nowhere, a test that names a part the matrix has not runs nowhere, a part whose
// name the file does not know runs nothing, and every job is green. This holds the workflow, the test
// file and the script to running every check once a run:
//
// 1. The matrix. The job that runs the file by itself has a matrix of the one key `part`, whose list
//    stands on one line: `others` once and `faults-k-of-n` for every k from 1 to n, with one n, nothing
//    else and nothing twice. The number of shares stands there and nowhere else. A red part does not
//    cancel the others (`fail-fast: false`), and nothing takes a part out or holds one back (`include`,
//    `exclude`, `max-parallel`).
// 2. The variable. The step that runs the file hands it its part, `BIRD_SIDE_PART: ${{ matrix.part }}`,
//    and the variable stands nowhere else in the workflow. The step has no `timeout-minutes` of its
//    own: the job's limit is the one the guide gives, and a step's would cancel the check sooner.
// 3. The file. One line of it reads the variable. Every test that runs a script names its kind of part
//    in its first line, `if (leftTo(t, '<kind>')) return`, and no other test names one; the kinds are
//    `others` and `faults`, each a kind of part the matrix has, and the test of the planted faults is
//    the one that names `faults`.
// 4. The file, run. With a stand-in for Python that writes down what it is asked to run and answers
//    nothing, the file is started once for every part of the matrix and once with nothing set: a test
//    that ran its script fails on the empty answer, and one that is left to another part says so. Each
//    test that runs a script runs in the parts of its kind and in no other, and with nothing set every
//    one runs. Given a part of neither form the file is red by a message that names the value, and has
//    started no script.
// 5. The shares. By the script's own answers (`--list`, and `--list --part k/n`): every fault of the
//    list is in exactly one share of n, for the workflow's n and for others, a share is every n-th
//    fault from the k-th, in the list's order, and no fault stands twice in the list. A `--part` that
//    is not k/n with 1 <= k <= n is refused, with `--list` and without.
// 6. The deploy needs the job by its name, so it waits for every part. And CLAUDE.md says "the job's
//    limit of" in one place, whatever number or word follows (ci-bird-pages.test.mjs counts a number
//    in figures only).
//
// That the job runs the file once, as `node --test test/bird-side.test.mjs`, has no `if` and no
// `continue-on-error`, and has its limit on the job itself is held by ci-bird-pages.test.mjs.
//
// The workflow follows a fixed layout (two-space indents, jobs under `jobs:`, steps as `- ` items six
// spaces in), so a small line reader is enough, as in ci-workflow.test.mjs. A key of the strategy or
// of the matrix is read as YAML may write it, plain or in quotes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const FILE = '.github/workflows/ci.yml'
const TESTS = 'test/bird-side.test.mjs'
const HERE = 'scripts/bird-side'
const SCRIPT = 'test_check.py'
const GUIDE = 'CLAUDE.md'
const VARIABLE = 'BIRD_SIDE_PART'
const KEY = 'part'
const FROM_THE_MATRIX = `\${{ matrix.${KEY} }}`
// The two kinds of part, and the name of a share: `faults-2-of-3` is the second of three.
const OTHERS = 'others'
const FAULTS = 'faults'
const SHARE = /^faults-([1-9]\d*)-of-([1-9]\d*)$/
// The one line of the file that reads the variable, and the first line of a test that runs a script.
const READS = `const PART = process.env.${VARIABLE}`
const LEFT_TO = /^ {2}if \(leftTo\(t, '([\w-]+)'\)\) return$/
const root = new URL('..', import.meta.url).pathname
const python = process.env.PYTHON || 'python3'
const hasPython = spawnSync(python, ['--version']).status === 0
const literal = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const indentOf = line => line.match(/^ */)[0].length
// A key as YAML may write it, plain or in quotes and with or without a space before its colon, with
// what stands after it on its line (without a comment behind it).
const entry = line => {
  const found = line.match(/^ *(?:([\w-]+)|"([\w-]+)"|'([\w-]+)')\s*:(?:\s+(.*?))?\s*$/)
  return found && [found[1] ?? found[2] ?? found[3], (found[4] ?? '').replace(/\s+#.*$/, '')]
}
const keyOf = (line, indent) => (indentOf(line) === indent ? entry(line)?.[0] : undefined)

/** The jobs of a workflow by name: what each needs, its strategy and its matrix, and its steps as texts. */
function jobsOf(text) {
  const lines = text.split('\n').filter(line => line.trim() && !/^\s*#/.test(line))
  const jobs = {}
  let name = null
  for (const line of lines.slice(lines.findIndex(line => /^jobs:\s*$/.test(line)) + 1)) {
    if (indentOf(line) === 0) break
    const job = line.match(/^ {2}([\w-]+):\s*$/)
    if (job) jobs[name = job[1]] = []
    else if (name) jobs[name].push(line)
  }
  return Object.fromEntries(Object.entries(jobs).map(([job, own]) => {
    // The lines under a key of the job, up to the next line that is no further in than the key.
    const under = (key, indent) => {
      const at = own.findIndex(line => keyOf(line, indent) === key)
      if (at < 0) return null
      const end = own.findIndex((line, i) => i > at && indentOf(line) <= indent)
      return own.slice(at + 1, end < 0 ? own.length : end)
    }
    const keys = (below, indent) => Object.fromEntries((below ?? []).filter(line => indentOf(line) === indent).map(entry).filter(Boolean))
    const needs = own.map(line => (indentOf(line) === 4 ? entry(line) : null)).find(found => found?.[0] === 'needs')?.[1]
    const steps = []
    for (const line of under('steps', 4) ?? []) {
      if (/^ {6}- /.test(line)) steps.push(line)
      else if (steps.length) steps[steps.length - 1] += '\n' + line
    }
    const strategy = under('strategy', 4)
    return [job, {
      needs: needs === undefined ? [] : needs ? needs.replace(/^\[|\]$/g, '').split(',').map(item => item.trim()).filter(Boolean)
        : under('needs', 4).map(line => line.trim().replace(/^- /, '')),
      // The keys of the strategy with what stands on their lines, or null without a strategy; and the
      // keys of its matrix the same way.
      strategy: strategy && keys(strategy, 6),
      matrix: keys(under('matrix', 6), 8),
      steps,
      // The job without its steps: its own keys, an `env:` of the job among them.
      own: own.slice(0, Math.max(0, own.findIndex(line => keyOf(line, 4) === 'steps'))).join('\n'),
    }]
  }))
}

// A key of the step itself (`- run:` or, further down, `  run:`).
const key = (step, name) => step.match(new RegExp(`^ {6}(?:- | {2})${name}:\\s*(.+?)\\s*$`, 'm'))?.[1]
// What a step runs: its lines from `run:` on, without those that only print.
const commands = step => {
  const lines = step.split('\n')
  const at = lines.findIndex(line => /^ {6}(?:- | {2})run:/.test(line))
  return at < 0 ? '' : lines.slice(at).filter(line => !/^\s*echo\b/.test(line)).join('\n')
}
// What a step sets under its `env:`, a variable a line.
const envOf = step => {
  const lines = step.split('\n')
  const at = lines.findIndex(line => /^ {8}env:\s*$/.test(line))
  if (at < 0) return {}
  const end = lines.findIndex((line, i) => i > at && indentOf(line) <= 8)
  return Object.fromEntries(lines.slice(at + 1, end < 0 ? lines.length : end).filter(line => indentOf(line) === 10).map(entry).filter(Boolean))
}
// A list written on one line, `[a, b]`, as its items; undefined for anything else.
const listed = value => value?.match(/^\[(.*)\]$/)?.[1].split(',').map(item => item.trim().replace(/^(['"])(.*)\1$/, '$2')).filter(Boolean)
const names = text => text.split('\n').filter(line => line.includes(VARIABLE)).length

/** The job that runs the file by itself and its one step that does, or a sentence on why there is none. */
function runner(jobs) {
  const naming = Object.keys(jobs).filter(job => jobs[job].steps.some(step => commands(step).includes(TESTS)))
  if (naming.length !== 1) return { none: `one job runs ${TESTS} by itself, and its parts are the ones meant: here it is ${naming.length ? naming.join(' and ') : 'none'}` }
  const [name] = naming
  const runs = jobs[name].steps.filter(step => commands(step).includes(TESTS))
  if (runs.length !== 1) return { none: `"${name}" must run ${TESTS} in one step, which is handed its part, and here ${runs.length} steps run it` }
  return { name, job: jobs[name], step: runs[0] }
}

/** The parts of the workflow's matrix as its list names them; an empty list where there is none to read. */
const partsOf = text => {
  const { job } = runner(jobsOf(text))
  return listed(job?.matrix[KEY]) ?? []
}

/** What is wrong with a list of parts; an empty list when nothing is. */
function listProblems(name, parts) {
  const of = `the parts of "${name}"`
  const unknown = parts.filter(part => part !== OTHERS && !SHARE.test(part))
  const twice = parts.filter((part, i) => parts.indexOf(part) !== i)
  const shares = parts.filter(part => SHARE.test(part)).map(part => part.match(SHARE).slice(1).map(Number))
  const totals = [...new Set(shares.map(([, total]) => total))]
  if (unknown.length)
    return [`${of} are "${OTHERS}" and "${FAULTS}-k-of-n", and the list names "${unknown.join('" and "')}": ${TESTS} is red for a part it does not know`]
  if (twice.length) return [`${of} must each be named once, and the list names "${twice.join('" and "')}" twice: the same checks would run in two jobs`]
  if (!parts.includes(OTHERS))
    return [`${of} must name "${OTHERS}": without it the tests that run a script, but for the test of the planted faults, run in no part`]
  if (!shares.length) return [`${of} must name the shares of the planted faults, "${FAULTS}-1-of-n" to "${FAULTS}-n-of-n": without them no part plants a fault`]
  if (totals.length !== 1)
    return [`the shares of the planted faults must all be of one number of shares, and the list of "${name}" names shares of ${totals.join(' and of ')}: shares of two numbers plant some faults twice and others never`]
  const [total] = totals
  const past = shares.filter(([share]) => share > total).map(([share]) => `${FAULTS}-${share}-of-${total}`)
  if (past.length) return [`a share of ${total} is 1 to ${total}, and the list of "${name}" names "${past.join('" and "')}": the script refuses it`]
  const missing = Array.from({ length: total }, (_, i) => i + 1).filter(share => !shares.some(([named]) => named === share)).map(share => `${FAULTS}-${share}-of-${total}`)
  if (missing.length)
    return [`the shares of "${name}" must be ${FAULTS}-1-of-${total} to ${FAULTS}-${total}-of-${total} with none left out, and here "${missing.join('" and "')}" is not named: its faults would be planted in no part`]
  return []
}

/** The tests of the file, each as its text from `test(` on. */
const testsOf = file => file.split(/^(?=test\()/m).filter(part => part.startsWith('test('))
const runsAScript = part => /^test\('[^\n]*', needsPython, /.test(part)
const titleOf = part => part.match(/^test\('(.*)', (?:needsPython, )?(?:async )?\(?\w*\)? => \{$/m)?.[1] ?? part.split('\n')[0]

/** What is wrong with the file as far as the parts go; an empty list when nothing is. `parts` is the workflow's list, or null where that list is itself not in order. */
function fileProblems(file, parts) {
  const found = []
  const reading = file.split('\n').filter(line => !/^\s*\/\//.test(line) && line.includes(VARIABLE))
  if (reading.length !== 1 || reading[0] !== READS)
    found.push(`one line of ${TESTS} reads ${VARIABLE}, word for word "${READS}", and here ${reading.length === 1 ? `it is "${reading[0]}"` : `${reading.length} lines name it`}: a second reading can take a part for another, or an unknown one for none`)
  const kinds = parts && [...new Set(parts.map(part => (SHARE.test(part) ? FAULTS : part)))]
  const named = []
  for (const part of testsOf(file)) {
    const title = titleOf(part)
    const uses = part.split(/\bleftTo\(/).length - 1
    if (!runsAScript(part)) {
      if (uses) found.push(`"${title}" runs no script and names a part: only a test that runs a script is left to a part, and the others run in every part`)
      continue
    }
    const [head, first] = part.split('\n')
    const kind = first?.match(LEFT_TO)?.[1]
    const plants = part.includes(`run('${SCRIPT}'`)
    if (kind === undefined || uses !== 1 || !/, needsPython, t => \{$/.test(head))
      found.push(`"${title}" runs a script and must name its kind of part once, in its first line, as "if (leftTo(t, '<kind>')) return": a test that names none runs in every part`)
    else if (kind !== OTHERS && kind !== FAULTS || kinds && !kinds.includes(kind))
      found.push(`"${title}" names the kind of part "${kind}", and the parts ${kinds ? `of the workflow are of the kinds "${kinds.join('" and "')}"` : `are of the kinds "${OTHERS}" and "${FAULTS}"`}: the test would run in no part`)
    else if (plants && kind !== FAULTS)
      found.push(`"${title}" is the test of the planted faults (it runs ${SCRIPT}) and must name the kind "${FAULTS}", and it names "${kind}": the shares would plant nothing, and one part all of it`)
    else if (!plants && kind === FAULTS)
      found.push(`"${title}" names the kind "${FAULTS}" and is not the test of the planted faults (it does not run ${SCRIPT}): it would run once in every share`)
    else named.push(kind)
  }
  // Each kind of part has a test: a part without one would run no script and be green.
  if (!found.length)
    for (const kind of kinds ?? [OTHERS, FAULTS])
      if (!named.includes(kind)) found.push(`no test of ${TESTS} names the kind of part "${kind}": such a part would run no script and be green`)
  return found
}

/** What is wrong with the parts of the job, in the workflow, the test file and the guide; an empty list when nothing is. */
function problems(text, file, guide) {
  const jobs = jobsOf(text)
  const { none, name, job, step } = runner(jobs)
  if (none) return [none]
  const found = []

  // 1. The matrix.
  const parts = listed(job.matrix[KEY])
  const before = found.length
  if (!job.strategy) found.push(`"${name}" must have a "strategy" with a matrix of parts, and it has none: the job would run ${TESTS} whole, as one job`)
  else {
    if (job.strategy['fail-fast'] !== 'false')
      found.push(`"${name}" must have "fail-fast: false", or the first red part cancels the others and one run does not show every failing check`)
    if ('max-parallel' in job.strategy) found.push(`"${name}" must have no "max-parallel": the parts are there to run side by side`)
    for (const other of Object.keys(job.matrix).filter(other => other !== KEY))
      found.push(other === 'include' || other === 'exclude'
        ? `the matrix of "${name}" must have no "${other}": the parts are the list of "${KEY}" and nothing else, and a part that is taken out or put in beside the list is not held by this check`
        : `the matrix of "${name}" must have the key "${KEY}" and no other, and it has "${other}": a second key multiplies the parts, and each check would run more than once`)
    if (!parts) found.push(`the matrix of "${name}" must have the key "${KEY}" with its list on one line, as "${KEY}: [${OTHERS}, ${FAULTS}-1-of-n, …]"`)
    else found.push(...listProblems(name, parts))
  }
  const inOrder = found.length === before

  // 2. The variable.
  const env = envOf(step)
  if (env[VARIABLE] !== FROM_THE_MATRIX)
    found.push(`the step of "${name}" that runs the file must set ${VARIABLE} to ${FROM_THE_MATRIX} under its "env"${VARIABLE in env ? `, and it sets it to "${env[VARIABLE]}"` : ', and it does not set it'}: without its part the file runs whole in every job of the matrix, and with a fixed one every job runs the same part`)
  const above = text.split(/^jobs:\s*$/m)[0].split('\n').filter(line => !/^\s*#/.test(line)).join('\n')
  const elsewhere = [
    ...(names(above) ? ['for the whole workflow'] : []),
    ...Object.entries(jobs).flatMap(([other, { own, steps }]) => [
      ...(names(own) ? [`on the job "${other}"`] : []),
      ...steps.filter(one => one !== step && names(one)).map(one => `on a step of "${other}" (${key(one, 'name') ?? key(one, 'run')})`),
    ]),
    ...(names(step) > (VARIABLE in env ? 1 : 0) ? ['a second time on the step that runs the file'] : []),
  ]
  if (elsewhere.length)
    found.push(`${VARIABLE} must be set on the step that runs the file and nowhere else, and here it also stands ${elsewhere.join(' and ')}: a part that is set twice is not the matrix's alone`)
  if (key(step, 'timeout-minutes') !== undefined)
    found.push(`the step of "${name}" that runs the file must have no "timeout-minutes" of its own: the job's limit is the one ${GUIDE} gives, and a step's would cancel the check sooner`)

  // 3. The file.
  found.push(...fileProblems(file, inOrder ? parts : null))

  // 6. The deploy, and the guide's one place for the limit.
  const deploys = Object.keys(jobs).filter(other => jobs[other].steps.some(one => (key(one, 'uses') || '').startsWith('actions/deploy-pages@')))
  if (!deploys.length) found.push('no job deploys with actions/deploy-pages: if the site is published another way, this check has to follow it')
  for (const deploy of deploys)
    if (!jobs[deploy].needs.includes(name)) found.push(`"${deploy}" must need "${name}", by that name: it then waits for every part of the matrix`)
  const said = saysTheLimit(guide)
  if (said !== 1)
    found.push(`${GUIDE} must say "the job's limit of" in one place, whatever follows, and here it says it in ${said || 'none'}: the words are for the limit of "${name}", which is the limit of each of its parts`)
  return found
}

// In how many places a guide says the words. A sentence may be broken over two lines there. The guide is
// long and the planted faults below ask about the same text many times, so the last answer is kept.
let asked = null
const saysTheLimit = guide => {
  if (asked?.guide !== guide) asked = { guide, places: (guide.replace(/\s+/g, ' ').match(/the job['’]s limit of/gi) ?? []).length }
  return asked.places
}

const workflow = readFileSync(FILE, 'utf8')
const file = readFileSync(TESTS, 'utf8')
const guide = readFileSync(GUIDE, 'utf8')

test('the checks of the bird pages run as parts that are the whole file: a matrix of one key, a part handed to the step, and a test for each kind of part', () => {
  assert.deepEqual(problems(workflow, file, guide), [])
})

test('the check on the parts finds what it is there for', () => {
  // Each change is made to the workflow, the file or the guide as it is, and must be found, alone.
  const changed = (text, from, to) => {
    const next = text.replace(from, to)
    assert.ok(next !== text, `nothing to change: ${from}`)
    return next
  }
  const one = (found, pattern) => {
    assert.equal(found.length, 1, `${pattern}:\n${found.join('\n')}`)
    assert.match(found[0], pattern)
  }
  const inWorkflow = (from, to) => problems(changed(workflow, from, to), file, guide)
  const inFile = (from, to) => problems(workflow, changed(file, from, to), guide)

  // The list of parts as the workflow has it, and the workflow with another list. The changes below
  // are made from the list's own number of shares, so they hold for more shares and for fewer.
  const parts = partsOf(workflow)
  const shares = parts.filter(part => part !== OTHERS)
  const count = shares.length
  const share = (k, n = count) => `${FAULTS}-${k}-of-${n}`
  const whole = n => [OTHERS, ...Array.from({ length: n }, (_, i) => share(i + 1, n))]
  const list = /^( {8}part: )\[.*\]$/m
  const withList = next => inWorkflow(list, `$1[${next.join(', ')}]`)
  assert.deepEqual(parts, whole(count), 'the list as the workflow has it')

  // A share left out, the first and the last; a share twice, and "others" twice; a share past the end.
  if (count > 1) {
    one(withList(parts.filter(part => part !== share(1))), new RegExp(`with none left out, and here "${share(1)}" is not named`))
    one(withList(parts.filter(part => part !== share(count))), new RegExp(`with none left out, and here "${share(count)}" is not named`))
  }
  one(withList([...parts, share(count)]), new RegExp(`names "${share(count)}" twice`))
  one(withList([OTHERS, ...parts]), /names "others" twice/)
  one(withList([...parts, share(count + 1)]), new RegExp(`a share of ${count} is 1 to ${count}, and the list of "bird-pages" names "${share(count + 1)}"`))
  // Shares of two numbers: the last share is one of a longer list.
  if (count > 1)
    one(withList([...parts.slice(0, -1), share(count, count + 1), share(count + 1, count + 1)]), new RegExp(`names shares of ${count} and of ${count + 1}`))
  // "others" gone; no share at all; a name that is no part, and a share that is none.
  one(withList(shares), /must name "others"/)
  one(withList([OTHERS]), /must name the shares of the planted faults/)
  one(withList([...parts, 'maps']), /the list names "maps"/)
  one(withList([...parts, `${FAULTS}-0-of-${count}`]), new RegExp(`the list names "${FAULTS}-0-of-${count}"`))
  one(withList([...parts, FAULTS]), /the list names "faults"/)
  // One share more and one fewer are whole lists again, and nothing else has to change: the number of
  // shares stands in the list alone. So is one share, and a list whose names stand in quotes.
  assert.deepEqual(withList(whole(count + 1)), [])
  assert.deepEqual(withList(whole(1)), [])
  if (count > 1) assert.deepEqual(withList(whole(count - 1)), [])
  assert.deepEqual(withList(parts.map(part => `'${part}'`)), [])
  // The list written another way than on one line, and the matrix on its own line.
  one(inWorkflow(list, `$1\n${parts.map(part => `          - ${part}`).join('\n')}`), /with its list on one line/)
  one(inWorkflow(/^ {6}matrix:\n {8}part: (\[.*\])$/m, '      matrix: { part: $1 }'), /with its list on one line/)

  // A second key in the matrix; a part taken out of it or put in beside the list.
  const more = line => inWorkflow(list, `$&\n${line}`)
  one(more('        os: [ubuntu-latest, windows-latest]'), /must have the key "part" and no other, and it has "os"/)
  one(more(`        exclude:\n          - part: ${share(1)}`), /must have no "exclude"/)
  one(more(`        include:\n          - part: ${share(count + 1, count + 1)}`), /must have no "include"/)
  one(more(`        "exclude":\n          - part: ${OTHERS}`), /must have no "exclude"/)

  // A red part that cancels the others; parts that wait for each other; no matrix at all.
  const own = /^( {2}bird-pages:\n(?:.*\n)*?)( {4}strategy:\n(?: {6,}.*\n)+)/m
  const failFast = /^( {2}bird-pages:\n(?:.*\n)*? {6}fail-fast: )false$/m
  one(inWorkflow(failFast, '$1true'), /must have "fail-fast: false"/)
  one(inWorkflow(/^( {2}bird-pages:\n(?:.*\n)*?) {6}fail-fast: false\n/m, '$1'), /must have "fail-fast: false"/)
  assert.deepEqual(inWorkflow(failFast, '$1false  # every part to its end'), [])
  assert.deepEqual(inWorkflow(/^( {2}bird-pages:\n(?:.*\n)*? {6})fail-fast(: false)$/m, '$1"fail-fast"$2'), [])
  one(inWorkflow(/^( {2}bird-pages:\n(?:.*\n)*? {4}strategy:\n)/m, '$1      max-parallel: 1\n'), /must have no "max-parallel"/)
  one(inWorkflow(own, '$1'), /must have a "strategy" with a matrix of parts, and it has none/)

  // The variable: not set on the step, set there to a fixed word, and set in a second place: on the
  // job, for the whole workflow, on another step. A limit of the step's own.
  const step = workflow.match(/^ {6}- name: .*\n {8}run: node --test test\/bird-side\.test\.mjs\n(?: {8,}.*\n)*/m)[0]
  const variable = `        env:\n          ${VARIABLE}: ${FROM_THE_MATRIX}\n`
  assert.ok(step.includes(variable), 'the step sets the variable')
  one(inWorkflow(step, step.replace(variable, '')), /must set BIRD_SIDE_PART to \$\{\{ matrix\.part \}\} under its "env", and it does not set it/)
  one(inWorkflow(step, step.replace(FROM_THE_MATRIX, OTHERS)), /must set BIRD_SIDE_PART to \$\{\{ matrix\.part \}\} under its "env", and it sets it to "others"/)
  one(inWorkflow(step, step.replace(FROM_THE_MATRIX, '${{ matrix.parts }}')), /and it sets it to "\$\{\{ matrix\.parts \}\}"/)
  one(inWorkflow(/^( {2}bird-pages:\n)/m, `$1    env:\n      ${VARIABLE}: ${share(1)}\n`), /nowhere else, and here it also stands on the job "bird-pages"/)
  one(inWorkflow(/^(jobs:\n)/m, `env:\n  ${VARIABLE}: ${OTHERS}\n\n$1`), /nowhere else, and here it also stands for the whole workflow/)
  one(inWorkflow(/^( {6}- name: Lint\n {8}run: npm run lint\n)/m, `$1        env:\n          ${VARIABLE}: ${OTHERS}\n`), /nowhere else, and here it also stands on a step of "build" \(Lint\)/)
  one(inWorkflow(step, step.replace('run: node', `run: ${VARIABLE}=${OTHERS} node`)), /nowhere else, and here it also stands a second time on the step that runs the file/)
  one(inWorkflow(step, `${step}        timeout-minutes: 30\n`), /must have no "timeout-minutes" of its own/)
  // The step in two, the part handed to the one that does not run the file: two things are wrong then.
  const inTwo = inWorkflow(step, step.replace(/\n {8}env:/, '\n\n      - name: The part\n        run: echo "$BIRD_SIDE_PART"\n        env:'))
  assert.equal(inTwo.length, 2, inTwo.join('\n'))
  assert.match(inTwo[0], /and it does not set it/)
  assert.match(inTwo[1], /nowhere else, and here it also stands on a step of "bird-pages" \(The part\)/)

  // The file: a test that runs a script and names no part; one that names a part the matrix has not;
  // the test of the faults left to the other kind, and another test left to the shares; a test that
  // runs no script and names a part; the variable read in a second line, and read another way.
  const first = file.match(/^ {2}if \(leftTo\(t, 'others'\)\) return\n/m)?.[0]
  assert.ok(first, 'a test of the file names the kind "others"')
  one(inFile(first, ''), /runs a script and must name its kind of part once, in its first line/)
  one(inFile(first, first.replace(OTHERS, 'maps')), /names the kind of part "maps", and the parts of the workflow are of the kinds "others" and "faults"/)
  one(inFile(first, first.replace(OTHERS, FAULTS)), /names the kind "faults" and is not the test of the planted faults/)
  one(inFile("if (leftTo(t, 'faults')) return", "if (leftTo(t, 'others')) return"), /is the test of the planted faults \(it runs test_check\.py\) and must name the kind "faults", and it names "others"/)
  one(inFile(first, `${first}  if (leftTo(t, 'faults')) return\n`), /must name its kind of part once/)
  one(inFile(/^(test\('[^\n]*', (?:async )?\(\) => \{\n)/m, `$1  if (leftTo(t, 'others')) return\n`), /runs no script and names a part/)
  one(inFile(READS, `${READS}\nconst AGAIN = process.env.${VARIABLE}`), /one line of test\/bird-side\.test\.mjs reads BIRD_SIDE_PART, .* and here 2 lines name it/)
  one(inFile(READS, `${READS} || 'others'`), /one line of test\/bird-side\.test\.mjs reads BIRD_SIDE_PART, .* and here it is "/)
  // A kind of part that the matrix has and no test names: the file without the tests of that kind.
  const without = kind => testsOf(file).filter(part => runsAScript(part) && part.split('\n')[1]?.match(LEFT_TO)?.[1] === kind)
    .reduce((text, part) => changed(text, part, ''), file)
  one(problems(workflow, without(OTHERS), guide), /no test of test\/bird-side\.test\.mjs names the kind of part "others"/)
  one(problems(workflow, without(FAULTS), guide), /no test of test\/bird-side\.test\.mjs names the kind of part "faults"/)

  // The deploy without the job; the guide's words for the limit a second time, with a word where the
  // number stands, and not at all.
  const needs = workflow.match(/^ {2}deploy:\n(?: .*\n)*? {4}(needs: \[.*\])$/m)[1]
  one(inWorkflow(needs, needs.replace(/bird-pages, |, bird-pages/, '')), /"deploy" must need "bird-pages", by that name/)
  one(problems(workflow, file, `${guide}\nElsewhere the job’s limit of sixty minutes is said again.\n`), /in one place, whatever follows, and here it says it in 2/)
  one(problems(workflow, file, changed(guide, /the\s+job's\s+limit\s+of/, 'the limit of')), /in one place, whatever follows, and here it says it in none/)
  // The file run with another, and by two jobs: which parts are meant is then not for this check to say.
  one(inWorkflow(/^( {6})(- name: Lint)$/m, `$1- name: The same again\n$1  run: node --test ${TESTS}\n\n$1$2`), /here it is build and bird-pages/)
  one(inWorkflow(step, `${step}\n      - name: Once more\n        run: node --test ${TESTS}\n`), /in one step, which is handed its part, and here 2 steps run it/)
})

/** Runs a program to its end, never longer than `limit` ms: its exit code and what it printed. */
const ended = (program, args, options = {}, limit = 120_000) => new Promise(resolve => {
  const child = spawn(program, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], ...options })
  let out = ''
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', data => { out += data })
  const timer = setTimeout(() => child.kill('SIGKILL'), limit)
  child.on('error', error => { clearTimeout(timer); resolve({ status: null, out: String(error) }) })
  child.on('close', (status, signal) => { clearTimeout(timer); resolve({ status, signal, out }) })
})
/** The answers of some tasks, of which at most `limit` are at work at once. */
const atMost = async (limit, tasks) => {
  const answers = new Array(tasks.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (next < tasks.length) {
      const at = next++
      answers[at] = await tasks[at]()
    }
  }))
  return answers
}

// The file is started here as the job starts it, once for each part and once with nothing set, with a
// stand-in for Python: a program that writes down what it was asked to run and answers nothing. A test
// of the file that ran its script then fails on the empty answer ("not ok"), and a test that is left to
// another part says so ("ok ... # SKIP"); nothing of the real scripts runs, so this takes seconds. Only
// the tests that run a script are started (--test-name-pattern). The child gets an environment of its
// own, without what this run has: a `node --test` that is started from inside a test with the runner's
// own variables ends with 0 and prints nothing, though its file threw.
test('run as a part, the file starts the scripts of that part’s kind and of no other; with nothing set it starts them all; given a part it does not know it is red before a script starts', async () => {
  const parts = partsOf(workflow)
  assert.ok(parts.length, 'the workflow names no part to run the file as')
  const running = testsOf(file).filter(runsAScript)
  const titles = running.map(titleOf)
  const kindOf = Object.fromEntries(running.map(part => [titleOf(part), part.split('\n')[1]?.match(LEFT_TO)?.[1]]))
  const scriptsOf = Object.fromEntries(running.map(part => [titleOf(part), [...part.matchAll(/\brun\('([\w.-]+)'/g)].map(found => found[1])]))
  assert.ok(running.length >= 4, `${running.length} tests of the file run a script`)
  const folder = mkdtempSync(join(tmpdir(), 'bird-pages-parts-'))
  try {
    const as = async (part, at) => {
      const calls = join(folder, `calls-${at}`)
      const standIn = join(folder, `python-${at}`)
      writeFileSync(standIn, `#!/bin/sh\nprintf '%s\\n' "$*" >> '${calls}'\n`, { mode: 0o755 })
      const run = await ended(process.execPath, ['--test', '--test-reporter=tap', ...titles.map(title => `--test-name-pattern=^${literal(title)}$`), TESTS],
        { env: { PATH: process.env.PATH, PYTHON: standIn, ...(part === undefined ? {} : { [VARIABLE]: part }) } })
      // The scripts the stand-in was asked to run, each as its name and what followed it.
      const started = (existsSync(calls) ? readFileSync(calls, 'utf8').split('\n') : []).filter(line => line.includes(`${HERE}/`)).map(line => line.split(`${HERE}/`)[1])
      const state = Object.fromEntries(titles.map(title => {
        const line = run.out.match(new RegExp(`^(not ok|ok) \\d+ - ${literal(title)}( # SKIP .*)?$`, 'm'))
        return [title, !line ? 'not reported' : line[2] ? 'left to another part' : line[1] === 'not ok' ? 'ran' : 'passed without its script']
      }))
      return { ...run, started, state }
    }
    const unknown = ['other', 'Others', `${FAULTS}-0-of-3`, `${FAULTS}-4-of-3`, `${FAULTS}-1-of-0`, `${FAULTS}-1`, '']
    const runs = await atMost(4, [undefined, ...parts, ...unknown].map((part, at) => () => as(part, at)))

    // With nothing set every test that runs a script ran; as a part, the tests of its kind and no other.
    for (const [at, part] of [undefined, ...parts].entries()) {
      const { state, started, out } = runs[at]
      const kind = part === undefined ? null : SHARE.test(part) ? FAULTS : part
      const where = part === undefined ? 'with no part set' : `as the part ${part}`
      for (const title of titles)
        assert.equal(state[title], !kind || kindOf[title] === kind ? 'ran' : 'left to another part', `${where}: "${title}"\n${out}`)
      const due = titles.filter(title => !kind || kindOf[title] === kind)
      for (const title of due)
        assert.ok(scriptsOf[title].some(script => started.some(call => call.split(' ')[0] === script)), `${where}: "${title}" started none of its scripts (${started.join('; ') || 'none was started'})`)
      const mine = new Set(due.flatMap(title => scriptsOf[title]))
      assert.deepEqual(started.filter(call => !mine.has(call.split(' ')[0])), [], `${where}: a script of a test that is left to another part was started`)
      // The share goes to the script as the part names it, and the whole run names none.
      const planting = started.filter(call => call.split(' ')[0] === SCRIPT && !call.includes('--list'))
      const [, share, total] = part?.match(SHARE) ?? []
      if (kind === FAULTS) assert.deepEqual(planting, [`${SCRIPT} --part ${share}/${total}`], where)
      else if (!kind) assert.deepEqual(planting, [SCRIPT], where)
    }
    // Each test that runs a script runs in a part, and only in parts of one kind: "others" is one part.
    for (const title of titles) {
      const ranIn = parts.filter((part, at) => runs[at + 1].state[title] === 'ran')
      assert.deepEqual(ranIn, parts.filter(part => (SHARE.test(part) ? FAULTS : part) === kindOf[title]), `the parts in which "${title}" ran`)
      assert.ok(ranIn.length >= 1, `"${title}" ran in no part`)
    }

    // A part of neither form: red, by a message that names the value, and no script was started.
    for (const [at, value] of unknown.entries()) {
      const { status, out, started, state } = runs[1 + parts.length + at]
      assert.equal(status, 1, `given the part "${value}" the file must end red:\n${out}`)
      assert.match(out, new RegExp(`Error: .*"${literal(value)}"`), `given the part "${value}" the file must say so`)
      assert.deepEqual(started, [], `given the part "${value}" the file started a script`)
      assert.deepEqual([...new Set(Object.values(state))], ['not reported'], `given the part "${value}" no test of the file runs`)
    }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

// The script's own answers. On a machine without Python the test is skipped and says so; in the workflow it never is.
test('the script deals its list of faults into shares that hold every fault once, in the list’s order, and refuses a share that is none', { skip: !hasPython && !process.env.CI && `needs ${python}` }, async () => {
  const list = (...more) => ended(python, ['-I', '-B', `${HERE}/${SCRIPT}`, ...more], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }, 60_000)
  const linesOf = out => out.split('\n').filter(Boolean)
  const whole = await list('--list')
  assert.equal(whole.status, 0, whole.out)
  const faults = linesOf(whole.out)
  assert.ok(faults.length >= 35, `the list has ${faults.length} faults`)
  assert.equal(new Set(faults).size, faults.length, 'a fault stands twice in the list: a share is told by its lines')

  // The workflow's number of shares, and others: one share is the whole list, and with 5 and with 7
  // the last share is shorter than the first.
  const workflows = partsOf(workflow).map(part => part.match(SHARE)?.[2]).filter(Boolean).map(Number)
  const totals = [...new Set([...workflows, 1, 2, 5, 7])]
  const asked = totals.flatMap(total => Array.from({ length: total }, (_, i) => [i + 1, total]))
  // What is no share, with the list asked for and, once, without: the option written another way must not be
  // read as no option, which would plant the whole list.
  const refused = [['--list', '--part', '0/3'], ['--list', '--part', '4/3'], ['--list', '--part', 'x'], ['--list', '--part=1/3'], ['--part', '4/3']]
  const answers = await atMost(4, [...asked.map(([share, total]) => () => list('--list', '--part', `${share}/${total}`)), ...refused.map(more => () => list(...more))])
  for (const total of totals) {
    const dealt = asked.map(([share, of], at) => [share, of, answers[at]]).filter(([, of]) => of === total)
    for (const [share, , { status, out }] of dealt) assert.equal(status, 0, `--list --part ${share}/${total}:\n${out}`)
    // Every fault in exactly one share, and nothing in a share that is not in the list.
    const shares = dealt.map(([, , { out }]) => linesOf(out))
    for (const fault of faults)
      assert.equal(shares.filter(share => share.includes(fault)).length, 1, `in how many of ${total} shares the fault stands: ${fault}`)
    assert.equal(shares.flat().length, faults.length, `the ${total} shares together have as many faults as the list`)
    // A share is every n-th fault from its own number on: the list's order, and what the test of the
    // faults in ${TESTS} reckons a share by.
    for (const [share, , { out }] of dealt)
      assert.deepEqual(linesOf(out), faults.filter((_, i) => i % total === share - 1), `share ${share} of ${total}`)
  }
  // What is no share is refused before anything is listed or planted, with exit code 2 and a sentence.
  for (const [at, more] of refused.entries()) {
    const { status, out } = answers[asked.length + at]
    assert.equal(status, 2, `${more.join(' ')} must be refused:\n${out.slice(0, 600)}`)
    assert.match(out, /--part/, more.join(' '))
    assert.ok(!faults.some(fault => out.includes(fault)), `${more.join(' ')} listed or planted a fault`)
  }
})
