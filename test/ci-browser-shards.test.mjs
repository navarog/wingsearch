// The browser tests run as shards, side by side, in a job of their own (.github/workflows/ci.yml),
// each on the site the build job built. A shard is a number, and numbers that do not agree fail
// quietly: with a shard missing from the list, a part of the tests is never run and every job is
// green. This holds the workflow, read as text, to what makes the shards the whole suite on the
// build that is deployed:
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
// 5. A failed shard's report is uploaded under a name of its own.
// 6. The deploy needs the job that uploads the Pages artifact and the job with the shards.
//
// That Playwright puts each test into exactly one shard cannot be checked here: listing the tests
// needs a build (playwright.config.ts refuses to start without one, and every-card.spec.ts makes
// its tests from the build's card data), and these checks run before the build. e2e/README.md has
// the command.
//
// The workflow follows a fixed layout (two-space indents, jobs under `jobs:`, steps as `- ` items
// six spaces in), so a small line reader is enough, as in ci-workflow.test.mjs.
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
      const at = own.findIndex(line => new RegExp(`^ {${indent}}${key}:`).test(line))
      if (at < 0) return []
      const end = own.findIndex((line, i) => i > at && indentOf(line) <= indent)
      return own.slice(at + 1, end < 0 ? own.length : end)
    }
    const list = value => value.replace(/^\[|\]$/g, '').split(',').map(item => item.trim()).filter(Boolean)
    const needs = own.find(line => /^ {4}needs:/.test(line))?.replace(/^ {4}needs:\s*/, '')
    const steps = []
    for (const line of under('steps', 4)) {
      if (/^ {6}- /.test(line)) steps.push(line)
      else if (steps.length) steps[steps.length - 1] += '\n' + line
    }
    const matrix = Object.fromEntries(under('matrix', 6).filter(line => indentOf(line) === 8)
      .map(line => line.trim().match(/^([\w-]+):\s*(.*)$/).slice(1)))
    return [job, {
      needs: needs === undefined ? [] : needs ? list(needs) : under('needs', 4).map(line => line.trim().replace(/^- /, '')),
      matrix,
      failFast: under('strategy', 4).find(line => /^ {6}fail-fast:/.test(line))?.split(':')[1].trim(),
      steps,
    }]
  }))
}

// A key of the step itself (`- uses:` or, further down, `  if:`), and an input under its `with:`.
const key = (step, name) => step.match(new RegExp(`^ {6}(?:- | {2})${name}:\\s*(.+?)\\s*$`, 'm'))?.[1]
const input = (step, name) => step.match(new RegExp(`^ {10}${name}:\\s*(.+?)\\s*$`, 'm'))?.[1]
const uses = (step, action) => (key(step, 'uses') || '').startsWith(`${action}@`)
// A step that runs the browser tests, by the script or by Playwright's own command.
const RUNS_THE_TESTS = /\btest:e2e\b|\bplaywright\s+test\b/
// What a step runs: its lines from `run:` on, without those that only print (a message may name
// a command without running it).
const commands = step => {
  const lines = step.split('\n')
  const at = lines.findIndex(line => /^ {6}(?:- | {2})run:/.test(line))
  return at < 0 ? '' : lines.slice(at).filter(line => !/^\s*echo\b/.test(line)).join('\n')
}
const runsTheTests = step => RUNS_THE_TESTS.test(commands(step))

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
  }

  // 5. The report of a red shard.
  const reports = job.steps.filter(step => uses(step, 'actions/upload-artifact'))
  if (reports.length !== 1 || key(reports[0], 'if') !== 'failure()' || !/\$\{\{ matrix\.shard \}\}/.test(input(reports[0], 'name') || '')
    || !/^\s+playwright-report$/m.test(reports[0]) || !/^\s+test-results$/m.test(reports[0]))
    found.push(`"${name}" must upload playwright-report and test-results when it fails, under a name with \${{ matrix.shard }} in it`)

  // 6. The deploy.
  const publishers = Object.keys(jobs).filter(other => jobs[other].steps.some(step => uses(step, 'actions/upload-pages-artifact')))
  const deploys = Object.keys(jobs).filter(other => jobs[other].steps.some(step => uses(step, 'actions/deploy-pages')))
  if (!deploys.length) found.push('no job deploys with actions/deploy-pages: if the site is published another way, this check has to follow it')
  for (const deploy of deploys) {
    for (const needed of [...publishers, name])
      if (!jobs[deploy].needs.includes(needed)) found.push(`"${deploy}" must need "${needed}"`)
  }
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
  for (const text of [workflow, workflow + MORE_JOBS]) {
    const jobs = jobsOf(text)
    for (const [name, needs] of [['build', []], ['browser-tests', ['build']], ['deploy', ['build', 'browser-tests']]]) {
      assert.deepEqual(jobs[name]?.needs, needs, `what "${name}" needs`)
      assert.ok(jobs[name].steps.length > 0, `${name}: no steps found`)
    }
    assert.deepEqual(jobs['browser-tests'].matrix, { shard: workflow.match(/^ {8}shard: (\[.*\])$/m)[1] })
  }
  const more = jobsOf(workflow + MORE_JOBS)
  assert.deepEqual([more.notify.needs, more.notify.steps, more.elsewhere.needs, more.elsewhere.steps],
    [['deploy'], ['      - run: echo deployed'], [], []])
  // `needs` written as a list of its own, and as one name.
  const other = jobsOf('jobs:\n  a:\n    needs:\n      - b\n      - c\n    steps:\n      - run: x\n  d:\n    needs: a\n    steps:\n      - run: y\n')
  assert.deepEqual([other.a.needs, other.d.needs, other.a.steps, other.d.steps], [['b', 'c'], ['a'], ['      - run: x'], ['      - run: y']])
})

