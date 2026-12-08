// The browser tests are served by a server of their own, e2e/pages-server.mjs, and some of their handlers ask
// that server themselves, for a file they answer a page with. On 7 Dec 2026 such a request was lost: the
// server closed a connection that had been kept open for five seconds without work, in the moment the next
// request was written on it, and the deploy of that day failed.
//
// So the server never closes a connection that is kept open and has nothing to do, and this holds it to that:
// it says so by not naming a time (`Keep-Alive: timeout=5` is what Node's server says by default), and a
// connection that has waited longer than the default's time is still open and takes the next request.
//
// Run with `npm run test:data`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../e2e/pages-server.mjs'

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
