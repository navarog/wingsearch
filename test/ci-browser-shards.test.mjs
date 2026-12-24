// The browser tests run as shards, side by side, in a job of their own (.github/workflows/ci.yml),
// each on the site the build job built. A shard is a number, and numbers that do not agree fail
// quietly: with a shard missing from the list, a part of the tests is never run and every job is
// green. They run on every pull request and on a manual run, and not on a push to master, where
// the deploy does not wait for them: the browser tests of a change are those of its pull request.
// A condition that does not agree fails as quietly: shards that are skipped are green. This holds
// the workflow, read as text, to what makes the shards the whole suite of every pull request, on
// the build job's build, and to a deploy that waits for what a push runs:
//
// 1. One job runs the browser tests, as `--shard=<its number>/<the number of shards>`, and no
//    job runs them any other way. The number of shards is the number of jobs in the matrix,
//    which GitHub works out (`strategy.job-total`), or a number written out, which must then be
//    the length of the list.
// 2. Its shards are 1, 2, 3 and so on with none left out, and they are all the job's matrix has
//    (a second key would multiply the jobs, and with them the number the command divides by).
// 3. A red shard does not cancel the others.
// 4. It tests the build job's build: that job uploads dist/wingsearch after the check on its
//    content, hidden files included, and the shards download it into the folder the tests serve.
//    They build nothing themselves, and nothing points the tests at another folder (E2E_SITE).
// 5. A failed shard's report is uploaded under a name of its own.
// 6. The deploy needs the job that uploads the Pages artifact, the job that runs the data checks
//    (`npm run test:data`, a job of their own beside the build job) and the job that holds the
//    bird pages to their record. Its `if` names no status function (GitHub runs a job after a job it
//    needs has failed when its `if` says `always()` or `!cancelled()`, whatever `needs` says),
//    and one of the conditions it joins with `&&` is `github.event_name != 'pull_request'`, so
//    it cannot be true on a pull request.
// 7. A red shard is red, and a green one has run its tests: no `continue-on-error` on the job
//    or on the step that runs the tests, and no `if` on that step.
// 8. The job of the shards has one `if`, `github.event_name != 'push'`, word for word: it runs
//    on every event but a push. With no condition the shards run a second time on every push,
//    and with another they can be skipped on a pull request, where they are the only run of
//    the browser tests.
// 9. Neither the shards nor the deploy wait for a job that has an `if`, itself or through a job
//    it needs. GitHub skips a job that needs a skipped job: shards that are skipped with the job
//    before them are green and have run nothing, and the job of the shards is itself skipped on
//    a push (point 8), so a deploy that needed it would never run.
// 10. `pull_request` stands under `on:` with nothing beneath it. With a filter (`branches`,
//    `paths`, `paths-ignore`, `types`) some pull requests have no run, and their change lands
//    with no browser test run on it.
//
// Not held: a step that changes the downloaded folder by a command of its own. Nor that a pull
// request is merged on a head that holds master, which is what makes the tree that lands the
// tree its shards ran on: that is not in the workflow (its comment above the job of the shards
// says what to do after a merge on another head, and after a push straight to master).
//
// That Playwright puts each test into exactly one shard cannot be checked here: listing the tests
// needs a build (playwright.config.ts refuses to start without one, and every-card.spec.ts makes
// its tests from the build's card data), and these checks run in a job that builds nothing.
// e2e/README.md has the command.
//
// The workflow follows a fixed layout (two-space indents, jobs under `jobs:`, steps as `- ` items
// six spaces in), so a small line reader is enough, as in ci-workflow.test.mjs. A key of a job or
// of a step is read as YAML may write it, plain or in quotes and with or without a space before
// its colon: `if : …` and `"if": …` are the key `if` to YAML, and a check that knew `if:` alone
// would pass a condition written that way on the step that runs the tests, or on a job the
// shards wait for.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const FILE = '.github/workflows/ci.yml'
const SITE = 'dist/wingsearch'
// A shard's argument up to the slash, and the number of shards as GitHub works it out.
const SHARD = '--shard=${{ matrix.shard }}'
const TOTAL = '${{ strategy.job-total }}'
const literal = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const COMMAND = new RegExp(`^npm run test:e2e -- ${literal(SHARD)}/(${literal(TOTAL)}|\\d+)$`)

const indentOf = line => line.match(/^ */)[0].length
// A key as YAML may write it, up to its colon: plain, or in quotes, with or without spaces before
// the colon.
const keyed = name => `(?:${name}|"${name}"|'${name}')\\s*:`

