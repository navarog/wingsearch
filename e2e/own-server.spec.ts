import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { Route, test, expect } from '@playwright/test'
import { fromOwnServer, ownServerAnswered, unansweredSentence, watchOwnServer } from './own-server'

// own-server.ts is what a handler asks the tests' own server through. When that server does not answer, the
// test has to fail, once and with one sentence, and a test of the suite cannot fail and be green. So the first
// test here starts a run of its own: the tests of own-server.planted.ts, with the guard of fixtures.ts and the
// stand-in of the count as every spec has them, against a server made here that does not answer for some
// files, each in another way. It reads from that run's report how each of those tests ended.
//
// This spec opens no page itself, so it has the plain `test` and no guard.

const ROOT = join(__dirname, '..')

/**
 * The page, one file that is answered, and four that are not: the connection is closed, it is reset, it ends
 * when a fiftieth of the answer has been sent, and no answer ever comes.
 */
const planted = () => createServer((request, response) => {
  const file = new URL(request.url, 'http://localhost').pathname
  if (file === '/wingsearch/hangs-up.json') return request.socket.destroy()
  if (file === '/wingsearch/resets.json') return request.socket.resetAndDestroy()
  if (file === '/wingsearch/cut-short.json') return response.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': 100_000 })
    .write(' '.repeat(2_000), () => request.socket.destroy())
  if (file === '/wingsearch/silent.json') return
  if (file === '/wingsearch/') return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    .end('<!doctype html><link rel="icon" href="data:,"><title>A page of the test</title>')
  if (file === '/wingsearch/answered.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
  response.writeHead(404).end()
})

interface Ended { status: string, errors: string[] }

/** The run is over in a few seconds. One that is not over by now is ended, and the test says what it wrote. */
const RUN_ENDS_WITHIN = 40_000

/**
 * The run of the planted tests against `site`, with `gone` for an address no server listens at: how it ended,
 * what it wrote, and each test's end by its title.
 */
async function plantedRun(site: string, gone: string, folder: string) {
  const report = join(folder, 'report.json')
  // The run is a run of its own: it is not a worker of this one, and it writes its report where this test reads it.
  const env = { ...process.env, PLANTED_SITE: site, PLANTED_GONE: gone, PLANTED_OUTPUT: join(folder, 'output'), PLAYWRIGHT_JSON_OUTPUT_FILE: report }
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
 * The one error of a test whose server did not answer: the sentence, letter for letter, with each file's
 * address and, after it, the error's words, held to the pattern that is given for them.
 */
const sentenceFor = (...files: [address: string, words: string][]) =>
  new RegExp('^Error: ' + escaped(unansweredSentence(files.map((_, at) => `FILE${at} (WORDS${at})`)))
    .replace(/FILE(\d)/g, (_, at) => escaped(files[at][0])).replace(/WORDS(\d)/g, (_, at) => files[at][1]) + '$')

/**
 * The words of a connection that the server ended. They are the system's ("socket hang up (ECONNRESET)",
 * "read ECONNRESET"), so they are held to naming the reset and to nothing else.
 */
const RESET = 'route\\.fetch: [^,]*ECONNRESET\\)?'

test('a test whose server does not answer for a handler\'s request fails once, with the sentence', async ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'the run this test starts has one size of its own')
  // The limit is the run's own (RUN_ENDS_WITHIN) and ten seconds. The run took 6.9 s on 8 Dec 2026, on a
  // machine of 64 cores under a load of 24: each of its eight failing tests ends its worker, and the next test
  // starts a new one. With a fault that leaves a page without an answer each of those tests waits two seconds
  // for one, and the run takes about twenty; this test's limit is past the run's so that it can say so.
  test.setTimeout(RUN_ENDS_WITHIN + 10_000)
  const server = planted()
  await new Promise<void>(listening => server.listen(0, '127.0.0.1', listening))
  const site = `http://127.0.0.1:${(server.address() as AddressInfo).port}/wingsearch/`
  // An address at which no server listens: that of a server that listened a moment ago and is closed.
  const closed = createServer()
  await new Promise<void>(listening => closed.listen(0, '127.0.0.1', listening))
  const nobody = `127.0.0.1:${(closed.address() as AddressInfo).port}`
  await new Promise(ended => closed.close(ended))
  const gone = `http://${nobody}/wingsearch/gone.json`
  try {
    const { code, wrote, ends } = await plantedRun(site, gone, testInfo.outputPath('planted'))
    expect([...ends.keys()], `the tests of the run, which wrote: ${wrote}`).toEqual([
      'a handler of the page asks, and the server hangs up',
      'the stand-in of the count asks, and the connection is reset',
      'two files of one test',
      'the answer is cut short',
      'the server is gone',
      'the server stays silent',
      'a handler asks for something that is no address',
      'a test without the guard',
      'every file is answered',
    ])
    expect(code, 'the run ends as a run with failed tests ends').toBe(1)

    /** The test of that title failed, with one error: the sentence for `files`. */
    const failedWithTheSentence = (title: string, ...files: [address: string, words: string][]) => {
      const end = ends.get(title)
      expect(end.status, title).toBe('failed')
      expect(end.errors, `${title}: one error, and no second one of the guard about the same request`).toHaveLength(1)
      expect(end.errors[0], title).toMatch(sentenceFor(...files))
      return end.errors[0]
    }

    const hungUp = failedWithTheSentence('a handler of the page asks, and the server hangs up', [`${site}hangs-up.json`, RESET])
    expect(hungUp).toContain(`did not answer for ${site}hangs-up.json (route.fetch: `)
    expect(hungUp).toContain('the page was told that this request failed')
    failedWithTheSentence('the stand-in of the count asks, and the connection is reset', [`${site}resets.json`, RESET])
    expect(failedWithTheSentence('two files of one test', [`${site}hangs-up.json`, RESET], [`${site}resets.json`, RESET]))
      .toContain('the page was told that these requests failed')
    // The three other ways in which a server does not answer, each by the words Playwright has for it.
    failedWithTheSentence('the answer is cut short', [`${site}cut-short.json`, 'route\\.fetch: aborted'])
    failedWithTheSentence('the server is gone', [gone, `route\\.fetch: connect ECONNREFUSED ${escaped(nobody)}`])
    failedWithTheSentence('the server stays silent', [`${site}silent.json`, 'route\\.fetch: Timeout 500ms exceeded\\.'])

    /** The test of that title failed as a test fails without the helper: on the error of `route.fetch`, thrown in the handler. */
    const failedAsBefore = (title: string, words: RegExp) => {
      const end = ends.get(title)
      expect(end.status, title).toBe('failed')
      expect(end.errors[0], title).toMatch(words)
      expect(end.errors.filter(error => error.includes('own server did not answer')), `${title}: the sentence`).toEqual([])
    }
    // A handler's own mistake is no silence of the server's, and without the guard nothing would read a note.
    failedAsBefore('a handler asks for something that is no address', /^TypeError: route\.fetch: Invalid URL$/)
    failedAsBefore('a test without the guard', /^Error: route\.fetch: socket hang up \(ECONNRESET\)$/)

    expect(ends.get('every file is answered'), 'a test whose server answers is left alone').toEqual({ status: 'passed', errors: [] })
  } finally {
    server.closeAllConnections()
    await new Promise(ended => server.close(ended))
  }
})

