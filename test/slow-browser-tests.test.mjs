// scripts/ci/slow-browser-tests.mjs lists the browser tests of a run of the workflow that took
// longest, from the run's log. The workflow never runs it, and no log of a run is kept in the
// repository, so this holds it to a log it makes up here, written the way GitHub writes one:
// a job's name and its step before each line, a mark before a job's first time, colours in the
// runner's own lines, and Playwright's line for every test, with a time in milliseconds, in
// seconds or in tenths of a minute. Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPT = join(root, 'scripts', 'ci', 'slow-browser-tests.mjs')
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })

/** A job's lines as `gh run view --log` writes them. */
const job = (name, lines) => lines.map((text, at) =>
  `${name}\tUNKNOWN STEP\t${at ? '' : '﻿'}2026-12-07T07:28:${String(10 + at).padStart(2, '0')}.5041890Z ${text}`).join('\n') + '\n'
const SEVEN = job('browser-tests (7)', [
  'Current runner version: \'2.338.2\'',
  '##[group]Run npm run test:e2e -- --shard=7/19',
  '\u001b[36;1mnpm run test:e2e -- --shard=7/19\u001b[0m',
  'Running 6 tests using 2 workers, shard 7 of 19',
  '  ✓    1 [desktop] › e2e/plates.spec.ts:10:1 › a quick look (812ms)',
  '  ✓    2 [desktop] › e2e/plates.spec.ts:20:1 › every credit in every language (6.1m)',
  '  -    3 [desktop] › e2e/plates.spec.ts:30:1 › a test for a phone',
  '  ✓    4 [desktop] › e2e/plates.spec.ts:40:3 › a group of tests › a test with a time in its name (2.5s) (45.1s)',
  '  ✘    5 [desktop] › e2e/maps.spec.ts:50:1 › a test that failed (1.2m)',
  '  ✓    6 [phone] › e2e/plates.spec.ts:20:1 › every credit in every language (59.9s)',
  '  1 failed',
  '  1 skipped',
  '  4 passed (7.4m)',
])
const EIGHT = job('browser-tests (8)', [
  '  ✓    1 [phone] › e2e/maps.spec.ts:60:1 › the maps of every bird (2.0m)',
  '  ✓    2 [phone] › e2e/maps.spec.ts:70:1 › one map (30.0s)',
])

test('the slow browser tests of a run are read from its log', () => {
  const folder = mkdtempSync(join(tmpdir(), 'slow-browser-tests-'))
  try {
    writeFileSync(join(folder, 'run.log'), SEVEN + EIGHT)
    const { status, stdout, stderr } = run(join(folder, 'run.log'))
    assert.equal(status, 0, stderr)
    const [byJob, slow, files] = stdout.split('\n\n').map(part => part.split('\n').filter(Boolean))
    // Each job with the tests that ran in it and their minutes together: a skipped test is none.
    assert.deepEqual(byJob.slice(1).map(line => line.trim().split(/\s+/).slice(0, 2).join(' ')), ['5 9.1', '2 2.5', '7 11.6'])
    assert.match(byJob[1], /browser-tests \(7\)$/)
    assert.match(byJob[2], /browser-tests \(8\)$/)
    // Every test of a minute or more, the longest first, with its job, its screen and its file.
    assert.match(slow[0], /^tests of 60 s or more: 3 \(9\.3 of the 11\.6 minutes\)$/)
    assert.deepEqual(slow.slice(1).map(line => line.trim()), [
      '366 s  browser-tests (7)  [desktop] plates.spec.ts › every credit in every language',
      '120 s  browser-tests (8)  [phone] maps.spec.ts › the maps of every bird',
      '72 s  browser-tests (7)  [desktop] maps.spec.ts › a test that failed  (failed)',
    ])
    // A file's tests on one screen together, where they came to two minutes or more.
    assert.match(files[0], /: 2$/)
    assert.deepEqual(files.slice(1).map(line => line.trim()), [
      '6.9 minutes,   3 tests, the longest 366 s  [desktop] plates.spec.ts',
      '2.5 minutes,   2 tests, the longest 120 s  [phone] maps.spec.ts',
    ])

    // Another line than a minute: the time in a test's own name is not its time.
    const lower = run(join(folder, 'run.log'), '--over=40')
    assert.match(lower.stdout, /^tests of 40 s or more: 5 /m)
    assert.match(lower.stdout, / 45 s {2}browser-tests \(7\) {2}\[desktop\] plates\.spec\.ts › a group of tests › a test with a time in its name \(2\.5s\)$/m)

    // The log of one job as the run's page saves it has no job's name before its lines: the file names the job.
    const bare = SEVEN.replace(/^[^\t]*\t[^\t]*\t/gm, '')
    writeFileSync(join(folder, 'seven.txt'), bare)
    writeFileSync(join(folder, 'eight.log'), EIGHT)
    const two = run(join(folder, 'seven.txt'), join(folder, 'eight.log'))
    assert.equal(two.status, 0, two.stderr)
    assert.match(two.stdout, /^ +5 +9\.1 {2}.*seven\.txt$/m)
    assert.match(two.stdout, /^tests of 60 s or more: 3 /m)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('it says how it is called, and when a log holds no browser test', () => {
  const none = run()
  assert.equal(none.status, 2)
  assert.match(none.stderr, /^usage: /)
  const folder = mkdtempSync(join(tmpdir(), 'slow-browser-tests-'))
  try {
    writeFileSync(join(folder, 'build.log'), job('build', ['##[group]Run npm run lint', 'All files pass linting.']))
    const empty = run(join(folder, 'build.log'))
    assert.equal(empty.status, 1)
    assert.match(empty.stderr, /^no line of a browser test in /)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
