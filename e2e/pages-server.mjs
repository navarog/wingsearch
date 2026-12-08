// Serves a production build the way GitHub Pages serves this project site, so the browser
// tests see what players see:
//
//   - the site lives under /wingsearch/ and nothing is served outside it, so an asset URL that
//     ignores the base href 404s here exactly as it would live;
//   - /wingsearch redirects to /wingsearch/, and a directory serves its index.html;
//   - a path with no file behind it, no extension and no slash at its end gets the file of that
//     name with `.html` after it, with status 200, when the site has one. That is how
//     /wingsearch/card/<id> and /wingsearch/birdle are answered on Pages: with card/<id>.html, the
//     card's own page, and birdle.html, the daily puzzle's (tools/card-pages writes both);
//   - any other path with no file behind it gets 404.html with status 404. 404.html is a copy of
//     index.html, and the app routes on the address bar, so such an address still opens the app.
//
// http-server cannot do the last three under a sub-path (it looks for 404.html at its own root),
// which is why this exists. No dependencies, so CI needs nothing beyond Node.
//
//   node e2e/pages-server.mjs [dir=dist/wingsearch] [port=4173] [base=/wingsearch/]
//
// or `import { serve } from './pages-server.mjs'`, as visual-diff.mjs does.
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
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

async function file(path) {
  try {
    const info = await stat(path)
    return info.isFile() ? path : info.isDirectory() ? 'dir' : null
  } catch {
    return null
  }
}

async function send(res, status, path, head) {
  const body = await readFile(path)
  res.writeHead(status, {
    'Content-Type': TYPES[extname(path).toLowerCase()] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  })
  res.end(head ? undefined : body)
}

/** Starts serving `dir` under `base` on 127.0.0.1:`port`; resolves to the listening server. */
export function serve(dir, port, base = '/wingsearch/') {
  const root = resolve(dir)
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      const pathname = decodeURIComponent(url.pathname)
      const head = req.method === 'HEAD'

      if (pathname === base.slice(0, -1)) {
        res.writeHead(301, { Location: base + url.search })
        return res.end()
      }
      if (!pathname.startsWith(base)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' })
        return res.end('Not under ' + base)
      }

      const target = resolve(join(root, pathname.slice(base.length)))
      if (target !== root && !target.startsWith(root + sep)) {
        res.writeHead(403)
        return res.end()
      }

      const found = await file(target)
      if (found === 'dir') {
        if (!pathname.endsWith('/')) {
          res.writeHead(301, { Location: pathname + '/' + url.search })
          return res.end()
        }
        if (await file(join(target, 'index.html'))) return send(res, 200, join(target, 'index.html'), head)
      } else if (found) {
        return send(res, 200, found, head)
      } else if (!extname(target) && !pathname.endsWith('/') && await file(target + '.html')) {
        return send(res, 200, target + '.html', head)
      }

      const fallback = join(root, '404.html')
      if (await file(fallback)) return send(res, 404, fallback, head)
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not found')
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain' })
      res.end(String(error))
    }
  })

  // The server never closes a connection that is kept open and has nothing to do: whoever asked closes it.
  // Node's server closes such a connection after five seconds by default (`keepAliveTimeout`). A test that
  // answers a page from this server asks through Playwright's `route.fetch`, which keeps its connections for
  // as long as its browser context lives and writes the next request on one of them, however long it has had
  // nothing to do. A request written in the few milliseconds in which the server was closing that connection
  // was lost: `route.fetch: socket hang up (ECONNRESET)`, in 4 of 116 visits that asked at that moment and in
  // 2 of 291 through the stand-in of the count (see "When the tests' own server does not answer" in
  // README.md). With 0 there is no such moment.
  server.keepAliveTimeout = 0

  return new Promise((ok, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', () => ok(server))
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir = 'dist/wingsearch', port = process.env.PORT || 4173, base = '/wingsearch/'] = process.argv.slice(2)
  const server = await serve(dir, Number(port), base)
  console.log(`Serving ${resolve(dir)} at http://127.0.0.1:${port}${base}`)
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)))
}
