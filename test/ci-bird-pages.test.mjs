// The checks of the part about the bird that run Python (test/bird-side.test.mjs: the pages against
// their record, the faults planted for that check, the way in, the measure of a map's pixels) run in a
// job of their own, `bird-pages` (.github/workflows/ci.yml), beside the build job and the browser
// tests. They read every page of the part, so they take longer with every bird that gets one, and
// the build job is the one the browser tests wait for.
//
// The step of the data checks still runs that file with all the others, and tells it with a variable,
// BIRD_SIDE_RECORD, to leave its Python tests to the other job. A variable that switches tests off
// fails quietly: set in one place too many, the tests run nowhere and every job is green. This holds
// the workflow and the test file, read as text, to running those tests once a run, in a job the
// deploy waits for:
//
// 1. One job runs the file by itself, in a step whose whole command is
//    `node --test test/bird-side.test.mjs`.
// 2. The variable is set in one place of the workflow, on the step that runs `npm run test:data`
//    (the step of the job of point 7), to the one value the test file knows. So it is not set for
//    the job of point 1, on its step, on the job or for the whole workflow.
// 3. That job is red when a test is, and has run its tests when it is green: no
//    `continue-on-error` and no `if` on the job or on the step.
// 4. The deploy needs that job. (That the deploy's own `if` cannot let it run after a job it needs
//    has failed is held by ci-browser-shards.test.mjs.)
// 5. The test file reads the variable in one line, skips for that one value, and gives the skip to
//    exactly its tests that run Python; nothing else under test/ or scripts/bird-side reads it.
// 6. That job has a limit of its own, `timeout-minutes` on the job itself, of LIMIT minutes, and
//    CLAUDE.md says "the job's limit of N minutes" in one place, with the workflow's number. A run
//    that reaches the limit is cancelled, and the job takes longer with every bird: the limit is a
//    number that was reckoned, and what the guide says of it has to be true of the workflow.
// 7. The data checks have a job of their own as well, `data-checks`, beside the build job: one job
//    runs `npm run test:data`, that one, in one step whose whole command it is. They were a step
//    of the build job until December 2026 and most of its time, and the browser tests need that
//    job, and not this one. Like the job of point 1 it is red when a check is and has run its checks when it is
//    green (no `continue-on-error` and no `if` on the job or on the step), it has
//    `timeout-minutes` on the job itself, and the deploy needs it: a site with a red data check
//    is not published.
//
// The workflow follows a fixed layout (two-space indents, jobs under `jobs:`, steps as `- ` items
// six spaces in), so a small line reader is enough, as in ci-workflow.test.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const FILE = '.github/workflows/ci.yml'
const TESTS = 'test/bird-side.test.mjs'
const COMMAND = `node --test ${TESTS}`
const VARIABLE = 'BIRD_SIDE_RECORD'
const VALUE = 'in-its-own-job'
const DATA = 'npm run test:data'
// The job of the data checks, which runs that command.
const CHECKS = 'data-checks'
const GUIDE = 'CLAUDE.md'
// The limit of the job that runs the file, in minutes. A new limit is changed in three places: the
// workflow's job, the guide's sentence ("the job's limit of N minutes") and here.
const LIMIT = 60

const indentOf = line => line.match(/^ */)[0].length

