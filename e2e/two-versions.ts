// Two versions of the site for one browser test, without a second build, and a host that changes
// from the first to the second in the middle of a test.
//
// The suite has one build. A change of the site that is built and published changes few files: every
// page names its scripts by a hash, a build gives every script a new name, and the service worker's
// manifest (ngsw.json) lists each file with the hash of its content. `nextVersion` writes exactly those
// files into a folder of its own, which is laid over the build:
//
//   - every script of the page under a new name, with the names the scripts use for each other put
//     right and with the changes the caller asks for (`replace`: a text of the first version and the
//     text that takes its place, so that a test can tell the two versions apart on the page);
//   - index.html and every other page of the build that names those scripts, with the new names;
//   - ngsw.json: the first version's, with the entries of those files made anew and a new time;
//   - next-version.json: the scripts of the first version, which the second no longer has.
//
// Nothing of the build is changed. A second version that was made so and one that was really built
// were measured to reach a browser alike (a plain refresh every 5 s: the new version at the 4th or
// 5th refresh with either; December 2026).
//
// `versionsHost` serves a build under /wingsearch/ by the rules of pages-server.mjs (a path without
// an extension from its .html file, 404.html for the rest), and can serve a folder laid over the
// build in its place from a moment the test chooses (`publish`). It answers as GitHub Pages is known
// to: Cache-Control: max-age=600, an ETag, Last-Modified and 304 to a conditional request, so that
// the browser's own cache plays its part where a test sets no route. It writes down every request,
// can stop answering (a visit without a connection) and can answer single paths with a file of the
// test's own. It listens on 127.0.0.1 and on ::1, on a port the system gives it.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { IncomingMessage, Server, ServerResponse, createServer } from 'node:http'
import { AddressInfo } from 'node:net'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

const sha1 = (body: string) => createHash('sha1').update(body).digest('hex')
/** Eight characters, as the builder writes a hash into a file's name. */
const named = (text: string) => {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  return [...createHash('sha256').update(text).digest().subarray(0, 8)].map(byte => letters[byte % 32]).join('')
}

/** The pages of a build, as paths under its folder. */
function pages(dir: string, under = dir, found: string[] = []): string[] {
  for (const entry of readdirSync(under, { withFileTypes: true })) {
    const path = join(under, entry.name)
    if (entry.isDirectory()) pages(dir, path, found)
    else if (entry.name.endsWith('.html')) found.push(relative(dir, path).split(sep).join('/'))
  }
  return found
}

/** A script of the page, by its name in the build: the builder writes a hash of eight characters into it. */
const SCRIPT = /\b(?:main|polyfills|chunk)-[A-Z0-9]{8}\.js\b/g

export interface NextVersion {
  /** The files that were written, as paths under the folder. */
  changed: string[]
  /** The scripts of the first version that the second does not have. */
  gone: string[]
  /** The scripts' names, the first version's to the second's. */
  names: Record<string, string>
}

/**
 * Writes the second version of the build in `from` into the folder `to`, which is made and must hold
 * no second version yet. `replace` is a list of pairs, a text of the scripts and what takes its place;
 * each has to stand in a script at least once, or nothing would tell the two versions apart. `seed` is
 * part of the new names, so that two second versions of one build differ.
 */
export function nextVersion(from: string, to: string, { replace = [], seed = String(Date.now()) }: { replace?: [string, string][], seed?: string } = {}): NextVersion {
  const manifest = JSON.parse(readFileSync(join(from, 'ngsw.json'), 'utf8'))
  const prefix: string = manifest.index.replace(/index\.html$/, '')
  const index = readFileSync(join(from, 'index.html'), 'utf8')
  if (existsSync(join(to, 'next-version.json'))) throw new Error(`${to} holds a second version already`)

  // The scripts a page of the build runs: those index.html names, and those that they name in turn.
  const scripts = new Map<string, string>()
  const read = (name: string) => {
    if (scripts.has(name)) return
    const body = readFileSync(join(from, name), 'utf8')
    scripts.set(name, body)
    for (const other of body.match(SCRIPT) || []) read(other)
  }
  for (const name of index.match(SCRIPT) || []) read(name)
  if (!scripts.size) throw new Error(`${from}/index.html names no script with a hash in its name`)

  const names = new Map([...scripts.keys()].map(name => [name, name.replace(/-[A-Z0-9]{8}\.js$/, `-${named(name + ':' + seed)}.js`)]))
  const renamed = (text: string) => text.replace(SCRIPT, name => names.get(name) || name)
  const counts = replace.map(() => 0)
  const written = new Map<string, string>()
  for (const [name, body] of scripts) {
    let next = renamed(body)
    replace.forEach(([old, now], at) => {
      const parts = next.split(old)
      counts[at] += parts.length - 1
      next = parts.join(now)
    })
    written.set(names.get(name), next)
  }
  replace.forEach(([old], at) => {
    if (!counts[at]) throw new Error(`No script of ${from} holds ${JSON.stringify(old)}: nothing would tell the second version from the first`)
  })
  // Every page of the build is a copy of index.html and names the same scripts.
  for (const page of pages(from)) {
    const body = readFileSync(join(from, page), 'utf8')
    const next = renamed(body)
    if (next !== body) written.set(page, next)
  }

  // The worker's manifest: the first version's, with those files' entries made anew.
  const table: Record<string, string> = {}
  for (const [url, hash] of Object.entries<string>(manifest.hashTable)) {
    const name = url.slice(prefix.length)
    if (names.has(name)) table[prefix + names.get(name)] = sha1(written.get(names.get(name)))
    else table[url] = written.has(name) ? sha1(written.get(name)) : hash
  }
  for (const group of manifest.assetGroups) {
    group.urls = group.urls.map((url: string) => names.has(url.slice(prefix.length)) ? prefix + names.get(url.slice(prefix.length)) : url)
  }
  manifest.hashTable = table
  manifest.timestamp = Date.now()
  const made: NextVersion = { changed: [], gone: [...names.keys()], names: Object.fromEntries(names) }
  written.set('ngsw.json', JSON.stringify(manifest, null, 2))
  written.set('next-version.json', JSON.stringify({ gone: made.gone, names: made.names }, null, 2))
  for (const [name, body] of written) {
    mkdirSync(dirname(join(to, name)), { recursive: true })
    writeFileSync(join(to, name), body)
  }
  made.changed = [...written.keys()]
  return made
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
}
const TEXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.txt', '.xml', '.svg'])

