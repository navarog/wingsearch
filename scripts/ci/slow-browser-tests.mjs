#!/usr/bin/env node
// Lists the browser tests of a run of the workflow that took longest, from the run's log alone:
// no checkout of the run's commit, no build, no browser.
//
//   gh run view <run id> --log > run.log
//   node scripts/ci/slow-browser-tests.mjs run.log [--over=<seconds>]
//
// The log is the text GitHub keeps of a run: `gh run view --log` writes every job's lines, each
// as `<job>\t<step>\t<time> <text>`, and the log of one job saved from the run's page has the
// time and the text alone. Either is read, and several files are read as one run. What is looked
// for is a line of Playwright's list reporter, which the browser tests print for every test:
//
//   ✓   12 [desktop] › e2e/plates.spec.ts:1210:5 › the title of the test (2.6m)
//
// It prints, for each job that ran browser tests, how many ran and the minutes they took together;
// every test that took a minute or more (--over=<seconds> for another line), the longest first,
// with its job; and each file's tests on one screen where they came to two minutes or more
// together, because a file's tests stand in a row in Playwright's list and so fall into the same
// shard or the next.
//
// When to run it: when a shard has become slow, after a pull request that adds a test with a loop
// in it, and before the number of shards is changed. A test of a minute or more is the first
// thing to look at: e2e/README.md ("How long a test may take") says what to do about one.
// Playwright prints a time of a minute or more to a tenth of a minute, so such a time is right
// to three seconds.
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const over = Number(args.find(arg => arg.startsWith('--over='))?.slice(7) ?? 60)
const files = args.filter(arg => !arg.startsWith('--'))
if (!files.length || !(over > 0)) {
  console.error('usage: node scripts/ci/slow-browser-tests.mjs <log of a run>... [--over=<seconds>]')
  process.exit(2)
}

const SECONDS = { ms: 0.001, s: 1, m: 60 }
const minutes = seconds => (seconds / 60).toFixed(1)
const jobs = new Map()
for (const file of files) {
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    // A job's name and its step, where the log has them; then the time, which a job's first line has a mark before.
    const line = raw.match(/^(?:([^\t]*)\t[^\t]*\t)?﻿?\d{4}-\d\d-\d\dT[\d:.]+Z (.*)$/)
    if (!line) continue
    // The runner colours some of its lines.
    const text = line[2].replace(/\u001b\[[\d;]*m/g, '')
    const test = text.match(/^ {2}([✓✘]) +\d+ \[(\w+)\] › e2e\/(\S+?):\d+:\d+ › (.*) \((\d+(?:\.\d+)?)(ms|s|m)\)$/)
    if (!test) continue
    const name = line[1] ?? file
    if (!jobs.has(name)) jobs.set(name, [])
    jobs.get(name).push({ job: name, failed: test[1] === '✘', screen: test[2], file: test[3], title: test[4], seconds: test[5] * SECONDS[test[6]] })
  }
}
if (!jobs.size) {
  console.error('no line of a browser test in ' + files.join(', '))
  process.exit(1)
}

const tests = [...jobs.values()].flat()
const sum = list => list.reduce((total, test) => total + test.seconds, 0)
console.log('tests that ran, and the minutes they took together, by job')
for (const [name, ran] of jobs) console.log(`  ${String(ran.length).padStart(5)} ${minutes(sum(ran)).padStart(6)}  ${name}`)
console.log(`  ${String(tests.length).padStart(5)} ${minutes(sum(tests)).padStart(6)}  in all`)

const slow = tests.filter(test => test.seconds >= over).sort((a, b) => b.seconds - a.seconds)
console.log(`\ntests of ${over} s or more: ${slow.length}${slow.length ? ` (${minutes(sum(slow))} of the ${minutes(sum(tests))} minutes)` : ''}`)
for (const test of slow)
  console.log(`  ${`${Math.round(test.seconds)} s`.padStart(6)}  ${test.job}  [${test.screen}] ${test.file} › ${test.title}${test.failed ? '  (failed)' : ''}`)

const rows = new Map()
for (const test of tests) {
  const name = `[${test.screen}] ${test.file}`
  if (!rows.has(name)) rows.set(name, [])
  rows.get(name).push(test)
}
const heavy = [...rows].filter(([, row]) => sum(row) >= 120).sort(([, a], [, b]) => sum(b) - sum(a))
console.log(`\na file's tests on one screen that came to two minutes or more together: ${heavy.length}`)
for (const [name, row] of heavy)
  console.log(`  ${minutes(sum(row)).padStart(5)} minutes, ${String(row.length).padStart(3)} tests, the longest ${Math.round(Math.max(...row.map(test => test.seconds)))} s  ${name}`)