/** The jobs of a workflow by name: what each needs, the keys of the job itself, and its steps as texts. */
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
    const under = (key, indent) => {
      const at = own.findIndex(line => new RegExp(`^ {${indent}}${key}:`).test(line))
      if (at < 0) return []
      const end = own.findIndex((line, i) => i > at && indentOf(line) <= indent)
      return own.slice(at + 1, end < 0 ? own.length : end)
    }
    const value = key => own.find(line => new RegExp(`^ {4}${key}:`).test(line))?.replace(/^ {4}[\w-]+:\s*/, '')
    const needs = value('needs')
    const steps = []
    for (const line of under('steps', 4)) {
      if (/^ {6}- /.test(line)) steps.push(line)
      else if (steps.length) steps[steps.length - 1] += '\n' + line
    }
    return [job, {
      needs: needs === undefined ? [] : needs ? needs.replace(/^\[|\]$/g, '').split(',').map(item => item.trim()).filter(Boolean)
        : under('needs', 4).map(line => line.trim().replace(/^- /, '')),
      if: value('if'),
      continueOnError: value('continue-on-error'),
      limit: value('timeout-minutes'),
      steps,
      // The job without its steps: its own keys, an `env:` of the job among them.
      own: own.slice(0, Math.max(0, own.findIndex(line => /^ {4}steps:/.test(line)))).join('\n'),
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
const stopsOnError = value => (value ?? 'false').replace(/\s+#.*$/, '') === 'false'
const sets = text => new RegExp(`\\b${VARIABLE}\\b`).test(text)

/** What is wrong with the workflow as far as the part's own job goes; an empty list when nothing is. */
function problems(text) {
  const jobs = jobsOf(text)
  const found = []
  // 1. The job that runs the file by itself.
  const naming = Object.keys(jobs).filter(job => jobs[job].steps.some(step => commands(step).includes(TESTS)))
  if (naming.length !== 1) return [`one job runs ${TESTS} by itself, and here it is ${naming.length ? naming.join(' and ') : 'none'}`]
  const [name] = naming
  const job = jobs[name]
  const runs = job.steps.filter(step => commands(step).includes(TESTS))
  if (runs.length !== 1 || key(runs[0], 'run') !== COMMAND)
    found.push(`"${name}" must run the file once, as "${COMMAND}" and nothing else on that line`)

  // 2. The variable: on the step of the data checks, with the value the file knows, and nowhere else.
  const above = text.split(/^jobs:\s*$/m)[0].split('\n').filter(line => !/^\s*#/.test(line)).join('\n')
  if (sets(above)) found.push(`${VARIABLE} must not be set for the whole workflow: "${name}" would skip the tests it is there to run`)
  if (sets(job.own) || job.steps.some(sets))
    found.push(`"${name}" must not set ${VARIABLE}: it would skip the tests it is there to run, and no other job runs them`)
  const others = Object.keys(jobs).filter(other => other !== name)
  const setting = others.flatMap(other => [
    ...(sets(jobs[other].own) ? [`the job "${other}"`] : []),
    ...jobs[other].steps.filter(sets).map(step => `a step of "${other}" (${key(step, 'name') ?? key(step, 'run')})`),
  ])
  const data = Object.keys(jobs).flatMap(other => jobs[other].steps.filter(step => key(step, 'run') === DATA).map(step => [other, step]))
  if (data.length !== 1) found.push(`one step runs "${DATA}", and here ${data.length} do`)
  else {
    const [builder, step] = data[0]
    const where = `a step of "${builder}" (${key(step, 'name') ?? key(step, 'run')})`
    if (!new RegExp(`^ {8}env:\\n {10}${VARIABLE}: ${VALUE}$`, 'm').test(step))
      found.push(`the step that runs "${DATA}" must set ${VARIABLE} to ${VALUE}: without it "${builder}" runs the tests of "${name}" a second time, and with another value too`)
    if (setting.some(place => place !== where))
      found.push(`${VARIABLE} must be set on the step that runs "${DATA}" and nowhere else, and here it is also set on ${setting.filter(place => place !== where).join(' and ')}`)
  }

  // 3. A red job is red, and a green one has run its tests.
  if (!stopsOnError(job.continueOnError)) found.push(`"${name}" must not have "continue-on-error": a failed check would count as passed, and the deploy would run`)
  if (job.if !== undefined) found.push(`"${name}" must not have an "if": where it does not run, the tests it holds run nowhere`)
  for (const step of runs) {
    if (!stopsOnError(key(step, 'continue-on-error'))) found.push('the step that runs the file must not have "continue-on-error": a failed check would be green')
    if (key(step, 'if')) found.push('the step that runs the file must not have an "if": a job whose tests are skipped is green and has run nothing')
  }

  // 4. The deploy.
  const deploys = Object.keys(jobs).filter(other => jobs[other].steps.some(step => (key(step, 'uses') || '').startsWith('actions/deploy-pages@')))
  if (!deploys.length) found.push('no job deploys with actions/deploy-pages: if the site is published another way, this check has to follow it')
  for (const deploy of deploys)
    if (!jobs[deploy].needs.includes(name)) found.push(`"${deploy}" must need "${name}"`)
  return found
}

const workflow = readFileSync(FILE, 'utf8')

test('the checks of the part about the bird run once a run, in a job of their own that the deploy needs', () => {
  assert.deepEqual(problems(workflow), [])
})

test('the test file leaves its Python tests to that job for one value of one variable, and for nothing else', () => {
  const file = readFileSync(TESTS, 'utf8')
  // One line reads the variable, and it compares it with the value the workflow sets.
  const reading = file.split('\n').filter(line => !/^\s*\/\//.test(line) && line.includes(VARIABLE))
  assert.deepEqual(reading, [`const ELSEWHERE = process.env.${VARIABLE} === '${VALUE}'`])
  // The skip stands in the one option the tests that run Python share, and nowhere else.
  assert.equal(file.split('ELSEWHERE').length - 1, 2, 'ELSEWHERE is read once')
  assert.match(file, /^const needsPython = \{ skip: ELSEWHERE \? '[^']+' : !hasPython && !process\.env\.CI && `needs \$\{python\}` \}$/m)
  // Every test that runs a script has that option, and no test has it that runs none.
  const tests = file.split(/^(?=test\()/m).filter(part => part.startsWith('test('))
  const running = tests.filter(part => /\brun\('/.test(part))
  assert.ok(running.length >= 4, `${running.length} tests run a script`)
  for (const part of tests)
    assert.equal(/^test\('[^\n]*', needsPython, /.test(part), running.includes(part), part.split('\n')[0])
  // Nothing else reads the variable: no other test, and none of the part's scripts.
  for (const folder of ['test', 'scripts/bird-side'])
    for (const name of readdirSync(folder).filter(name => /\.(mjs|py)$/.test(name) && `${folder}/${name}` !== TESTS && `${folder}/${name}` !== 'test/ci-bird-pages.test.mjs'))
      assert.ok(!readFileSync(`${folder}/${name}`, 'utf8').includes(VARIABLE), `${folder}/${name} names ${VARIABLE}`)
})

test('the check on the part’s own job finds what it is there for', () => {
  // Each change is made to the workflow as it is, and must be found, alone.
  const changed = (from, to) => {
    const text = workflow.replace(from, to)
    assert.ok(text !== workflow, `nothing to change: ${from}`)
    return problems(text)
  }
  const one = (from, to, pattern) => {
    const found = changed(from, to)
    assert.equal(found.length, 1, `${from} -> ${to}:\n${found.join('\n')}`)
    assert.match(found[0], pattern)
  }
  const step = name => workflow.match(new RegExp(`^ {6}- name: ${name}\\n(?: {8,}.*\\n)+\\n?`, 'm'))[0]
  const under = (text, line) => text.replace('\n', `\n        ${line}\n`)
  const own = workflow.match(/^ {6}- name: .*\n {8}run: node --test test\/bird-side\.test\.mjs\n/m)[0]
  const data = step('Data checks')
  const variable = `        env:\n          ${VARIABLE}: ${VALUE}\n`
  assert.ok(data.includes(variable), 'the data step sets the variable')

  // The job gone, or its step; the file run with another, in a command that cannot fail, or in two jobs.
  one(own, '', /here it is none/)
  one(/^ {2}bird-pages:\n(?: {4,}.*\n|\n)+?(?= {2}[\w-]+:\n| {2}#)/m, '', /here it is none/)
  one(COMMAND, `${COMMAND} || true`, /must run the file once, as/)
  one(COMMAND, `${COMMAND} test/plates.test.mjs`, /must run the file once, as/)
  one(COMMAND, `node --test --test-name-pattern=record ${TESTS}`, /must run the file once, as/)
  one(/^( {6})(- name: Lint)$/m, `$1- name: The same again\n$1  run: ${COMMAND}\n\n$1$2`, /here it is build and bird-pages/)

  // The variable where it switches the tests off for good: for the workflow, for the job, on its step.
  one(/^(jobs:\n)/m, `env:\n  ${VARIABLE}: ${VALUE}\n\n$1`, /must not be set for the whole workflow/)
  one(/^( {2}bird-pages:\n)/m, `$1    env:\n      ${VARIABLE}: ${VALUE}\n`, /"bird-pages" must not set/)
  one(own, own + variable, /"bird-pages" must not set/)
  // Not set on the data step, or to a value the file does not know: the tests then run in both jobs.
  one(data, data.replace(variable, ''), /must set BIRD_SIDE_RECORD to in-its-own-job/)
  one(data, data.replace(`${VARIABLE}: ${VALUE}`, `${VARIABLE}: elsewhere`), /must set BIRD_SIDE_RECORD to in-its-own-job/)
  // Set a second time, on a step that runs something else.
  one(/^( {6}- name: Lint\n {8}run: npm run lint\n)/m, `$1${variable}`, /and nowhere else/)
  // The data tests run a second time elsewhere, without the variable.
  one(own, `${own}\n      - name: The data tests again\n        run: ${DATA}\n`, /here 2 do/)

  // A red job that counts as passed, and a green one that has run nothing.
  one(/^( {2}bird-pages:\n)/m, '$1    continue-on-error: true\n', /"bird-pages" must not have "continue-on-error"/)
  one(/^( {2}bird-pages:\n)/m, "$1    if: github.event_name == 'pull_request'\n", /"bird-pages" must not have an "if"/)
  one(own, under(own, 'continue-on-error: true'), /the step that runs the file must not have "continue-on-error"/)
  one(own, under(own, "if: github.ref == 'refs/heads/master'"), /the step that runs the file must not have an "if"/)
  assert.deepEqual(changed(own, under(own, 'continue-on-error: false')), [])

  // The deploy: without the job a page that does not hold to its record is published.
  const needs = workflow.match(/^ {2}deploy:\n(?: .*\n)*? {4}(needs: \[.*\])$/m)[1]
  assert.match(needs, /\bbird-pages\b/)
  one(needs, needs.replace(/bird-pages, |, bird-pages/, ''), /"deploy" must need "bird-pages"/)
  one('uses: actions/deploy-pages@v4', 'run: npx gh-pages -d dist/wingsearch', /no job deploys with actions\/deploy-pages/)
})

/** What is wrong with the limit of the part's own job, in the workflow and in the guide; an empty list when nothing is. */
function limitProblems(text, guide) {
  const jobs = jobsOf(text)
  const found = []
  // Which job it is, is point 1's to say.
  const naming = Object.keys(jobs).filter(job => jobs[job].steps.some(step => commands(step).includes(TESTS)))
  if (naming.length !== 1) return [`one job runs ${TESTS} by itself, and its limit is the one meant: here it is ${naming.length ? naming.join(' and ') : 'none'}`]
  const [name] = naming
  const job = jobs[name]

  // 6a. The limit is the job's own, and it is the number this test names.
  const limit = job.limit?.replace(/\s+#.*$/, '')
  if (limit === undefined)
    found.push(job.steps.some(step => key(step, 'timeout-minutes'))
      ? `"${name}" must have "timeout-minutes" on the job itself, and here only a step has one: a step's limit is not the job's, which is the one the guide gives`
      : `"${name}" must have "timeout-minutes" on the job itself: without one a run that hangs is cancelled only after GitHub's six hours`)
  else if (limit !== String(LIMIT))
    found.push(`"${name}" has "timeout-minutes: ${limit}", and its limit is ${LIMIT} minutes: a new limit is changed in three places, ${FILE}, ${GUIDE} and this test`)

  // 6b. The guide says it once, with the workflow's number. A sentence may be broken over two lines there,
  // and may begin with these words.
  const said = [...guide.replace(/\s+/g, ' ').matchAll(/the job['’]s limit of (\d+) minutes/gi)].map(match => match[1])
  if (said.length !== 1)
    found.push(`${GUIDE} must say "the job's limit of N minutes" in one place, and here it says it in ${said.length || 'none'}${said.length ? ` (of ${said.join(' and of ')} minutes)` : ''}: the words are for the limit of "${name}" and for no other`)
  // The guide waits for the workflow: a workflow with another number, or with none, has its own line above.
  else if (limit === String(LIMIT) && said[0] !== limit)
    found.push(`${GUIDE} says "the job's limit of ${said[0]} minutes", and ${FILE} gives "${name}" ${limit}`)
  return found
}

const guide = readFileSync(GUIDE, 'utf8')

test('the job of the part about the bird has its limit on the job itself, and the guide gives that number in one place', () => {
  assert.deepEqual(limitProblems(workflow, guide), [])
})

test('the check on the job’s limit finds what it is there for', () => {
  // Each change is made to the workflow or to the guide as it is, and must be found, alone.
  const changed = (text, from, to) => {
    const next = text.replace(from, to)
    assert.ok(next !== text, `nothing to change: ${from}`)
    return next
  }
  const one = (found, pattern) => {
    assert.equal(found.length, 1, found.join('\n'))
    assert.match(found[0], pattern)
  }
  const other = LIMIT - 20
  const number = /^( {2}bird-pages:\n(?: {4}.*\n)*? {4}timeout-minutes: )\d+$/m
  const line = /^( {2}bird-pages:\n(?: {4}.*\n)*?) {4}timeout-minutes: \d+\n/m
  const sentence = /(the\s+job's\s+limit\s+of\s+)\d+(\s+minutes)/
  const own = workflow.match(/^ {6}- name: .*\n {8}run: node --test test\/bird-side\.test\.mjs\n/m)[0]

  // Another number in the workflow than the guide gives, and another in the guide than the workflow has.
  one(limitProblems(changed(workflow, number, `$1${other}`), guide), new RegExp(`has "timeout-minutes: ${other}", and its limit is ${LIMIT} minutes`))
  one(limitProblems(workflow, changed(guide, sentence, `$1${other}$2`)), new RegExp(`says "the job's limit of ${other} minutes", and \\S+ gives "bird-pages" ${LIMIT}$`))
  // The limit taken off the job, and the limit on the job's step alone.
  const without = changed(workflow, line, '$1')
  one(limitProblems(without, guide), /must have "timeout-minutes" on the job itself: without one/)
  one(limitProblems(changed(without, own, `${own}        timeout-minutes: ${LIMIT}\n`), guide), /on the job itself, and here only a step has one/)
  // The guide's words a second time, with another number and with the same; and not at all.
  one(limitProblems(workflow, `${guide}\nElsewhere the job's limit of ${other} minutes is said again.\n`), new RegExp(`in one place, and here it says it in 2 \\(of ${LIMIT} and of ${other} minutes\\)`))
  // The second time at a sentence's head, with the other apostrophe.
  one(limitProblems(workflow, `${guide}\nThe job’s limit of ${LIMIT} minutes is said again.\n`), /in one place, and here it says it in 2 /)
  one(limitProblems(workflow, changed(guide, sentence, 'the limit')), /in one place, and here it says it in none:/)

  // No fault: the sentence broken where the guide's lines may be broken, and a comment behind the number.
  assert.deepEqual(limitProblems(workflow, changed(guide, /(the job's limit) (of) (\d+) (minutes)/, '$1\n$2\n$3\n$4')), [])
  assert.deepEqual(limitProblems(changed(workflow, number, `$1${LIMIT}  # minutes`), guide), [])
})

/** What is wrong with the job of the data checks; an empty list when nothing is. */
function checksProblems(text) {
  const jobs = jobsOf(text)
  // 7a. One job runs the data checks, and it is the job that is named for them: not the build job.
  const running = Object.keys(jobs).filter(job => jobs[job].steps.some(step => commands(step).includes(DATA)))
  if (running.join() !== CHECKS)
    return [`one job runs "${DATA}", and it is "${CHECKS}", a job of its own beside the build job, which the browser tests wait for: here it is ${running.length ? running.join(' and ') : 'none'}`]
  const job = jobs[CHECKS]
  const found = []
  const runs = job.steps.filter(step => commands(step).includes(DATA))
  if (runs.length !== 1 || key(runs[0], 'run') !== DATA)
    found.push(`"${CHECKS}" must run the data checks once, as "${DATA}" and nothing else on that line`)

  // 7b. A red job is red, and a green one has run its checks.
  if (!stopsOnError(job.continueOnError)) found.push(`"${CHECKS}" must not have "continue-on-error": a failed data check would count as passed, on a pull request and before the deploy`)
  if (job.if !== undefined) found.push(`"${CHECKS}" must not have an "if": where it does not run, the data checks run nowhere`)
  for (const step of runs) {
    if (!stopsOnError(key(step, 'continue-on-error'))) found.push('the step that runs the data checks must not have "continue-on-error": a failed check would be green')
    if (key(step, 'if')) found.push('the step that runs the data checks must not have an "if": a job whose checks are skipped is green and has run nothing')
  }

  // 7c. The limit is the job's own.
  if (job.limit === undefined)
    found.push(`"${CHECKS}" must have "timeout-minutes" on the job itself: without one a run that hangs is cancelled only after GitHub's six hours`)

  // 7d. The deploy.
  const deploys = Object.keys(jobs).filter(other => jobs[other].steps.some(step => (key(step, 'uses') || '').startsWith('actions/deploy-pages@')))
  if (!deploys.length) found.push('no job deploys with actions/deploy-pages: if the site is published another way, this check has to follow it')
  for (const deploy of deploys)
    if (!jobs[deploy].needs.includes(CHECKS)) found.push(`"${deploy}" must need "${CHECKS}": without it a site with a red data check is published`)
  return found
}

test('the data checks run once a run, in a job of their own beside the build job, which is red when they are, has a limit and is needed by the deploy', () => {
  assert.deepEqual(checksProblems(workflow), [])
  // The build job, by its name, has no step that runs them, and the browser tests, which need that
  // job, do not need the job that has.
  const jobs = jobsOf(workflow)
  assert.deepEqual(jobs.build.steps.filter(step => commands(step).includes(DATA)), [], 'the build job runs the data checks')
  assert.ok(jobs['browser-tests'].needs.includes('build') && !jobs['browser-tests'].needs.includes(CHECKS),
    `the browser tests need the build job and not "${CHECKS}", and they need ${jobs['browser-tests'].needs.join(' and ')}`)
})

test('the check on the job of the data checks finds what it is there for', () => {
  // Each change is made to the workflow as it is, and must be found, alone.
  const one = (text, pattern) => {
    assert.ok(text !== workflow, `nothing to change: ${pattern}`)
    const found = checksProblems(text)
    assert.equal(found.length, 1, `${pattern}:\n${found.join('\n')}`)
    assert.match(found[0], pattern)
  }
  const under = (text, line) => text.replace('\n', `\n        ${line}\n`)
  const step = workflow.match(/^ {6}- name: Data checks\n(?: {8,}.*\n)+/m)[0]
  const lint = /^( {6}- name: Lint\n {8}run: npm run lint\n)/m
  assert.match(step, new RegExp(`^ {8}run: ${DATA}$`, 'm'))

  // The step gone; back in the build job, where it was until December 2026; in both jobs; the job
  // under another name.
  one(workflow.replace(step, ''), /here it is none$/)
  one(workflow.replace(step, '').replace(lint, `$1\n${step}`), /here it is build$/)
  one(workflow.replace(lint, `$1\n${step}`), /here it is build and data-checks$/)
  one(workflow.replace(/^( {2})data-checks:$/m, '$1data:'), /here it is data$/)
  // A command that cannot fail, the checks with something else on their line, and a second step of them.
  one(workflow.replace(`run: ${DATA}\n`, `run: ${DATA} || true\n`), /must run the data checks once, as/)
  one(workflow.replace(`run: ${DATA}\n`, `run: npm run lint && ${DATA}\n`), /must run the data checks once, as/)
  one(workflow.replace(step, `${step}\n      - name: Once more\n        run: ${DATA}\n`), /must run the data checks once, as/)

  // A red job that counts as passed, and a green one that has run nothing.
  const own = /^( {2}data-checks:\n)/m
  one(workflow.replace(own, '$1    continue-on-error: true\n'), /"data-checks" must not have "continue-on-error"/)
  one(workflow.replace(own, "$1    if: github.event_name == 'pull_request'\n"), /"data-checks" must not have an "if"/)
  one(workflow.replace(step, under(step, 'continue-on-error: true')), /the step that runs the data checks must not have "continue-on-error"/)
  one(workflow.replace(step, under(step, "if: github.ref == 'refs/heads/master'")), /the step that runs the data checks must not have an "if"/)
  assert.deepEqual(checksProblems(workflow.replace(step, under(step, 'continue-on-error: false'))), [])

  // The limit taken off the job, and a limit on the job's step alone.
  const without = workflow.replace(/^( {2}data-checks:\n(?: {4}.*\n)*?) {4}timeout-minutes: \d+\n/m, '$1')
  one(without, /"data-checks" must have "timeout-minutes" on the job itself/)
  one(without.replace(step, `${step}        timeout-minutes: 40\n`), /"data-checks" must have "timeout-minutes" on the job itself/)

  // The deploy without the job: the build job and the bird pages' job alone, as it was while the
  // data checks were a step of the build job.
  const needs = workflow.match(/^ {2}deploy:\n(?: .*\n)*? {4}(needs: \[.*\])$/m)[1]
  assert.match(needs, /\bdata-checks\b/)
  one(workflow.replace(needs, needs.replace(/data-checks, |, data-checks/, '')), /"deploy" must need "data-checks"/)
  one(workflow.replace('uses: actions/deploy-pages@v4', 'run: npx gh-pages -d dist/wingsearch'), /no job deploys with actions\/deploy-pages/)
})