test('the sentence names three files and counts the others', () => {
  const end = ': the page was told that these requests failed, whatever else this test reports may come of that, '
    + 'and "When the tests\' own server does not answer" in e2e/README.md says what it means.'
  expect(unansweredSentence(['a (1)', 'b (2)', 'c (3)'])).toBe(`The tests' own server did not answer for a (1), and for b (2), and for c (3)${end}`)
  expect(unansweredSentence(['a (1)', 'b (2)', 'c (3)', 'd (4)', 'e (5)']))
    .toBe(`The tests' own server did not answer for a (1), and for b (2), and for c (3), and for 2 more${end}`)
})

/** A route whose request for the server fails with `error`, and how often the page was told so. */
const failing = (error: Error) => {
  const told: string[] = []
  const route = {
    fetch: async () => { throw error },
    abort: async (code: string) => { told.push(code) },
    request: () => ({ url: () => 'http://127.0.0.1/wingsearch/a-file.json' }),
  } as unknown as Route
  return { route, told }
}

/** An error as Node and Playwright make it: its words, and its code or its name where it has one. */
const error = (words: string, more: { code?: string, name?: string } = {}) => Object.assign(new Error(words), more)

test('which errors say that the server did not answer', async ({}, testInfo) => {
  const silence = [
    error('route.fetch: socket hang up (ECONNRESET)', { code: 'ECONNRESET' }),
    error('route.fetch: connect ECONNREFUSED 127.0.0.1:4173', { code: 'ECONNREFUSED' }),
    error('route.fetch: getaddrinfo EAI_AGAIN a-host', { code: 'EAI_AGAIN' }),
    error('route.fetch: Timeout 30000ms exceeded.', { name: 'TimeoutError' }),
    error('route.fetch: aborted\nCall log:\n  - → GET http://127.0.0.1/wingsearch/a-file.json'),
  ]
  for (const lost of silence) {
    watchOwnServer(testInfo)
    const { route, told } = failing(lost)
    expect(await fromOwnServer(route), lost.message).toBeNull()
    expect(told, `${lost.message}: the page is told once that its request failed`).toEqual(['failed'])
    expect(() => ownServerAnswered(testInfo), lost.message)
      .toThrow(unansweredSentence([`http://127.0.0.1/wingsearch/a-file.json (${lost.message.split('\n')[0]})`]))
  }

  // No fault of the server's: a context that was closed while its handler waited, a mistake in what was asked
  // (Node's own codes begin with ERR_), and an error that only has the word in it.
  const other = [
    error('route.fetch: Request context disposed.'),
    error('route.fetch: Invalid URL', { code: 'ERR_INVALID_URL' }),
    error('route.fetch: the request was aborted by the test'),
  ]
  for (const thrown of other) {
    watchOwnServer(testInfo)
    const { route, told } = failing(thrown)
    await expect(fromOwnServer(route), thrown.message).rejects.toBe(thrown)
    expect(told, `${thrown.message}: the page is told nothing`).toEqual([])
    expect(() => ownServerAnswered(testInfo), thrown.message).not.toThrow()
  }
})

test('for a test that no guard watches the error is thrown on, as it was before there was a helper', async ({}, testInfo) => {
  const lost = error('route.fetch: socket hang up (ECONNRESET)', { code: 'ECONNRESET' })
  // This test has the plain `test`: nothing would read what the helper wrote down, and it would pass.
  const before = failing(lost)
  await expect(fromOwnServer(before.route)).rejects.toBe(lost)
  expect(before.told).toEqual([])

  // And once the guard has looked, it watches no longer.
  watchOwnServer(testInfo)
  expect(() => ownServerAnswered(testInfo)).not.toThrow()
  const after = failing(lost)
  await expect(fromOwnServer(after.route)).rejects.toBe(lost)
  expect(after.told).toEqual([])
  expect(() => ownServerAnswered(testInfo)).not.toThrow()
})
