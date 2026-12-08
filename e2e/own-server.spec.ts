import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { Route, test, expect } from '@playwright/test'
import { fromOwnServer, ownServerAnswered, unansweredSentence } from './own-server'

// own-server.ts is what a handler asks the tests' own server through. When that server does not answer, the
// test has to fail, once and with one sentence, and a test of the suite cannot fail and be green. So the first
// test here starts a run of its own: the tests of own-server.planted.ts, with the guard of fixtures.ts and the
// stand-in of the count as every spec has them, against a server made here that ends the connection without an
// answer for two files. It reads from that run's report how each of those tests ended.
//
// This spec opens no page itself, so it has the plain `test` and no guard.

const ROOT = join(__dirname, '..')

/** The page, one file that is answered, and two for which the connection is ended: closed, and reset. */
const planted = () => createServer((request, response) => {
  const file = new URL(request.url, 'http://localhost').pathname
  if (file === '/wingsearch/hangs-up.json') return request.socket.destroy()
  if (file === '/wingsearch/resets.json') return request.socket.resetAndDestroy()
  if (file === '/wingsearch/') return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    .end('<!doctype html><link rel="icon" href="data:,"><title>A page of the test</title>')
  if (file === '/wingsearch/answered.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
  response.writeHead(404).end()
})

interface Ended { status: string, errors: string[] }

/** The run is over in a few seconds. One that is not over by now is ended, and the test says what it wrote. */
const RUN_ENDS_WITHIN = 40_000

/** The run of the planted tests against `site`: how it ended, what it wrote, and each test's end by its title. */
async function plantedRun(site: string, folder: string) {
  const report = join(folder, 'report.json')
  // The run is a run of its own: it is not a worker of this one, and it writes its report where this test reads it.
  const env = { ...process.env, PLANTED_SITE: site, PLANTED_OUTPUT: join(folder, 'output'), PLAYWRIGHT_JSON_OUTPUT_FILE: report }
  for (const name of ['TEST_WORKER_INDEX', 'TEST_PARALLEL_INDEX', 'PLAYWRIGHT_TEST_BASE_URL']) delete env[name]
  const run = spawn(process.execPath, [require.resolve('@playwright/test/cli'), 'test', '--config', join(__dirname, 'own-server.planted.config.ts')],
    { cwd: ROOT, env })
  let wrote = ''
  run.stdout.on('data', chunk => { wrote += chunk })
  run.stderr.on('data', chunk => { wrote += chunk })
  const limit = setTimeout(() => run.kill('SIGKILL'), RUN_ENDS_WITHIN)
  try {
    const code = await new Promise<number | null>((ended, failed) => { run.once('error', failed); run.once('close', ended) })
    const ends = new Map<string, Ended>()
    const read = (suite: { specs?: any[], suites?: any[] }) => {
      for (const spec of suite.specs ?? []) {
        const result = spec.tests[0].results.at(-1)
        // The first line of an error is what it says; the lines after it show where it was thrown.
        ends.set(spec.title, { status: result.status, errors: result.errors.map(error => error.message.replace(/\u001b\[[0-9;]*m/g, '').split('\n')[0]) })
      }
      (suite.suites ?? []).forEach(read)
    }
    try { JSON.parse(readFileSync(report, 'utf8')).suites.forEach(read) } catch { /* no report: the run says why in what it wrote */ }
    return { code, wrote, ends }
  } finally {
    clearTimeout(limit)
  }
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The one error of a test whose server did not answer for `files`: the sentence, letter for letter, with the
 * error's words in it. Those are the system's ("socket hang up (ECONNRESET)", "read ECONNRESET"), so they are
 * held to naming the reset and to nothing else.
 */
const sentenceFor = (site: string, ...files: string[]) =>
  new RegExp('^Error: ' + escaped(unansweredSentence(files.map(file => `${site}${file} (WORDS)`))).replaceAll('WORDS', 'route\\.fetch: [^,]*ECONNRESET\\)?') + '$')

test('a test in which the server ends the connection of a handler\'s request fails once, with the sentence', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the run this test starts has one size of its own')
  // The limit is the run's own (RUN_ENDS_WITHIN) and ten seconds. The run took 3.5 s on 8 Dec 2026, on a busy
  // machine. Only with a fault that leaves each of its three failing tests waiting for its ten seconds does it
  // take 35 s, and the limit is this long so that this test can then say which of them waited.
  test.setTimeout(RUN_ENDS_WITHIN + 10_000)
  const server = planted()
  await new Promise<void>(listening => server.listen(0, '127.0.0.1', listening))
  const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/wingsearch/`
  try {
    const { code, wrote, ends } = await plantedRun(site, testInfo.outputPath('planted'))
    expect([...ends.keys()], `the tests of the run, which wrote: ${wrote}`).toEqual([
      'a handler of the page asks, and the server hangs up',
      'the stand-in of the count asks, and the connection is reset',
      'two files of one test',
      'every file is answered',
    ])
    expect(code, 'the run ends as a run with failed tests ends').toBe(1)

    const hungUp = ends.get('a handler of the page asks, and the server hangs up')
    expect(hungUp.status).toBe('failed')
    expect(hungUp.errors, 'one error, and no second one of the guard about the same request').toHaveLength(1)
    expect(hungUp.errors[0]).toMatch(sentenceFor(site, 'hangs-up.json'))
    expect(hungUp.errors[0]).toContain(`did not answer for ${site}hangs-up.json (route.fetch: `)
    expect(hungUp.errors[0]).toContain('the page was told that this request failed')

    const reset = ends.get('the stand-in of the count asks, and the connection is reset')
    expect(reset.status).toBe('failed')
    expect(reset.errors).toHaveLength(1)
    expect(reset.errors[0]).toMatch(sentenceFor(site, 'resets.json'))

    const two = ends.get('two files of one test')
    expect(two.status).toBe('failed')
    expect(two.errors).toHaveLength(1)
    expect(two.errors[0]).toMatch(sentenceFor(site, 'hangs-up.json', 'resets.json'))
    expect(two.errors[0]).toContain('the page was told that these requests failed')

    expect(ends.get('every file is answered'), 'a test whose server answers is left alone').toEqual({ status: 'passed', errors: [] })
  } finally {
    server.closeAllConnections()
    await new Promise(closed => server.close(closed))
  }
})

test('the sentence names three files and counts the others', () => {
  const end = ': the page was told that these requests failed, whatever else this test reports may come of that, '
    + 'and "When the tests\' own server does not answer" in e2e/README.md says what it means.'
  expect(unansweredSentence(['a (1)', 'b (2)', 'c (3)'])).toBe(`The tests' own server did not answer for a (1), and for b (2), and for c (3)${end}`)
  expect(unansweredSentence(['a (1)', 'b (2)', 'c (3)', 'd (4)', 'e (5)']))
    .toBe(`The tests' own server did not answer for a (1), and for b (2), and for c (3), and for 2 more${end}`)
})

test('an error that does not say the request failed is thrown on as it was, and nothing is written down', async ({}, testInfo) => {
  // What a handler gets when its context is closed while it waits: no fault of the server's.
  const closed = new Error('route.fetch: Request context disposed.')
  const route = {
    fetch: async () => { throw closed },
    abort: async () => { throw new Error('the page\'s request was answered as a failed one') },
    request: () => ({ url: () => 'http://127.0.0.1/wingsearch/' }),
  } as unknown as Route
  await expect(fromOwnServer(route)).rejects.toBe(closed)
  expect(() => ownServerAnswered(testInfo)).not.toThrow()
})