/** The jobs of a workflow by name: what each needs, its matrix, and its steps as texts. */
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
      const at = own.findIndex(line => new RegExp(`^ {${indent}}${keyed(key)}`).test(line))
      if (at < 0) return []
      const end = own.findIndex((line, i) => i > at && indentOf(line) <= indent)
      return own.slice(at + 1, end < 0 ? own.length : end)
    }
    // What stands on the line of a key of the job, after the key; undefined without the key.
    const value = key => own.find(line => new RegExp(`^ {4}${keyed(key)}`).test(line))?.replace(new RegExp(`^ {4}${keyed(key)}\\s*`), '')
    const list = value => value.replace(/^\[|\]$/g, '').split(',').map(item => item.trim()).filter(Boolean)
    const needs = value('needs')
    const steps = []
    for (const line of under('steps', 4)) {
      if (/^ {6}- /.test(line)) steps.push(line)
      else if (steps.length) steps[steps.length - 1] += '\n' + line
    }
    const matrix = Object.fromEntries(under('matrix', 6).filter(line => indentOf(line) === 8)
      .map(line => line.trim().match(/^([\w-]+):\s*(.*)$/).slice(1)))
    return [job, {
      needs: needs === undefined ? [] : needs ? list(needs) : under('needs', 4).map(line => line.trim().replace(/^- /, '')),
      // The condition, with the lines under it when it is written over several.
      if: [value('if') || '', ...under('if', 4)].join(' ').trim(),
      continueOnError: value('continue-on-error'),
      matrix,
      failFast: under('strategy', 4).find(line => new RegExp(`^ {6}${keyed('fail-fast')}`).test(line))?.split(':')[1].trim(),
      steps,
      text: own.join('\n'),
    }]
  }))
}

