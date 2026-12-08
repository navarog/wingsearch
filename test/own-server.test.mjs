// The browser tests are served by a server of their own, e2e/pages-server.mjs, and some of their handlers ask
// that server themselves, for a file they answer a page with. On 7 Dec 2026 such a request was lost: the
// server closed a connection that had been kept open for five seconds without work, in the moment the next
// request was written on it, and a browser test of the run that deploys `master` failed (e2e/README.md, "When
// the tests' own server does not answer"). Two things keep that from coming back, and this holds both:
//
// 1. The server never closes a connection that is kept open and has nothing to do. It says so by not naming a
//    time (`Keep-Alive: timeout=5` is what Node's server says by default), and a connection that has waited
//    longer than the default's time is still open and takes the next request.
// 2. No handler asks the server with `route.fetch` itself. Each asks through `fromOwnServer` of
//    e2e/own-server.ts, which tells the page that its request failed and fails the test with one sentence when
//    the server does not answer. What fails the test is the guard of e2e/fixtures.ts, which says at a test's
//    start that it watches the test and asks at its end. e2e/own-server.spec.ts holds that helper to what it
//    does, in a browser.
//
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../e2e/pages-server.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Node's server closes a kept connection after 5 s without work, or after 6 s where it adds its second of margin. */
const LONGER_THAN_THE_DEFAULT = 7000

/** One request on `socket`, and the head of its answer (the body of these answers comes with it). */
const asked = (socket, port) => new Promise((answered, failed) => {
  let got = ''
  const read = chunk => {
    got += chunk.toString('latin1')
    if (!got.includes('\r\n\r\n')) return
    socket.off('data', read)
    answered(got.split('\r\n\r\n')[0])
  }
  socket.on('data', read)
  socket.once('error', failed)
  socket.write(`GET /wingsearch/ HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\n\r\n`)
})

test('the server keeps a connection that has nothing to do', async () => {
  const site = mkdtempSync(join(tmpdir(), 'own-server-'))
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>A page of the test</title>')
  const server = await serve(site, 0)
  const { port } = server.address()
  const socket = connect({ host: '127.0.0.1', port })
  try {
    assert.equal(server.keepAliveTimeout, 0, 'e2e/pages-server.mjs sets the time after which it closes a kept connection to 0, which is never')
    let closed = false
    socket.once('close', () => { closed = true })
    const first = await asked(socket, port)
    assert.match(first, /^HTTP\/1\.1 200 /)
    assert.doesNotMatch(first, /^keep-alive:/im, 'the answer names a time after which the server closes the connection')
    await new Promise(waited => setTimeout(waited, LONGER_THAN_THE_DEFAULT))
    assert.equal(closed, false, `the server closed a connection that had nothing to do for ${LONGER_THAN_THE_DEFAULT} ms`)
    assert.match(await asked(socket, port), /^HTTP\/1\.1 200 /, 'the next request on the kept connection is answered')
  } finally {
    socket.destroy()
    await new Promise(ended => server.close(ended))
    rmSync(join(site, 'index.html'))
    rmdirSync(site)
  }
})

test('no handler of the browser tests asks the server with route.fetch itself', () => {
  const HELPER = 'own-server.ts'
  const found = []
  for (const name of readdirSync(join(root, 'e2e')).filter(name => /\.(ts|mjs)$/.test(name) && name !== HELPER)) {
    readFileSync(join(root, 'e2e', name), 'utf8').split('\n').forEach((line, at) => {
      if (/\.fetch\(/.test(line)) found.push(`e2e/${name}:${at + 1}: ${line.trim()}`)
    })
  }
  assert.deepEqual(found, [], 'a handler asks the tests\' own server through fromOwnServer of e2e/own-server.ts, '
    + 'which fails the test with one sentence when the server does not answer: `const response = await fromOwnServer(route); if (!response) return`')
  assert.match(readFileSync(join(root, 'e2e', HELPER), 'utf8'), /await route\.fetch\(asked\)/, 'the helper is where the server is asked')
  const guard = readFileSync(join(root, 'e2e', 'fixtures.ts'), 'utf8')
  assert.match(guard, /\n {4}ownServerAnswered\(testInfo\)\n {4}expect\(problems, /,
    'the guard of every test asks at the test\'s end whether the server answered, before it looks at what went wrong in the page')
  // The helper writes a failed request down only for a test whose guard has said that it watches: under any
  // other test nothing reads the note. So the guard says it before the test's own code runs.
  const watches = guard.indexOf('\n    watchOwnServer(testInfo)\n')
  assert.ok(watches > 0 && watches < guard.indexOf('\n    await use(guard)\n'),
    'the guard of every test says that it watches the test (watchOwnServer) before the test runs')
})
