#!/usr/bin/env node
// Writes src/app/daily/daily-schedule.pinned.json: what the bird of each daily puzzle is, as a
// number per day and not as a name, for daily-schedule.spec.ts to hold the schedule to.
//
//   node scripts/daily/pin-schedule.mjs            # write the file
//   node scripts/daily/pin-schedule.mjs --check    # say what would change, write nothing
//
// Run it when the card data gains a bird (after giving the bird a date in ADDED_LATER of
// src/app/daily/daily-schedule.ts) or loses one. It refuses to change a day that players have
// seen or will see within 30 days: such a change means the new data moved the schedule, and the
// way to keep it is KNOWN_AS (a corrected scientific name) or a later date in ADDED_LATER.
// `--force` writes it all the same, for the day the schedule is changed on purpose.
//
// It reads the schedule's own TypeScript, which Node runs as it is from version 22.18 on.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { poolOf, schedule, pinOf, puzzleNumber, dateOf } from '../../src/app/daily/daily-schedule.ts'

// Three times through the deck and a little more: the days up to the spring of 2031.
const DAYS = 1700
const KEEP_AHEAD = 30

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const file = join(root, 'src', 'app', 'daily', 'daily-schedule.pinned.json')
const master = JSON.parse(readFileSync(join(root, 'src', 'assets', 'data', 'master.json'), 'utf8'))

const pool = poolOf(master)
const picks = schedule(pool, DAYS).map((key, i) => pinOf(i + 1, key))
const before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).picks : []
const today = puzzleNumber(new Date())
const firstChange = picks.findIndex((pin, i) => i < before.length && before[i] !== pin) + 1

if (!firstChange && before.length === picks.length) {
  console.log(`pin-schedule: ${picks.length} days pinned, nothing to change`)
  process.exit(0)
}
if (firstChange) {
  console.log(`pin-schedule: the bird of No. ${firstChange} (${dateOf(firstChange)}) and of later days is not the one pinned`)
  if (firstChange <= today + KEEP_AHEAD && !process.argv.includes('--force')) {
    console.error(`pin-schedule: that day is within ${KEEP_AHEAD} days of today (No. ${today}) or before it, so players have seen it or `
      + 'are about to. Give a new bird a later date in ADDED_LATER, or a corrected scientific name its old one in KNOWN_AS. Not written.')
    process.exit(1)
  }
}
if (process.argv.includes('--check')) {
  console.log('pin-schedule: --check, nothing written')
  process.exit(firstChange ? 1 : 0)
}
const about = 'What the bird of each daily puzzle is, from No. 1 on, as a number and not as a name. '
  + 'Written by scripts/daily/pin-schedule.mjs; do not edit by hand.'
writeFileSync(file, JSON.stringify({ about, birds: pool.length, picks }).replace('"picks":[', '"picks":[\n').replace(/,(?=\d)/g, ',\n').replace(/\]\}$/, '\n]}\n'))
console.log(`pin-schedule: pinned ${picks.length} days over a pool of ${pool.length} birds`)