async function kind(path: string): Promise<'file' | 'dir' | null> {
  try {
    const info = await stat(path)
    return info.isFile() ? 'file' : info.isDirectory() ? 'dir' : null
  } catch {
    return null
  }
}

/** A request the host was sent, as it wrote it down. */
export interface Asked {
  /** Milliseconds since the host's start. */
  t: number
  method: string
  /** The path with its query. */
  path: string
  /** Whether the browser asked only for a file that is newer than its own copy. */
  conditional: boolean
  /** The version the host served at that moment, by its name. */
  version: string
  status: number
  bytes: number
}

export interface VersionsHost {
  /** The site's address under a name that is not local to the service worker, which then waits as on the published host. */
  site: string
  /** The same under 127.0.0.1. */
  local: string
  port: number
  /** Every request, in the order it came. */
  requests: Asked[]
  /** The version that is served, by its name. */
  readonly now: string
  /** From here on the host serves the version `name`: it is "published". */
  publish(name: string): void
  /** Answers a path under the site's folder with a file of the test's own, or leaves it (`null`). */
  answerWith(mine: ((version: string, path: string) => string | Buffer | null) | null): void
  /** Holds every answer to a request whose path with its query fits `paths` until the function it returns is called. */
  hold(paths: RegExp): () => void
  /** The host stops answering, as a connection that is gone, or answers again. */
  down(yes?: boolean): void
  close(): Promise<void>
}

/**
 * Starts a host. `versions` names what it can serve: a build's folder, or a folder laid over a build
 * (`[folder on top, build]`, as `nextVersion` makes one). It begins with the first.
 */
