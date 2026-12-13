// The browser as the picture's decoder and encoder, and as the card that shows it.
//
// The repository has no library that reads a JPEG or writes a WebP, and it does have a browser:
// the Chromium that @playwright/test installs for the smoke tests, which the build already uses
// to draw the link-preview pictures. So this adds no dependency. A picture is handed to a page as
// bytes with its type, decoded by the browser's own PNG or JPEG decoder, and comes back as plain
// pixels; nothing of the file is run, and the page never goes to an address.
//
// No request is made anywhere. The browser is started with a rule that lets no host name resolve,
// every request a page attempts is refused and counted, and close() fails if there was one.

import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { CARD } from './card-window.mjs'
import { WORK } from './picture.mjs'
import { bareWebp } from './webp.mjs'

/** How strongly the stored WebP is compressed (0 to 1). */
export const QUALITY = 0.85

const NO_HOST = '--host-resolver-rules=MAP * ~NOTFOUND'

/**
 * Starts the browser with Chromium's own sandbox where that starts. Playwright starts Chromium
 * without it unless asked. No page of this browser can ask a server for anything either way; the
 * sandbox is what confines a fault in a decoder, which would otherwise run as the person at the
 * keyboard, on the machine that holds the repository. Where the sandbox does not start (as root,
 * in most containers, on a system that does not let a program make namespaces of its own) the
 * browser is started without it, and `sandboxed` says so for the command to print.
 */
async function launch(sandbox) {
  if (sandbox) {
    let browser
    try {
      browser = await chromium.launch({ args: [NO_HOST], chromiumSandbox: true })
      // A browser that starts and cannot run a page is no use either.
      const page = await browser.newPage()
      await page.evaluate('1')
      await page.close()
      return { browser, sandboxed: true }
    } catch {
      await browser?.close().catch(() => {})
    }
  }
  try {
    return { browser: await chromium.launch({ args: [NO_HOST] }), sandboxed: false }
  } catch (error) {
    throw new Error(`Cannot start Chromium (${error.message.split('\n')[0]}). `
      + 'It is the browser the smoke tests and the build use: npx playwright install chromium')
  }
}

// Runs in the page: each picture's bytes to pixels, scaled down to fit the box if it is larger.
async function decodeInPage({ pictures, type, maxWidth, maxHeight }) {
  const results = []
  for (const base64 of pictures) {
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
    let bitmap
    try {
      bitmap = await createImageBitmap(new Blob([bytes], { type }))
    } catch (error) {
      results.push({ error: String(error && error.message || error) })
      continue
    }
    const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height)
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    const natural = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    const pixels = context.getImageData(0, 0, width, height).data
    const url = await new Promise(done => {
      const reader = new FileReader()
      reader.onload = () => done(reader.result)
      reader.readAsDataURL(new Blob([pixels]))
    })
    results.push({ natural, width, height, base64: url.slice(url.indexOf(',') + 1) })
  }
  return results
}

// Runs in the page: pixels to the bytes of a WebP, PNG or JPEG.
async function encodeInPage({ base64, width, height, type, quality }) {
  const pixels = Uint8ClampedArray.from(atob(base64), char => char.charCodeAt(0))
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0)
  const blob = await canvas.convertToBlob({ type, quality })
  if (blob.type !== type) return { error: `the browser wrote ${blob.type} in place of ${type}` }
  const url = await new Promise(done => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result)
    reader.readAsDataURL(blob)
  })
  return { base64: url.slice(url.indexOf(',') + 1) }
}

/**
 * Opens the browser as a codec. `decode` and `encode` are the only two things it does; `attempted`
 * lists every request a page tried to make (there should be none), and `close` fails if it is not
 * empty.
 */
export async function openCodec({ sandbox = true } = {}) {
  const { browser, sandboxed } = await launch(sandbox)
  const context = await browser.newContext({ serviceWorkers: 'block', offline: true })
  const attempted = []
  await context.route('**/*', route => {
    attempted.push(route.request().url())
    return route.abort('blockedbyclient')
  })
  const page = await context.newPage()
  return {
    browser,
    page,
    attempted,
    /** Whether the browser runs in Chromium's sandbox. `sandbox: false` is for the test of what is said when it does not. */
    sandboxed,
    /** `bytes` of the given type to pixels, no larger than `box` (WORK unless told otherwise). */
    async decode(bytes, type, box = WORK) {
      return (await this.decodeAll([bytes], type, box))[0]
    },
    /** The same for several pictures of one type in one go, which is what makes comparing with a whole pack quick. */
    async decodeAll(pictures, type, box = WORK) {
      const results = await page.evaluate(decodeInPage, {
        pictures: pictures.map(bytes => bytes.toString('base64')), type, maxWidth: box.width, maxHeight: box.height,
      })
      return results.map(result => {
        // Told apart from a fault of the script's: a file that is cut short or broken is the sender's.
        if (result.error) throw Object.assign(new Error(`the browser could not decode the picture: ${result.error}`), { code: 'UNDECODABLE' })
        return {
          natural: result.natural, width: result.width, height: result.height,
          data: new Uint8ClampedArray(Buffer.from(result.base64, 'base64')),
        }
      })
    },
    /** Pixels to a file's bytes. A WebP comes back without the colour profile the browser adds. */
    async encode(image, type = 'image/webp', quality = QUALITY) {
      const result = await page.evaluate(encodeInPage, {
        base64: Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength).toString('base64'),
        width: image.width, height: image.height, type, quality,
      })
      if (result.error) throw new Error(result.error)
      const bytes = Buffer.from(result.base64, 'base64')
      return type === 'image/webp' ? bareWebp(bytes) : bytes
    },
    async close() {
      await browser.close()
      if (attempted.length) throw new Error(`The browser tried to ask for ${attempted.join(', ')}. Nothing was sent; this should not happen.`)
    },
  }
}