/** The events of a workflow: each key under `on:`, with what stands on its line and beneath it. */
function eventsOf(text) {
  const lines = text.split('\n').filter(line => line.trim() && !/^\s*#/.test(line))
  const on = lines.findIndex(line => /^on:\s*$/.test(line))
  const events = {}
  let name = null
  for (const line of on < 0 ? [] : lines.slice(on + 1)) {
    if (indentOf(line) === 0) break
    const event = line.match(/^ {2}([\w-]+):\s*(.*)$/)
    if (event) events[name = event[1]] = event[2] ? [event[2]] : []
    else if (name) events[name].push(line.trim())
  }
  return events
}

/** Every job a job waits for: the jobs it needs, and the jobs they need. */
function waitedFor(jobs, name, found = []) {
  for (const needed of jobs[name]?.needs ?? []) {
    if (found.includes(needed)) continue
    found.push(needed)
    waitedFor(jobs, needed, found)
  }
  return found
}

// A key of the step itself (`- uses:` or, further down, `  if:`), and an input under its `with:`.
const key = (step, name) => step.match(new RegExp(`^ {6}(?:- | {2})${keyed(name)}\\s*(.+?)\\s*$`, 'm'))?.[1]
const input = (step, name) => step.match(new RegExp(`^ {10}${keyed(name)}\\s*(.+?)\\s*$`, 'm'))?.[1]
const uses = (step, action) => (key(step, 'uses') || '').startsWith(`${action}@`)
// A step that runs the browser tests, by the script or by Playwright's own command.
const RUNS_THE_TESTS = /\btest:e2e\b|\bplaywright\s+test\b/
// What a step runs: its lines from `run:` on, without those that only print (a message may name
// a command without running it).
const commands = step => {
  const lines = step.split('\n')
  const at = lines.findIndex(line => new RegExp(`^ {6}(?:- | {2})${keyed('run')}`).test(line))
  return at < 0 ? '' : lines.slice(at).filter(line => !/^\s*echo\b/.test(line)).join('\n')
}
const runsTheTests = step => RUNS_THE_TESTS.test(commands(step))
// A step that builds the site, by one of the scripts or by Angular's own command.
const BUILDS = /\bnpm run build|\bng build\b/
// `continue-on-error` that is not there, or says `false`.
const stopsOnError = value => (value ?? 'false').replace(/\s+#.*$/, '') === 'false'
// The functions that make GitHub run a step or a job after something before it has failed, or
// keep it from running. An `if` without one runs only when everything before it has passed.
const STATUS_FUNCTION = /\b(?:always|cancelled|failure|success)\s*\(/
// The one condition of the job of the shards, and the condition the deploy's `if` must join.
const ALL_BUT_A_PUSH = "github.event_name != 'push'"
const NO_PULL_REQUEST = "github.event_name != 'pull_request'"
// The file of the bird pages' check, which a job of its own runs (ci-bird-pages.test.mjs).
const RECORD = 'test/bird-side.test.mjs'
// The command of the data checks, which a job of their own runs (ci-bird-pages.test.mjs).
const DATA = 'npm run test:data'

/** What is wrong with the workflow as far as the shards go; an empty list when nothing is. */
function problems(text) {
  const jobs = jobsOf(text)
  const found = []
  const testing = Object.keys(jobs).filter(job => jobs[job].steps.some(runsTheTests))
  if (testing.length !== 1) return [`one job runs the browser tests, and here it is ${testing.length ? testing.join(' and ') : 'none'}`]
  const [name] = testing
  const job = jobs[name]

  // 1. The command.
  const runs = job.steps.filter(runsTheTests)
  const total = runs.length === 1 && key(runs[0], 'run')?.match(COMMAND)?.[1]
  if (!total)
    found.push(`"${name}" must run the tests once, as "npm run test:e2e -- ${SHARD}/${TOTAL}", or with the number of shards written out after the slash`)

  // 2. The shards.
  const shards = (job.matrix.shard || '').replace(/^\[|\]$/g, '').split(',').map(item => item.trim()).filter(Boolean)
  if (Object.keys(job.matrix).join() !== 'shard')
    found.push(`the matrix of "${name}" must have the key "shard" and no other: the command divides by the number of jobs in the matrix`)
  else if (shards.length < 2 || shards.some((shard, i) => shard !== String(i + 1)))
    found.push(`the shards of "${name}" must be 1 to their number with none left out, and they are [${shards.join(', ')}]`)
  else if (total && total !== TOTAL && Number(total) !== shards.length)
    found.push(`"${name}" divides the tests by ${total} and has ${shards.length} shards: the two must be one number, as they are with ${TOTAL} after the slash`)

  // 3. One red shard and the others.
  if (job.failFast !== 'false') found.push(`"${name}" must have "fail-fast: false", or the first red shard cancels the others`)

  // 4. The build it tests.
  const uploaders = Object.keys(jobs).filter(other => jobs[other].steps.some(step =>
    uses(step, 'actions/upload-artifact') && input(step, 'path') === SITE))
  const builder = uploaders[0]
  const upload = builder && jobs[builder].steps.findIndex(step => uses(step, 'actions/upload-artifact') && input(step, 'path') === SITE)
  const download = job.steps.findIndex(step => uses(step, 'actions/download-artifact'))
  if (uploaders.length !== 1) {
    found.push(`one job uploads ${SITE} as a file of the run, and here it is ${uploaders.length ? uploaders.join(' and ') : 'none'}`)
  } else {
    const step = jobs[builder].steps[upload]
    const checked = jobs[builder].steps.findIndex(other => /run:\s*npm run test:pages\s*$/m.test(other))
    if (!(checked >= 0 && checked < upload)) found.push(`"${builder}" must upload ${SITE} after "npm run test:pages"`)
    if (input(step, 'include-hidden-files') !== 'true')
      found.push(`the upload of ${SITE} must have "include-hidden-files: true": without it the shards get the build without its hidden files`)
    if (!job.needs.includes(builder)) found.push(`"${name}" must need "${builder}", whose build it tests`)
    if (download < 0 || input(job.steps[download], 'name') !== input(step, 'name') || input(job.steps[download], 'path') !== SITE)
      found.push(`"${name}" must download the artifact "${input(step, 'name')}" into ${SITE}`)
    else if (download > job.steps.indexOf(runs[0])) found.push(`"${name}" must download the build before it runs the tests`)
    if (job.steps.some(step => BUILDS.test(commands(step))))
      found.push(`"${name}" must not build the site: it tests the build "${builder}" made, and a build of its own would take its place`)
  }
  // The folder the tests serve is dist/wingsearch unless E2E_SITE names another (playwright.config.ts).
  const above = text.split(/^jobs:\s*$/m)[0].split('\n').filter(line => !/^\s*#/.test(line)).join('\n')
  if (/\bE2E_SITE\b/.test(above + job.text))
    found.push(`"${name}" must not set E2E_SITE: the tests would serve another folder than the build it downloads`)

  // 5. The report of a red shard.
  const reports = job.steps.filter(step => uses(step, 'actions/upload-artifact'))
  if (reports.length !== 1 || key(reports[0], 'if') !== 'failure()' || !/\$\{\{ matrix\.shard \}\}/.test(input(reports[0], 'name') || '')
    || !/^\s+playwright-report$/m.test(reports[0]) || !/^\s+test-results$/m.test(reports[0]))
    found.push(`"${name}" must upload playwright-report and test-results when it fails, under a name with \${{ matrix.shard }} in it`)

  // 6. The deploy.
  const publishers = Object.keys(jobs).filter(other => jobs[other].steps.some(step => uses(step, 'actions/upload-pages-artifact')))
  const checkers = Object.keys(jobs).filter(other => jobs[other].steps.some(step => commands(step).includes(DATA)))
  const recorders = Object.keys(jobs).filter(other => jobs[other].steps.some(step => commands(step).includes(RECORD)))
  const deploys = Object.keys(jobs).filter(other => jobs[other].steps.some(step => uses(step, 'actions/deploy-pages')))
  if (!deploys.length) found.push('no job deploys with actions/deploy-pages: if the site is published another way, this check has to follow it')
  for (const deploy of deploys) {
    for (const needed of new Set([...publishers, ...checkers, ...recorders]))
      if (!jobs[deploy].needs.includes(needed)) found.push(`"${deploy}" must need "${needed}"`)
    const condition = jobs[deploy].if.replace(/^\$\{\{\s*|\s*\}\}$/g, '')
    if (STATUS_FUNCTION.test(condition))
      found.push(`"${deploy}" must not name a status function (always, cancelled, failure, success) in its "if": with one it can run after a job it needs has failed, and without one it runs only when every job it needs has passed`)
    else if (condition.includes('||') || !condition.split('&&').map(part => part.trim()).includes(NO_PULL_REQUEST))
      found.push(`"${deploy}" must have "${NO_PULL_REQUEST}" among the conditions its "if" joins with "&&", and join none with "||": this check reads no more of a condition, and a deploy that can run on a pull request publishes a change that is not on master`)
  }

  // 7. A red shard is red, and a green one has run its tests.
  if (!stopsOnError(job.continueOnError))
    found.push(`"${name}" must not have "continue-on-error": a red shard would count as passed, and the checks of its pull request would be green`)
  for (const step of runs) {
    if (!stopsOnError(key(step, 'continue-on-error')))
      found.push('the step that runs the tests must not have "continue-on-error": a shard with a failed test would be green')
    if (key(step, 'if'))
      found.push('the step that runs the tests must not have an "if": a shard whose tests are skipped is green and has run nothing')
  }

  // 8. The events the shards run on: all but a push.
  if (job.if !== ALL_BUT_A_PUSH)
    found.push(`"${name}" must have the "if" "${ALL_BUT_A_PUSH}", word for word, and it has ${job.if ? `"${job.if}"` : 'none'}: with none the shards run a second time on every push, and with another they can be skipped on a pull request, where they are the only run of the browser tests`)

  // 9. No job with a condition before the shards or before the deploy.
  const waiting = {}
  for (const waiter of [name, ...deploys])
    for (const waited of waitedFor(jobs, waiter))
      if (jobs[waited]?.if) (waiting[waited] ||= []).push(`"${waiter}"`)
  for (const [waited, waiters] of Object.entries(waiting))
    found.push(`${waiters.join(' and ')} must not wait for "${waited}", itself or through a job it needs: "${waited}" has an "if", and a job that needs a skipped job is skipped with it (skipped shards are green and have run nothing, and a skipped deploy publishes nothing)`)

  // 10. Every pull request has a run.
  const events = eventsOf(text)
  if (!events.pull_request)
    found.push('"pull_request" must stand under "on:", on a line of its own: the shards run on a pull request, and a push runs none')
  else if (events.pull_request.length)
    found.push(`"pull_request" must have nothing beneath it, and it has "${events.pull_request.join(' ')}": with a filter (branches, paths, paths-ignore, types) some pull requests have no run, and their change lands with no browser test run on it`)
  return found
}

const workflow = readFileSync(FILE, 'utf8')

// Two jobs of another kind, as a later change may add them: one of a single step, and one that
// calls another workflow and has no steps of its own.
const MORE_JOBS = `
  notify:
    needs: deploy
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: echo deployed

  elsewhere:
    uses: ./.github/workflows/other.yml
`

test('the line reader finds the jobs, what they need and their steps', () => {
  // Only the three jobs the check is about are read here, so a job added beside them changes nothing.
  // The shards need the build job alone, and the deploy that job, the data checks and the bird pages.
  for (const text of [workflow, workflow + MORE_JOBS]) {
    const jobs = jobsOf(text)
    for (const [name, needs] of [['build', []], ['browser-tests', ['build']], ['deploy', ['build', 'data-checks', 'bird-pages']]]) {
      assert.deepEqual(jobs[name]?.needs, needs, `what "${name}" needs`)
      assert.ok(jobs[name].steps.length > 0, `${name}: no steps found`)
    }
    assert.deepEqual(jobs['browser-tests'].matrix, { shard: workflow.match(/^ {8}shard: (\[.*\])$/m)[1] })
    // The conditions of the three jobs, each as it is written, and the pull request among the events.
    assert.deepEqual([jobs.build.if, jobs['browser-tests'].if, jobs.deploy.if],
      ['', "github.event_name != 'push'", "github.ref == 'refs/heads/master' && github.event_name != 'pull_request'"])
    assert.deepEqual(eventsOf(text).pull_request, [])
  }
  const more = jobsOf(workflow + MORE_JOBS)
  assert.deepEqual([more.notify.needs, more.notify.steps, more.elsewhere.needs, more.elsewhere.steps],
    [['deploy'], ['      - run: echo deployed'], [], []])
  // `needs` written as a list of its own, and as one name.
  const other = jobsOf('jobs:\n  a:\n    needs:\n      - b\n      - c\n    steps:\n      - run: x\n  d:\n    needs: a\n    steps:\n      - run: y\n')
  assert.deepEqual([other.a.needs, other.d.needs, other.a.steps, other.d.steps], [['b', 'c'], ['a'], ['      - run: x'], ['      - run: y']])
  // The jobs a job waits for, through the jobs it needs; a condition written over several lines.
  const chain = jobsOf('jobs:\n  a:\n    steps:\n      - run: x\n  b:\n    needs: a\n    if: >-\n      one &&\n      two\n    steps:\n      - run: y\n  c:\n    needs: [b, a]\n    steps:\n      - run: z\n')
  assert.deepEqual([waitedFor(chain, 'c'), waitedFor(chain, 'b'), waitedFor(chain, 'a'), chain.b.if.split(/\s+/)], [['b', 'a'], ['a'], [], ['>-', 'one', '&&', 'two']])
  // A key in quotes, and a key with a space before its colon, are the key: of a job and of a step.
  const spelt = jobsOf('jobs:\n  a:\n    "if" : one\n    \'needs\': b\n    continue-on-error : true\n    steps:\n      - run : x\n        "if": two\n        \'continue-on-error\' : true\n  b:\n    steps :\n      - \'run\': y\n')
  assert.deepEqual([spelt.a.if, spelt.a.needs, spelt.a.continueOnError, spelt.a.steps.length, spelt.b.steps],
    ['one', ['b'], 'true', 1, ["      - 'run': y"]])
  assert.deepEqual([key(spelt.a.steps[0], 'if'), key(spelt.a.steps[0], 'continue-on-error'), key(spelt.a.steps[0], 'run'), commands(spelt.b.steps[0])],
    ['two', 'true', 'x', "      - 'run': y"])
  // A key that only begins or ends with the name is another key.
  const near = jobsOf('jobs:\n  a:\n    if-not: one\n    needs-more: b\n    steps:\n      - run: x\n        iffy: two\n')
  assert.deepEqual([near.a.if, near.a.needs, key(near.a.steps[0], 'if')], ['', [], undefined])
  // The events: what stands on an event's line and beneath it, comments left out; none without `on:`.
  assert.deepEqual(eventsOf('on:\n  push:\n    branches: [master]\n  pull_request:\n    # every one\n    paths-ignore:\n      - docs/**\n  workflow_dispatch:\n\njobs:\n  a:\n    steps:\n      - run: x\n'),
    { push: ['branches: [master]'], pull_request: ['paths-ignore:', '- docs/**'], workflow_dispatch: [] })
  assert.deepEqual(eventsOf('on: [push, pull_request]\njobs:\n  a:\n    steps:\n      - run: x\n'), {})
})

test('the browser tests run as shards that are the whole suite of every pull request, on the build job’s build, and the deploy waits for what a push runs', () => {
  assert.deepEqual(problems(workflow), [])
  assert.deepEqual(problems(workflow + MORE_JOBS), [])
})

test('the check on the shards finds what it is there for', () => {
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
  // A step with the blank line after it, by its name.
  const step = name => workflow.match(new RegExp(`^ {6}- name: ${name}\\n(?: {8,}.*\\n)+\\n?`, 'm'))[0]
  const download = step('Download the site build')
  const tests = step('Browser smoke tests')
  // A step with one more key under its first line.
  const under = (text, line) => text.replace('\n', `\n        ${line}\n`)
  // The list of shards as the workflow has it, and the workflow with another list. The changes
  // below are made from the list's own length, so they hold for a longer and a shorter list.
  const shards = workflow.match(/^ {8}shard: \[(.*)\]$/m)[1].split(', ')
  const count = shards.length
  const listed = list => [/^( {8}shard: )\[.*\]$/m, `$1[${list.join(', ')}]`]
  // The command's argument, the workflow with another number of shards after its slash, and
  // whether the workflow has that number written out (true) or leaves it to GitHub.
  const argument = workflow.match(/--shard=.*$/m)[0]
  const dividedBy = total => [argument, `${SHARD}/${total}`]
  const written = !argument.endsWith(TOTAL)

  // A shard left out: near the start of the list, at its start, and the last but one, which in
  // a list of ten or more is a number of two figures; one shard; a number past the end; a
  // number twice in the place of its neighbour; two numbers the other way round.
  one(...listed(shards.filter((_, i) => i !== 1)), /with none left out/)
  one(...listed(shards.slice(1)), /with none left out/)
  one(...listed(shards.filter((_, i) => i !== count - 2)), /with none left out/)
  one(...listed([1]), /with none left out/)
  one(...listed([...shards, count + 2]), /with none left out/)
  one(...listed(shards.map((shard, i) => (i === count - 2 ? shards[count - 1] : shard))), /with none left out/)
  one(...listed(shards.map((shard, i) => (i === 0 ? shards[1] : i === 1 ? shards[0] : shard))), /with none left out/)
  // One shard fewer and one more are whole lists again. Where GitHub counts the jobs the command
  // divides by the new length and nothing is wrong; a number written out is now the wrong number.
  for (const list of [shards.slice(0, -1), [...shards, count + 1]]) {
    if (list.length < 2) one(...listed(list), /with none left out/)
    else if (written) one(...listed(list), /divides the tests by/)
    else assert.deepEqual(changed(...listed(list)), [])
  }
  // A second key in the matrix multiplies the jobs, and with them the number the command divides by.
  one(/^( {8})(shard: \[.*\])$/m, '$1$2\n$1os: [ubuntu-latest, windows-latest]', /and no other/)

  // The number of shards after the slash: written out it must be the length of the list (one
  // more, and the last part of the tests is never run; one fewer, and the last shard has no
  // part), and either way of writing the right number passes. Something else that GitHub
  // works out is not the number of shards.
  one(...dividedBy(count + 1), /divides the tests by/)
  one(...dividedBy(count - 1), /divides the tests by/)
  assert.deepEqual(changed(...dividedBy(written ? TOTAL : count)), [])
  one(...dividedBy('${{ strategy.job-index }}'), /must run the tests once, as/)
  // No shard at all; Playwright's own command in place of the script; a command that cannot fail.
  one(` -- ${argument}`, '', /must run the tests once, as/)
  one(`npm run test:e2e -- ${argument}`, `npx playwright test ${argument}`, /must run the tests once, as/)
  one(argument, `${argument} || true`, /must run the tests once, as/)
  // The tests in the build job as well, the whole suite there; and in no job.
  one(/^( {6})(- name: Test card pages)$/m, '$1- name: Browser smoke tests\n$1  run: npm run test:e2e\n\n$1$2', /it is build and browser-tests/)
  one(tests, '', /here it is none/)
  one(/^( {2}browser-tests:\n(?:.*\n)*? {6}fail-fast: )false$/m, '$1true', /fail-fast: false/)
  one(/^( {2}browser-tests:\n(?:.*\n)*?) {6}fail-fast: false\n/m, '$1', /fail-fast: false/)

  // The build: not the build job's, not checked, not whole, not where the tests look for it, not
  // there in time.
  one(/^ {4}needs: build\n/m, '', /must need "build"/)
  one('run: npm run test:pages', 'run: npm run test:data', /after "npm run test:pages"/)
  one(/^ {10}include-hidden-files: true\n/m, '', /include-hidden-files: true/)
  one(download, download.replace('name: wingsearch-site', 'name: site'), /must download the artifact "wingsearch-site"/)
  one(download, download.replace(`path: ${SITE}`, 'path: site'), /must download the artifact "wingsearch-site"/)
  one(download, '', /must download the artifact "wingsearch-site"/)
  one(download + tests, tests + download, /before it runs the tests/)

  // A build of the shard's own in place of the downloaded one; another folder for the tests,
  // named on the step, on the job, or for the whole workflow.
  one(tests, `      - name: Build again\n        run: npm run build-pages\n\n${tests}`, /must not build the site/)
  one(tests, `      - name: Build again\n        run : npm run build-pages\n\n${tests}`, /must not build the site/)
  one(tests, under(tests, 'env:\n          E2E_SITE: somewhere-else'), /must not set E2E_SITE/)
  one(/^( {2}browser-tests:\n)/m, '$1    env:\n      E2E_SITE: somewhere-else\n', /must not set E2E_SITE/)
  one(/^(jobs:\n)/m, 'env:\n  E2E_SITE: somewhere-else\n\n$1', /must not set E2E_SITE/)

  // A red shard that counts as passed, and a green one that has run nothing.
  one(/^( {2}browser-tests:\n)/m, '$1    continue-on-error: true\n', /"browser-tests" must not have "continue-on-error"/)
  one(/^( {2}browser-tests:\n)/m, '$1    continue-on-error: ${{ matrix.shard == 3 }}\n', /"browser-tests" must not have "continue-on-error"/)
  one(tests, under(tests, 'continue-on-error: true'), /the step that runs the tests must not have "continue-on-error"/)
  one(tests, under(tests, 'if: matrix.shard != 3'), /must not have an "if"/)
  one(tests, under(tests, 'if: >-\n          matrix.shard != 3'), /must not have an "if"/)
  one(tests, tests.replace('- name:', "- if: github.event_name == 'pull_request'\n        name:"), /must not have an "if"/)
  // The same keys as YAML may also write them, with a space before the colon or in quotes: to
  // YAML they are the keys, so they are to this check.
  one(tests, under(tests, 'if : matrix.shard != 3'), /must not have an "if"/)
  one(tests, under(tests, '"if": matrix.shard != 3'), /must not have an "if"/)
  one(tests, under(tests, "'if' : github.event_name != 'pull_request'"), /must not have an "if"/)
  one(tests, under(tests, 'continue-on-error : true'), /the step that runs the tests must not have "continue-on-error"/)
  one(/^( {2}browser-tests:\n)/m, '$1    "continue-on-error": true\n', /"browser-tests" must not have "continue-on-error"/)
  // Written out as what it is without the line, it changes nothing.
  assert.deepEqual(changed(tests, under(tests, 'continue-on-error: false')), [])

  // The report: one name for every shard (the second upload of a name fails), or not only on a failure.
  one('name: playwright-report-shard-${{ matrix.shard }}', 'name: playwright-report', /under a name with/)
  one(/^( {6}- name: Upload smoke test report\n) {8}if: failure\(\)\n/m, '$1', /when it fails/)

  // The shards run on every event but a push, by one condition on their job. With none they run a
  // second time on every push; with another they can be skipped where they are the only run of
  // the browser tests: on a manual run, on a pull request, for one author, on every event.
  const only = /^( {4}if: )github\.event_name != 'push'$/m
  one(/^ {4}if: github\.event_name != 'push'\n/m, '', /"browser-tests" must have the "if" .* and it has none/)
  one(only, "$1github.event_name == 'pull_request'", /"browser-tests" must have the "if"/)
  one(only, "$1github.event_name != 'pull_request'", /"browser-tests" must have the "if"/)
  one(only, "$1github.event_name != 'push' && github.actor != 'dependabot[bot]'", /"browser-tests" must have the "if"/)
  one(only, "$1github.event_name != 'push' || github.ref != 'refs/heads/master'", /"browser-tests" must have the "if"/)
  one(only, "$1>-\n      github.event_name != 'push' &&\n      github.ref != 'refs/heads/master'", /"browser-tests" must have the "if"/)
  one(only, '$1false', /"browser-tests" must have the "if"/)
  // The same condition written another way is another condition to this check: word for word.
  one(only, "$1${{ github.event_name != 'push' }}", /"browser-tests" must have the "if"/)
  // The key written another way is the same key, to YAML and to this check.
  assert.deepEqual(changed(/^ {4}if: (github\.event_name != 'push')$/m, '    if : $1'), [])
  assert.deepEqual(changed(/^ {4}if: (github\.event_name != 'push')$/m, '    "if": $1'), [])

  // The events: a pull request that a filter leaves out has no run, and a push runs no browser
  // test, so its change lands with none run on it. A comment beneath the event is no filter.
  const event = /^( {2}pull_request:)\n/m
  one(event, "$1\n    paths-ignore:\n      - '**.md'\n", /"pull_request" must have nothing beneath it/)
  one(event, '$1\n    paths:\n      - src/**\n', /"pull_request" must have nothing beneath it/)
  one(event, '$1\n    branches: [master]\n', /"pull_request" must have nothing beneath it/)
  one(event, '$1\n    types: [opened, reopened]\n', /"pull_request" must have nothing beneath it/)
  one(event, '$1 { paths-ignore: [docs/**] }\n', /"pull_request" must have nothing beneath it/)
  one(event, '', /"pull_request" must stand under "on:"/)
  one(/^on:\n(?: .*\n)+/m, 'on: [push, pull_request]\n', /"pull_request" must stand under "on:"/)
  assert.deepEqual(changed(event, '$1\n    # Every pull request, whatever it changes.\n'), [])

  // The deploy waits for the build that is published, for the data checks and for the bird pages'
  // check, and for no job that can be skipped. The shards are skipped on a push, and a job that
  // needs a skipped job is skipped with it: a deploy that needed them, itself or through another
  // job, would never run.
  const needs = 'needs: [build, data-checks, bird-pages]'
  one(needs, 'needs: [build, data-checks, bird-pages, browser-tests]', /^"deploy" must not wait for "browser-tests"/)
  one(needs, 'needs:\n      - build\n      - data-checks\n      - bird-pages\n      - browser-tests', /^"deploy" must not wait for "browser-tests"/)
  // A job of one step that waits for another, with a condition of its own or without.
  const gate = (needed, condition = '') => `\n  gate:\n    needs: ${needed}\n${condition}    runs-on: ubuntu-latest\n    timeout-minutes: 5\n    steps:\n      - run: echo passed\n`
  const alone = (text, pattern) => {
    const found = problems(text)
    assert.equal(found.length, 1, found.join('\n'))
    assert.match(found[0], pattern)
  }
  alone(workflow.replace(needs, 'needs: [build, data-checks, bird-pages, gate]') + gate('browser-tests'), /^"deploy" must not wait for "browser-tests"/)
  // A job beside the deploy may wait for the shards: only the deploy must not.
  assert.deepEqual(problems(workflow + gate('browser-tests')), [])
  // A condition on a job the deploy needs: where that job is skipped, so is the deploy.
  one(/^( {2}bird-pages:\n)/m, "$1    if: github.event_name != 'pull_request'\n", /^"deploy" must not wait for "bird-pages"/)
  one(/^( {2}data-checks:\n)/m, "$1    if: github.event_name != 'pull_request'\n", /^"deploy" must not wait for "data-checks"/)
  // The same before the shards: where that job is skipped, the shards are skipped with it and are
  // green. On the build job, which both wait for, it is one finding that names both.
  alone(workflow.replace(/^ {4}needs: build\n/m, '    needs: [build, gate]\n') + gate('build', "    if: github.event_name == 'workflow_dispatch'\n"),
    /^"browser-tests" must not wait for "gate"/)
  one(/^( {2}build:\n)/m, "$1    if: github.ref == 'refs/heads/master'\n", /^"browser-tests" and "deploy" must not wait for "build"/)
  // The condition's key with a space before its colon, and in quotes.
  one(/^( {2}build:\n)/m, "$1    if : github.event_name == 'push'\n", /^"browser-tests" and "deploy" must not wait for "build"/)
  one(/^( {2}bird-pages:\n)/m, '$1    "if": github.event_name != \'pull_request\'\n', /^"deploy" must not wait for "bird-pages"/)
  assert.deepEqual(problems(workflow.replace(/^ {4}needs: build\n/m, '    needs: [build, gate]\n') + gate('build')), [])
  // Without the build job a site that was not checked is published, without the job of the data
  // checks a site with a red data check, and without the bird pages' job a page that does not
  // hold to its record. With the build job alone, written as one name, the two others are missing.
  one(needs, 'needs: [data-checks, bird-pages]', /"deploy" must need "build"/)
  one(needs, 'needs: [build, bird-pages]', /"deploy" must need "data-checks"/)
  one(needs, 'needs: [build, data-checks]', /"deploy" must need "bird-pages"/)
  one(needs, 'needs:\n      - build\n      - data-checks', /"deploy" must need "bird-pages"/)
  assert.deepEqual(changed(needs, 'needs: build'), ['"deploy" must need "data-checks"', '"deploy" must need "bird-pages"'])
  assert.deepEqual(changed(needs, 'needs:\n      - build\n      - data-checks\n      - bird-pages'), [])
  // The deploy that runs after a job it needs has failed: `needs` decides the order, and the
  // `if` decides whether a failure before it stops it.
  const condition = /^( {2}deploy:\n(?: .*\n)*? {4}if: )(.*)$/m
  one(condition, '$1always() && $2', /must not name a status function/)
  one(condition, '$1!cancelled() && $2', /must not name a status function/)
  one(condition, "$1${{ !cancelled() && needs.build.result == 'success' }}", /must not name a status function/)
  one(condition, '$1>-\n      (success() || failure()) &&\n      $2', /must not name a status function/)
  // The deploy that can run on a pull request, whose build is not on master: no condition, one
  // that does not name the event, the event joined with "or", and the event the wrong way round.
  one(/^( {2}deploy:\n(?: .*\n)*?) {4}if: .*\n/m, '$1', /"deploy" must have "github\.event_name != 'pull_request'" among the conditions/)
  one(condition, "$1github.ref == 'refs/heads/master'", /among the conditions its "if" joins with "&&"/)
  one(condition, "$1github.ref == 'refs/heads/master' || github.event_name != 'pull_request'", /among the conditions its "if" joins with "&&"/)
  one(condition, "$1github.ref == 'refs/heads/master' && github.event_name == 'pull_request'", /among the conditions its "if" joins with "&&"/)
  // The same conditions the other way round, and inside `${{ }}`, are the same conditions.
  assert.deepEqual(changed(condition, "$1github.event_name != 'pull_request' && github.ref == 'refs/heads/master'"), [])
  assert.deepEqual(changed(condition, '$1${{ $2 }}'), [])
  // A deploy this check does not know is not passed for one that waits for the right jobs.
  one('uses: actions/deploy-pages@v4', 'run: npx gh-pages -d dist/wingsearch', /no job deploys with actions\/deploy-pages/)
})
