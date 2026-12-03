// Checks on the GitHub Actions workflows themselves, read as text.
//
// 1. Every job has `timeout-minutes`. Without it a job that hangs (a package mirror that
//    trickles at 50 kB/s, a browser that never starts) holds the deploy queue for GitHub's
//    default of six hours.
// 2. A step that installs system packages (`apt`, `playwright install-deps`, or
//    `playwright install --with-deps`) must have its own `timeout-minutes` and a comment
//    directly above it that says "needs apt because ..." and gives the reason. The browser
//    tests are set up so that no step needs apt on GitHub's hosted runners; see the workflow
//    comments. (A comment that only mentions apt is not enough: the comments that explain why
//    the install runs *without* apt mention it too.)
//
// The workflow files follow a fixed layout (two-space indents, jobs under `jobs:`, steps as
// `- name:` items), so a small line reader is enough and no YAML parser is needed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = '.github/workflows'
const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f))

const indentOf = (line) => line.match(/^ */)[0].length
const isBlankOrComment = (line) => /^\s*(#.*)?$/.test(line)

// Returns [{ name, indent, start, end }] for the keys directly below `parent` at `indent`.
function children(lines, start, end, indent) {
  const out = []
  for (let i = start; i < end; i++) {
    const line = lines[i]
    if (isBlankOrComment(line)) continue
    if (indentOf(line) < indent) break
    const m = indentOf(line) === indent && line.match(/^\s*([A-Za-z0-9_-]+):/)
    if (m) {
      if (out.length) out[out.length - 1].end = i
      out.push({ name: m[1], start: i, end })
    }
  }
  return out
}

function parseJobs(text) {
  const lines = text.split('\n')
  const jobsAt = lines.findIndex((l) => /^jobs:\s*$/.test(l))
  assert.ok(jobsAt >= 0, 'no top-level jobs: key')
  const jobs = children(lines, jobsAt + 1, lines.length, 2)
  return jobs.map((job) => {
    const keys = children(lines, job.start + 1, job.end, 4)
    const stepsKey = keys.find((k) => k.name === 'steps')
    const steps = []
    if (stepsKey) {
      for (let i = stepsKey.start + 1; i < stepsKey.end; i++) {
        if (/^ {6}- /.test(lines[i])) {
          if (steps.length) steps[steps.length - 1].end = i
          steps.push({ start: i, end: stepsKey.end })
        }
      }
    }
    return {
      name: job.name,
      keys: keys.map((k) => k.name),
      steps: steps.map((s) => {
        const body = lines.slice(s.start, s.end)
        // The comment block that sits directly above the step.
        const comment = []
        for (let i = s.start - 1; i > stepsKey.start && /^\s*#/.test(lines[i]); i--) comment.unshift(lines[i])
        const name = (body.join('\n').match(/name:\s*(.+)/) || [, `line ${s.start + 1}`])[1].trim()
        return { name, body, comment: comment.join('\n') }
      }),
    }
  })
}

// Lines a step runs, without comments and without `echo` lines (an error message may name
// the flag without running it).
const commandLines = (step) => step.body.filter((l) => !/^\s*#/.test(l) && !/^\s*echo\b/.test(l)).join('\n')

const INSTALLS_SYSTEM_PACKAGES =
  /\bapt(-get)?\s+(-\S+\s+)*(install|update|upgrade)\b|playwright\s+install-deps\b|--with-deps\b/

test('there is at least one workflow to check', () => {
  assert.ok(files.length > 0, `no workflow files in ${DIR}`)
})

for (const file of files) {
  const jobs = parseJobs(readFileSync(join(DIR, file), 'utf8'))

  test(`${file}: the line reader finds the jobs and their steps`, () => {
    assert.ok(jobs.length > 0, 'no jobs found')
    for (const job of jobs)
      assert.ok(job.steps.length > 0 || job.keys.includes('uses'), `${job.name}: no steps found`)
  })

  for (const job of jobs) {
    // A job that calls a reusable workflow (`uses:` at job level) cannot take timeout-minutes;
    // the called workflow's own jobs carry the limits.
    if (!job.keys.includes('uses'))
      test(`${file}: job "${job.name}" has timeout-minutes`, () => {
        assert.ok(
          job.keys.includes('timeout-minutes'),
          `job "${job.name}" has no timeout-minutes, so a hung step can hold it for six hours`,
        )
      })

    for (const step of job.steps.filter((s) => INSTALLS_SYSTEM_PACKAGES.test(commandLines(s)))) {
      test(`${file}: "${job.name}" step "${step.name}" installs system packages only with a reason and a limit`, () => {
        assert.match(
          step.comment,
          /needs apt because/i,
          `step "${step.name}" installs system packages; a comment directly above it must say why: "This step needs apt because ..." (the browser tests are set up not to need it)`,
        )
        assert.ok(
          step.body.some((l) => /^ {8}timeout-minutes:\s*\d+/.test(l)),
          `step "${step.name}" installs system packages and has no timeout-minutes of its own`,
        )
      })
    }
  }
}

test('the check for system-package installs recognises the forms it is meant to catch', () => {
  for (const cmd of [
    'npx playwright install --with-deps chromium',
    'npx --no-install playwright install --with-deps --only-shell chromium',
    'npx --no-install playwright install-deps chromium',
    'sudo apt-get install -y libnss3',
    'sudo apt-get -y update',
    'sudo apt install libgbm1',
    'npx --no-install playwright install \\\n            --with-deps chromium',
  ]) {
    assert.match(cmd, INSTALLS_SYSTEM_PACKAGES, cmd)
  }
  for (const cmd of ['npx --no-install playwright install --only-shell chromium', 'npm run test:e2e']) {
    assert.doesNotMatch(cmd, INSTALLS_SYSTEM_PACKAGES, cmd)
  }
})

test('the line reader sees a job that calls a reusable workflow, which takes no timeout-minutes', () => {
  const [job] = parseJobs('jobs:\n  call:\n    uses: ./.github/workflows/other.yml\n')
  assert.equal(job.name, 'call')
  assert.ok(job.keys.includes('uses'))
})
