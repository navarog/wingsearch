// The checks of the bird pages that need their pinned sources: the articles of Wikipedia and the items
// of Wikidata as they were fetched, and the scans of the books. Those are never in a repository, so the
// workflow does not run this: without BIRD_SIDE_SOURCES it is skipped and says so.
//
//   BIRD_SIDE_SOURCES=<folder> [NATURAL_EARTH_DIR=<folder>] npm run test:data
//
// scripts/bird-side/with-sources.py does the work (its head says what): the repository's own build
// makes the pages again from the sources and every file must be the file the repository has, and the
// build's checker reads every line against the sentence it rests on. It takes some minutes.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const root = new URL('..', import.meta.url).pathname
const sources = process.env.BIRD_SIDE_SOURCES

test('with the pinned sources: the pages are what the build makes of them, and every line stands in its source',
  { skip: !sources && 'needs BIRD_SIDE_SOURCES, the folder of the pinned sources (see scripts/bird-side/README.md)', timeout: 30 * 60 * 1000 }, () => {
    const done = spawnSync(process.env.PYTHON || 'python3', ['-I', '-B', 'scripts/bird-side/with-sources.py'], {
      cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    })
    assert.equal(done.status, 0, done.stdout + done.stderr)
    assert.match(done.stdout, /^1\. the generator made \d+ pages from the pinned sources; taken in, every one of the \d+ files is the file the repository has$/m)
    assert.match(done.stdout, /^2\. build\/page\/test_sections\.py: .*\| OK$/m)
  })