export async function versionsHost(versions: Record<string, string | string[]>, base = '/wingsearch/'): Promise<VersionsHost> {
  const roots = Object.fromEntries(Object.entries(versions).map(([name, dir]) => [name, [].concat(dir).map((one: string) => resolve(one))]))
  // What a folder says is gone is not looked for in the folders under it: `gone[name][n]` is what
  // the folders above the n-th of the version `name` say is gone.
  const gone = Object.fromEntries(Object.entries(roots).map(([name, folders]) => {
    const above: Set<string>[] = []
    const so = new Set<string>()
    for (const folder of folders) {
      above.push(new Set(so))
      try {
        for (const path of JSON.parse(readFileSync(join(folder, 'next-version.json'), 'utf8')).gone) so.add(path)
      } catch { /* a build: nothing of it is gone */ }
    }
    return [name, above]
  }))
  const started = Date.now()
  const first = Object.keys(versions)[0]
  const state = {
    now: first,
    published: { [first]: new Date(Math.floor(started / 1000) * 1000) } as Record<string, Date>,
    mine: null as ((version: string, path: string) => string | Buffer | null) | null,
    down: false,
    held: [] as { paths: RegExp, released: Promise<void> }[],
  }
  const requests: Asked[] = []
  const zipped = new Map<string, Buffer>()

  const answer = async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url, 'http://localhost')
    const pathname = decodeURIComponent(url.pathname)
    const head = req.method === 'HEAD'
    const note: Asked = {
      t: Date.now() - started, method: req.method, path: url.pathname + url.search,
      conditional: !!(req.headers['if-none-match'] || req.headers['if-modified-since']), version: state.now, status: 0, bytes: 0,
    }
    requests.push(note)
    const done = (status: number, headers: Record<string, string | number>, body?: Buffer) => {
      note.status = status
      note.bytes = body && !head ? body.length : 0
      res.writeHead(status, headers)
      res.end(head ? undefined : body)
    }
    try {
      if (state.down) {
        note.status = -1
        req.socket.destroy()
        return
      }
      for (const held of state.held) {
        if (held.paths.test(note.path)) await held.released
      }
      if (pathname === base.slice(0, -1)) return done(301, { Location: base + url.search })
      if (!pathname.startsWith(base)) return done(404, { 'Content-Type': 'text/plain' }, Buffer.from('Not under ' + base))
      const inside = pathname.slice(base.length)
      const folders = roots[state.now]
      for (const root of folders) {
        const target = resolve(join(root, inside))
        if (target !== root && !target.startsWith(root + sep)) return done(403, {})
      }
      // Where a path leads in this version: the folder on top first.
      const where = async (path: string, wanted: 'file' | 'dir') => {
        if (path === 'next-version.json') return null
        for (const [at, root] of folders.entries()) {
          if (gone[state.now][at].has(path)) return null
          if (await kind(join(root, path)) === wanted) return join(root, path)
        }
        return null
      }
      const send = async (status: number, path: string) => {
        const mine = state.mine?.(state.now, inside)
        let body: Buffer = mine != null ? Buffer.from(mine) : await readFile(path)
        const modified = state.published[state.now]
        const ext = extname(path).toLowerCase()
        // As a host that names a file by when it was published and how long it is.
        const etag = `"${Math.floor(modified.getTime() / 1000).toString(16)}-${body.length.toString(16)}"`
        const headers: Record<string, string | number> = {
          'Content-Type': TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'max-age=600',
          'ETag': etag,
          'Last-Modified': modified.toUTCString(),
          'Vary': 'Accept-Encoding',
        }
        if (status === 200) {
          const match = req.headers['if-none-match']
          const since = req.headers['if-modified-since']
          if (match ? match.split(/\s*,\s*/).some(tag => tag.replace(/^W\//, '') === etag) : since && new Date(since).getTime() >= modified.getTime())
            return done(304, headers)
        }
        if (TEXT.has(ext) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
          const key = mine != null ? null : path + '|' + body.length
          let small = key && zipped.get(key)
          if (!small) {
            small = gzipSync(body)
            if (key) zipped.set(key, small)
          }
          body = small
          headers['Content-Encoding'] = 'gzip'
        }
        headers['Content-Length'] = body.length
        return done(status, headers, body)
      }

      const plain = inside.replace(/\/$/, '')
      const file = inside && !inside.endsWith('/') ? await where(inside, 'file') : null
      if (file) return send(200, file)
      if (!inside || await where(plain, 'dir')) {
        if (inside && !pathname.endsWith('/')) return done(301, { Location: pathname + '/' + url.search })
        const index = await where(join(plain, 'index.html'), 'file')
        if (index) return send(200, index)
      } else if (!extname(inside) && !pathname.endsWith('/')) {
        const page = await where(inside + '.html', 'file')
        if (page) return send(200, page)
      }
      const fallback = await where('404.html', 'file')
      if (fallback) return send(404, fallback)
      return done(404, { 'Content-Type': 'text/plain' }, Buffer.from('Not found'))
    } catch (error) {
      note.status = 500
      try {
        res.writeHead(500, { 'Content-Type': 'text/plain' })
        res.end(String(error))
      } catch { /* the answer had begun */ }
    }
  }

  const servers: Server[] = []
  let port = 0
  for (const address of ['127.0.0.1', '::1']) {
    const server = createServer(answer)
    // As pages-server.mjs: a connection that is kept open and has nothing to do is never closed by the host.
    server.keepAliveTimeout = 0
    const listening = await new Promise<boolean>((ok, fail) => {
      server.once('error', error => address === '127.0.0.1' ? fail(error) : ok(false))
      server.listen(port, address, () => ok(true))
    })
    // A machine without the second loopback still has the first.
    if (!listening) continue
    port = (server.address() as AddressInfo).port
    servers.push(server)
  }

  return {
    site: `http://wingsearch.localhost:${port}${base}`,
    local: `http://127.0.0.1:${port}${base}`,
    port,
    requests,
    get now() { return state.now },
    publish(name: string) {
      if (!roots[name]) throw new Error('No version named ' + name)
      state.now = name
      state.published[name] ??= new Date(Math.floor(Date.now() / 1000) * 1000)
    },
    answerWith(mine) { state.mine = mine },
    down(yes = true) { state.down = yes },
    hold(paths: RegExp) {
      let release: () => void
      const held = { paths, released: new Promise<void>(done => { release = done }) }
      state.held.push(held)
      return () => {
        state.held.splice(state.held.indexOf(held), 1)
        release()
      }
    },
    async close() {
      await Promise.all(servers.map(server => new Promise<void>(done => {
        server.closeAllConnections()
        server.close(() => done())
      })))
    },
  }
}
