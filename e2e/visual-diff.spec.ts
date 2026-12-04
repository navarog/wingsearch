import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { AddressInfo, createServer as createListener, Server } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'

// visual-diff.mjs is a tool of its own, not a test of the site: it shoots two builds and compares
// the pictures. Like the tests it must reach no server but its own, and a build whose page asks
// another host must not pass for one that does not. This runs the script on two small stand-in
// sites, so it needs no build of the app and takes seconds; it does not look at the site at all.
//
// "Another host" here is a server this test starts on the same machine and counts requests on:
// nothing leaves the machine whether the script refuses the request or not.

// Once is enough: the script chooses its own window sizes.
test.skip(({ isMobile }) => isMobile, 'runs in the desktop project only')

const ROOT = join(__dirname, '..')

/**
 * A port that is free, with the next one free too: the script serves its two sites on a port and
 * on the one after it. The machine is asked each time, and no port is written down here, so two
 * runs of the tests on one machine do not meet on the same ports.
 */
async function freePair() {
  const hold = (port: number) => new Promise<Server | null>(held => {
    const listener = createListener()
    listener.once('error', () => held(null))
    listener.listen(port, '127.0.0.1', () => held(listener))
  })
  const release = (listener: Server) => new Promise<void>(released => listener.close(() => released()))
  for (let attempt = 0; attempt < 50; attempt++) {
    const first = await hold(0)
    if (!first) continue
    const port = (first.address() as AddressInfo).port
    const second = port < 65535 ? await hold(port + 1) : null
    await release(first)
    if (second) {
      await release(second)
      return port
    }
  }
  throw new Error('found no two free ports in a row')
}

/** What the "home-desktop" view waits for, and nothing else of the app. */
const page = (extra = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>stand-in</title></head>
<body><app-search>search</app-search><div class="card-grid"><div class="card-tile">a card</div></div>${extra}</body></html>
`

interface Run { code: number, output: string, summary: string, results: { offSite: { base: string[], head: string[] } }[] }

/** Runs the script on one view of two sites; resolves to its exit code, what it printed and what it wrote. */
async function compare(base: string, head: string, out: string) {
  const env = { ...process.env, VISUAL_DIFF_PORT: String(await freePair()), VISUAL_DIFF_VIEWS: 'home-desktop' }
  return new Promise<Run>(done => {
    execFile(process.execPath, ['e2e/visual-diff.mjs', base, head, out], { cwd: ROOT, env }, (error, stdout, stderr) => {
      const read = (file: string) => {
        try {
          return readFileSync(join(out, file), 'utf8')
        } catch {
          return ''
        }
      }
      // A number for an exit code; a failure to start at all has none.
      const code = !error ? 0 : typeof error.code === 'number' ? error.code : -1
      done({ code, output: stdout + stderr, summary: read('summary.md'), results: JSON.parse(read('summary.json') || '[]') })
    })
  })
}

test('the visual comparison refuses a request to another host, names it, and ends with an error', async () => {
  test.setTimeout(180_000)
  const dir = mkdtempSync(join(tmpdir(), 'visual-diff-'))
  const asked: string[] = []
  const other = createServer((request, response) => {
    asked.push(request.url)
    response.writeHead(200, { 'Content-Type': 'image/gif' })
    response.end()
  })
  // On a port the machine picks, for the same reason as above.
  await new Promise<void>(listening => other.listen(0, '127.0.0.1', listening))
  const OTHER = `http://127.0.0.1:${(other.address() as AddressInfo).port}`
  try {
    for (const site of ['own', 'asks']) {
      // Hidden, so the two pictures are the same and only the request tells the sites apart.
      const extra = site === 'asks' ? `<img src="${OTHER}/pixel.gif" alt="" hidden>` : ''
      for (const file of ['index.html', '404.html']) writeFileSync(join(mkdirOnce(dir, site), file), page(extra))
    }
    const [own, asks] = [join(dir, 'own'), join(dir, 'asks')]

    // Two sites that ask nobody: nothing to report.
    const clean = await compare(own, own, join(dir, 'out-clean'))
    expect(clean.output).toContain('0 of 1 views changed')
    expect(clean.code, clean.output).toBe(0)
    expect(clean.results.map(result => result.offSite)).toEqual([{ base: [], head: [] }])

    // The head asks another host. The pictures do not differ, and the run fails all the same.
    const head = await compare(own, asks, join(dir, 'out-head'))
    expect(head.output).toContain('0 of 1 views changed')
    expect(head.code, head.output).toBe(1)
    expect(head.output).toContain(`head build: ${OTHER}/pixel.gif`)
    expect(head.summary).toContain(`head build: \`${OTHER}/pixel.gif\``)
    expect(head.results.map(result => result.offSite)).toEqual([{ base: [], head: [`${OTHER}/pixel.gif`] }])

    // The base is held to the same rule.
    const base = await compare(asks, own, join(dir, 'out-base'))
    expect(base.code, base.output).toBe(1)
    expect(base.output).toContain(`base build: ${OTHER}/pixel.gif`)

    // Refused, not just reported: the other host never heard from either run.
    expect(asked, 'requests that reached the other host').toEqual([])
  } finally {
    other.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

function mkdirOnce(parent: string, name: string) {
  const dir = join(parent, name)
  mkdirSync(dir, { recursive: true })
  return dir
}