// ---------------------------------------------------------------------------------------------
// The card

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
}

// Not a real host. Nothing is fetched from it: every request is answered from the build on disk.
const ORIGIN = 'http://wingsearch.invalid'
const BASE = '/wingsearch/'
const COMPONENTS = { Bird: 'app-bird-card', Hummingbird: 'app-hummingbird-card' }

// The card is held at the size the numbers of card-window.mjs go with, whatever the page around it
// gives it: a bird's card opens as a page, on which the card is as wide as its column (400px in a
// window of 1280px, and less in a narrower one), and the picture this draws is of the card, not of
// that page.
const CARD_CSS = `
.card-detail-panel .card-wrapper { width: ${CARD.width}px !important; min-width: 0 !important; max-width: none !important; }
.card-detail-panel .card-content {
  width: ${CARD.width}px !important; height: ${CARD.height}px !important; min-height: 0 !important; max-height: none !important;
}
`

/**
 * One PNG of the card as a panel of the built site shows it, with `picture` (the bytes of a PNG
 * or WebP) in the place of the bird. The card is the site's own, drawn by the app from the build
 * in `buildDir`; the build is read from disk and nothing else is asked for.
 */
export async function drawOnCard(codec, buildDir, card, picture, pictureType) {
  const root = resolve(buildDir)
  const context = await codec.browser.newContext({
    viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'en-US',
  })
  const art = new RegExp(`/assets/cards/birds[^/]*/${card.id}\\.webp$`)
  const errors = []
  let served = 0
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (url.origin !== ORIGIN || !url.pathname.startsWith(BASE)) {
        codec.attempted.push(url.href)
        return route.abort('blockedbyclient')
      }
      if (art.test(url.pathname)) {
        served++
        return route.fulfill({ status: 200, body: picture, contentType: pictureType })
      }
      const path = resolve(root, decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html')
      if (path !== root && !path.startsWith(root + sep)) return route.abort('blockedbyclient')
      // A file, else card/<id> as card/<id>.html the way Pages serves it, else 404.html.
      for (const [file, status] of [[path, 200], [path + '.html', 200], [join(root, '404.html'), 404]]) {
        try {
          return await route.fulfill({ status, body: await readFile(file), contentType: TYPES[extname(file)] })
        } catch { /* not this one */ }
      }
      return route.abort('failed')
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`${ORIGIN}${BASE}card/${card.id}`)
    await page.addStyleTag({ content: CARD_CSS })
    const tag = COMPONENTS[card.kind]
    const host = page.locator(`.card-detail-panel .card-content > ${tag}`)
    await host.waitFor({ timeout: 30000 }).catch(() => {
      throw new Error(`The panel of card ${card.id} did not open in the build at ${buildDir}. Is it a build of this checkout (npm run build-pages)?`)
    })
    await page.evaluate(async selector => {
      await document.fonts.ready
      const wrapper = document.querySelector(selector + ' .content-wrapper')
      const source = /url\("([^"]+)"\)/.exec(getComputedStyle(wrapper).backgroundImage)?.[1]
      if (source) await Object.assign(new Image(), { src: source }).decode().catch(() => null)
      await Promise.all([...document.querySelectorAll(selector + ' img')].map(img => img.decode().catch(() => null)))
      // The app fits its text on the next animation frame; give it two.
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      // The page lays the card wherever what stands above it ends, which need not be a whole pixel
      // of the device: a picture of a box that begins between two pixels is a row or a column larger
      // than the card. So the card is put onto the device's pixels, by less than one of them.
      const card = document.querySelector('.card-detail-panel .card-content')
      const { left, top } = card.getBoundingClientRect()
      const onPixel = at => Math.round(at * devicePixelRatio) / devicePixelRatio - at
      card.style.translate = `${onPixel(left)}px ${onPixel(top)}px`
      await new Promise(done => requestAnimationFrame(done))
    }, `.card-detail-panel .card-content > ${tag}`)
    if (!served) throw new Error(`The card did not ask for its bird picture (card ${card.id}); the preview would show the silhouette.`)
    if (errors.length) throw new Error(`The page reported: ${errors.join('; ')}`)
    return await page.locator('.card-detail-panel .card-content').screenshot({ type: 'png', animations: 'disabled' })
  } finally {
    await context.close()
  }
}