test('the browser tests run as shards that are the whole suite, on the build that is deployed', () => {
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

  // A shard left out, in the middle and at the start of the list; one shard; a number past the end.
  one(...listed(shards.filter((_, i) => i !== 1)), /with none left out/)
  one(...listed(shards.slice(1)), /with none left out/)
  one(...listed([1]), /with none left out/)
  one(...listed([...shards, count + 2]), /with none left out/)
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
  one(/^( {6}fail-fast: )false$/m, '$1true', /fail-fast: false/)
  one(/^ {6}fail-fast: false\n/m, '', /fail-fast: false/)

  // The build: not the build job's, not checked, not whole, not where the tests look for it, not
  // there in time.
  one(/^ {4}needs: build\n/m, '', /must need "build"/)
  one('run: npm run test:pages', 'run: npm run test:data', /after "npm run test:pages"/)
  one(/^ {10}include-hidden-files: true\n/m, '', /include-hidden-files: true/)
  one(download, download.replace('name: wingsearch-site', 'name: site'), /must download the artifact "wingsearch-site"/)
  one(download, download.replace(`path: ${SITE}`, 'path: site'), /must download the artifact "wingsearch-site"/)
  one(download, '', /must download the artifact "wingsearch-site"/)
  one(download + tests, tests + download, /before it runs the tests/)

  // The report: one name for every shard (the second upload of a name fails), or not only on a failure.
  one('name: playwright-report-shard-${{ matrix.shard }}', 'name: playwright-report', /under a name with/)
  one(/^( {6}- name: Upload smoke test report\n) {8}if: failure\(\)\n/m, '$1', /when it fails/)

  // The deploy: without the shards a red browser test is published.
  one('needs: [build, browser-tests]', 'needs: build', /"deploy" must need "browser-tests"/)
  one('needs: [build, browser-tests]', 'needs: [browser-tests]', /"deploy" must need "build"/)
  one('needs: [build, browser-tests]', 'needs:\n      - build', /"deploy" must need "browser-tests"/)
  assert.deepEqual(changed('needs: [build, browser-tests]', 'needs:\n      - build\n      - browser-tests'), [])
  // A deploy this check does not know is not passed for one that needs the shards.
  one('uses: actions/deploy-pages@v4', 'run: npx gh-pages -d dist/wingsearch', /no job deploys with actions\/deploy-pages/)
})
