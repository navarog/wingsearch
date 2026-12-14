// The stamp of a build: its day and minute in UTC and, where the build knows it, the short id of
// the commit it was made from. Every script of package.json that builds the site hands it to the
// builder as the value of SITE_STAMP (`ng build --define`), and the page's foot shows it as the
// version a visitor is on (src/app/site-stamp.ts).
//
//   node tools/site-stamp.mjs     ->  2026-12-13 17:24 UTC, be40cd5
//
// The commit is the one that is checked out where the build runs, which in the workflow is the
// commit the job has checked out. On a machine without git, or outside a checkout, the stamp is
// the time alone. Nothing is written anywhere: the stamp is one line on the standard output.
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The stamp's form: what a test holds a build's stamp to. */
export const STAMP = /\d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC(?:, [0-9a-f]{7})?/

/**
 * The first seven characters of a commit's whole id, or nothing where `id` is no such id. Not git's
 * own short id: git makes that longer where seven characters name two things of a repository, and a
 * stamp is held to seven.
 */
export function short(id) {
  return /^[0-9a-f]{40,64}$/.test(id) ? id.slice(0, 7) : ''
}

/** The short id of the commit that is checked out in `folder`, or nothing where git does not say. */
export function commit(folder) {
  try {
    return short(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim())
  } catch {
    return ''
  }
}

/** The stamp of a build that is made at `when` from the commit `id`. */
export function stamp(when = new Date(), id = commit(dirname(fileURLToPath(import.meta.url)))) {
  const time = when.toISOString()
  return `${time.slice(0, 10)} ${time.slice(11, 16)} UTC${id ? ', ' + id : ''}`
}

/**
 * Whether this file was started as a command. By the files' real paths: started by a path that has a
 * link in it, a comparison of the two as they are written says no, and the build would be handed an
 * empty stamp without a word.
 */
function startedAsCommand() {
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (process.argv[1] && startedAsCommand()) console.log(stamp())
