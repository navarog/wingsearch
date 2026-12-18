import { readFileSync } from 'node:fs'
import { Locator, Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { birdTile, expect, test, tiles } from './fixtures'
import { shows } from './open-page'

// In the text of a coloured power a card prints a symbol on a soft glow that spreads into the band
// and under the letters beside it. The site draws that as two pictures: the symbol as it is, and
// under it a second picture that holds the glow alone, two and a half times the symbol's size around
// the symbol's middle, which lightens the band (`mix-blend-mode: screen`). Two symbols, the card and
// the predator, are one picture that holds glow and sign together, in the same frame. The row cuts
// what reaches out of it, and the text is fitted to the row as if the glows were not there. On a
// white power nothing glows. And in every power's text the seed and the rodent are the dark ones.
//
// This file reads that where a browser draws it. No bird is named here: the cards are found in the
// build's card data by rule, so a bird that joins the data or leaves it changes which cards are
// read and no line of this file. Which symbols stand on a glow is read from the pipe that writes
// them, whose names test/glow-pictures.test.mjs holds to the pictures.

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(`${SITE}/assets/data/${file}`, 'utf8'))
const PIPE = readFileSync('src/app/iconize.pipe.ts', 'utf8')
const quoted = (text: string) => [...text.matchAll(/'([^']+)'/g)].map(found => found[1])
const tableOf = (name: string) => Object.fromEntries(
  [...PIPE.match(new RegExp(`${name}[^=]*= \\{([^}]*)\\}`))[1].matchAll(/([a-z_]+): '([^']+)'/g)].map(found => [found[1], found[2]]))

/** The symbols whose glow is a picture of its own under them, by the file of the symbol's picture. */
const LAYERS: string[] = quoted(PIPE.match(/GLOW_LAYERS = \[([^\]]*)\]/)[1])
/** The symbols that are one picture with their glow, and that picture. */
const ONE: Record<string, string> = tableOf('GLOW_MAP')
/**
 * The symbols that a power's text draws dark, and their dark picture. Written out here and not read
 * from the pipe: a symbol that left the pipe's table would be drawn light, and a test that went by
 * the table would look for no dark one.
 */
const DARK: Record<string, string> = { seed: 'seed-dark', rodent: 'rodent-dark' }
const COLOURS = ['brown', 'pink', 'teal', 'yellow']

interface Bird { id: number, name: string, colour: string, marks: string[] }
const BIRDS: Bird[] = (data('master.json') as Record<string, unknown>[])
  .map(card => ({
    id: Number(card.id), name: String(card['Common name']), colour: String(card.Color ?? ''),
    marks: [...String(card['Power text'] ?? '').matchAll(/\[([a-z_-]+)\]/g)].map(found => found[1]),
  }))
  .sort((a, b) => a.id - b.id)
/** The cards whose page shows a historical plate: such a page is whole once the plate's credit is there. */
const PLATES: Record<string, unknown> = data('plates.json').plates

const onALayer = (mark: string) => LAYERS.includes(DARK[mark] ?? mark)
/** The first card, by its number, with a power of that colour whose text has a symbol of that kind. */
const firstWith = (colour: string, has: (mark: string) => boolean) => BIRDS.find(bird => bird.colour === colour && bird.marks.some(has))

interface Box { left: number, right: number, top: number, bottom: number }
/** A symbol in a power's text, as a browser drew it. */
interface Picture {
  /** The picture's file, without its folder and its ending. */
  file: string
  /** The symbol's own box: for a picture that holds glow and sign together, the room it takes in its line. */
  symbol: Box
  /** The box of the glow: of the layer under the symbol, or of the picture that holds both. */
  glow: Box | null
  layer: { file: string, alt: string | null, hidden: string | null } | null
  one: boolean
  blend: string
  order: string
  alt: string | null
  label: string | null
  arrived: boolean
}
/** The row of a card's power, as a browser drew it. */
interface Row {
  name: string
  colour: string
  fontSize: number
  /** The lines of the power's words. */
  lines: number
  box: Box
  /** How wide what the row holds is, and how wide the row is: the text is fitted until the first is no more than the second. */
  holds: number
  shows: number
  isolation: string
  overflow: string
  pictures: Picture[]
  /** The box of every letter of the row. Read only where a test asks for it. */
  letters: Box[]
}

/** The rows of the cards a locator finds. */
const rowsOf = (cards: Locator, letters = false): Promise<Row[]> => cards.evaluateAll((all, withLetters) => all.map(card => {
  const box = (of: Element | Range): Box => {
    const b = of.getBoundingClientRect()
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }
  }
  const row = card.querySelector('.power-row')
  const text = row.querySelector('.power .text')
  const rowStyle = getComputedStyle(row)
  const fontSize = parseFloat(rowStyle.fontSize)
  const fileOf = (img: Element) => img.getAttribute('src').replace(/^assets\/icons\/png\//, '').replace(/\.webp$/, '')
  const here = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0
  // The words: every run of text is one box a line, and two boxes are of one line when their middles are less than half a letter apart.
  const middles: number[] = []
  const letters: Box[] = []
  const walker = document.createTreeWalker(text ?? row, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.nodeValue.trim()) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const piece of range.getClientRects()) {
      const middle = (piece.top + piece.bottom) / 2
      if (piece.width && !middles.some(known => Math.abs(known - middle) < fontSize * 0.4)) middles.push(middle)
    }
    if (!withLetters) continue
    for (let at = 0; at < node.nodeValue.length; at++) {
      if (/\s/.test(node.nodeValue[at])) continue
      range.setStart(node, at)
      range.setEnd(node, at + 1)
      const letter = box(range)
      if (letter.right > letter.left) letters.push(letter)
    }
  }
  const pictures = [...(text ?? row).querySelectorAll<HTMLImageElement>('img:not(.icon-glow)')].map(img => {
    const layer = img.closest('.icon-slot')?.querySelector<HTMLImageElement>('img.icon-glow') ?? null
    const one = img.classList.contains('icon-on-glow')
    let symbol = box(img)
    if (one) {
      // Its margins take back what the glow is larger than the sign: the room it takes in its line is the sign's.
      const style = getComputedStyle(img)
      symbol = {
        left: symbol.left - parseFloat(style.marginLeft), right: symbol.right + parseFloat(style.marginRight),
        top: symbol.top - parseFloat(style.marginTop), bottom: symbol.bottom + parseFloat(style.marginBottom),
      }
    }
    const glow = layer ?? (one ? img : null)
    const style = glow && getComputedStyle(glow)
    return {
      file: fileOf(img), symbol, glow: glow && box(glow), one,
      layer: layer && { file: fileOf(layer), alt: layer.getAttribute('alt'), hidden: layer.getAttribute('aria-hidden') },
      blend: style?.mixBlendMode ?? '', order: style?.zIndex ?? '',
      alt: img.getAttribute('alt'), label: img.getAttribute('aria-label'), arrived: here(img) && (!layer || here(layer)),
    }
  })
  return {
    name: card.querySelector('.title')?.textContent.trim() ?? '',
    colour: ['brown', 'pink', 'teal', 'yellow', 'white'].find(colour => row.classList.contains(colour)) ?? '',
    fontSize, lines: middles.length, box: box(row), holds: row.scrollWidth, shows: row.clientWidth,
    isolation: rowStyle.isolation, overflow: `${rowStyle.overflowX} ${rowStyle.overflowY}`, pictures, letters,
  }
}), letters)

/** What a box may be larger or smaller than it should, or stand aside: a browser lays boxes out in fractions of a pixel. */
const SLACK = 0.5
/** How many times the symbol's size the glow's frame is. */
const FRAME = 2.5
const px = (n: number) => `${Math.round(n * 100) / 100}px`

/** What is wrong with a power's row, in sentences. Nothing for a row that is right. */
function faults(row: Row): string[] {
  const found: string[] = []
  const coloured = COLOURS.includes(row.colour)
  if (row.holds > row.shows) found.push(`the row holds ${row.holds}px across and is ${row.shows}px wide`)
  if (coloured && row.isolation !== 'isolate') found.push(`the row makes no stacking order of its own (isolation: ${row.isolation})`)
  if (coloured && row.overflow !== 'clip clip') found.push(`the row does not cut what reaches out of it (overflow: ${row.overflow})`)
  for (const picture of row.pictures) {
    const { file, symbol, glow } = picture
    if (!picture.arrived) found.push(`the picture of the ${file} has not arrived`)
    if (Object.keys(DARK).includes(file)) found.push(`the ${file} is the light one`)
    const sign = Object.keys(ONE).find(name => ONE[name] === file)
    if (!coloured) {
      if (glow || sign) found.push(`the ${file} has a glow on a power that is not coloured`)
      continue
    }
    if (Object.keys(ONE).includes(file)) found.push(`the ${file} is drawn without the glow it has on a coloured power`)
    if (LAYERS.includes(file) && !picture.layer) found.push(`the ${file} has no picture of its glow under it`)
    if (!glow) continue
    if (picture.layer && picture.layer.file !== `glow-layer/${file}`) found.push(`the glow under the ${file} is ${picture.layer.file}`)
    if (picture.layer && !LAYERS.includes(file)) found.push(`the ${file} has a glow under it and is none of the symbols that have one`)
    const long = Math.max(symbol.right - symbol.left, symbol.bottom - symbol.top)
    const [wide, high] = [glow.right - glow.left, glow.bottom - glow.top]
    if (Math.abs(wide - FRAME * long) > SLACK || Math.abs(high - FRAME * long) > SLACK)
      found.push(`the glow of the ${file} is ${px(wide)} by ${px(high)} around a symbol of ${px(long)}: ${FRAME} times that is ${px(FRAME * long)}`)
    const aside = [(glow.left + glow.right - symbol.left - symbol.right) / 2, (glow.top + glow.bottom - symbol.top - symbol.bottom) / 2]
    if (Math.abs(aside[0]) > SLACK || Math.abs(aside[1]) > SLACK)
      found.push(`the middle of the glow of the ${file} is ${px(aside[0])} right of the symbol's and ${px(aside[1])} under it`)
    if (picture.order !== '-1') found.push(`the glow of the ${file} is not under the row's letters (z-index: ${picture.order})`)
    if (picture.layer) {
      if (picture.blend !== 'screen') found.push(`the glow of the ${file} does not lighten the band (mix-blend-mode: ${picture.blend})`)
      if (picture.layer.alt !== '' || picture.layer.hidden !== 'true') found.push(`the glow of the ${file} is not kept from a screen reader`)
    } else {
      if (picture.blend !== 'normal') found.push(`the picture of the ${sign} with its glow is mixed into the band (mix-blend-mode: ${picture.blend})`)
      if (!picture.alt || !picture.label) found.push(`the picture of the ${sign} with its glow has no name for a screen reader`)
    }
  }
  return found
}

const frames = (page: Page) => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))))

/** The rows once they stand as they stay: a symbol takes no room until its picture is here, and the text is fitted anew when one arrives. */
async function settledRows(page: Page, cards: Locator, letters = false): Promise<Row[]> {
  await expect.poll(async () => (await rowsOf(cards)).flatMap(row => row.pictures).filter(picture => !picture.arrived).length,
    'pictures of the powers\' rows that have not arrived').toBe(0)
  await page.evaluate(() => document.fonts.ready)
  await frames(page)
  return rowsOf(cards, letters)
}

/**
 * Takes every glow out of the rows and has their texts fitted anew: a layer leaves the page, and a
 * picture that holds glow and sign together is drawn in the room the sign takes in its line. The
 * fit runs again when a picture of the row says that it has loaded.
 */
async function withoutGlows(page: Page, cards: Locator): Promise<Row[]> {
  await cards.evaluateAll(all => all.forEach(card => {
    const row = card.querySelector('.power-row')
    row.querySelectorAll('img.icon-glow').forEach(layer => layer.remove())
    row.querySelectorAll<HTMLElement>('img.icon-on-glow').forEach(one => {
      const style = getComputedStyle(one)
      const [font, box] = [parseFloat(style.fontSize), one.getBoundingClientRect()]
      const wide = box.width + parseFloat(style.marginLeft) + parseFloat(style.marginRight)
      const high = box.height + parseFloat(style.marginTop) + parseFloat(style.marginBottom)
      one.style.cssText = `width: ${wide / font}em; height: ${high / font}em; margin: 0; object-fit: cover`
    })
    row.querySelector('img')?.dispatchEvent(new Event('load'))
  }))
  await frames(page)
  return rowsOf(cards)
}

/** What the fit made of a row's text with its glows that it does not make of it without them. */
const fittedAnother = (rows: Row[], bare: Row[]) => rows.flatMap((row, at) => {
  const other = bare[at]
  return Math.abs(row.fontSize - other.fontSize) > 0.01 || row.lines !== other.lines
    ? [`${row.name}: ${px(row.fontSize)} in ${row.lines} lines with its glows, ${px(other.fontSize)} in ${other.lines} lines without`] : []
})

/** The part of the window around a row that an uncut glow could reach: a letter and a half on every side, inside the window. */
async function around(page: Page, row: Row) {
  const { width, height } = page.viewportSize()
  const reach = row.fontSize * 1.5
  const [left, top] = [Math.max(0, Math.floor(row.box.left - reach)), Math.max(0, Math.floor(row.box.top - reach))]
  const [right, bottom] = [Math.min(width, Math.ceil(row.box.right + reach)), Math.min(height, Math.ceil(row.box.bottom + reach))]
  return { x: left, y: top, width: right - left, height: bottom - top }
}

type Clip = { x: number, y: number, width: number, height: number }
const picture = async (page: Page, clip: Clip) => PNG.sync.read(await page.screenshot({ clip, animations: 'disabled' }))

/** What a channel of a pixel has to differ by, of 255, to count as another colour. */
const ANOTHER = 2
/**
 * How much lighter the darkest pixel of a letter may be over a glow than without it, of 255, in the
 * list. A letter is drawn over the glow, and the list's cards draw their words in an ink that covers,
 * so a letter's darkest pixel is the letter's own; a glow that lay over the letters would lighten
 * each by what the glow adds to the band there. On a card's page the words are drawn in an ink that
 * lets the band show through, as they were before there was a glow, so a letter over a glow is a
 * little lighter there and is not held to this.
 */
const LETTER_LIGHTER = 2

interface Compared {
  /** Pixels of another colour outside the row. */
  outside: number
  /** Pixels of another colour inside the row. */
  inside: number
  /** The letters a glow's frame reaches, and by how much the darkest pixel of one of them is lighter with the glows, at the most. */
  letters: number
  lighter: number
}

/** Two pictures of the same part of the window, the row as it is and the row with its glows gone. */
function compare(asIs: PNG, hidden: PNG, clip: Clip, row: Row, scale: number): Compared {
  const at = (x: number, y: number) => (y * asIs.width + x) * 4
  const light = (data: Buffer, i: number) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  const within = (box: Box, x: number, y: number, grow: number) => {
    const [cx, cy] = [clip.x + (x + 0.5) / scale, clip.y + (y + 0.5) / scale]
    return cx >= box.left - grow && cx <= box.right + grow && cy >= box.top - grow && cy <= box.bottom + grow
  }
  const glows = row.pictures.filter(drawn => drawn.glow).map(drawn => drawn.glow)
  const found: Compared = { outside: 0, inside: 0, letters: 0, lighter: 0 }
  for (let y = 0; y < asIs.height; y++) {
    for (let x = 0; x < asIs.width; x++) {
      const i = at(x, y)
      if ([0, 1, 2].every(channel => Math.abs(asIs.data[i + channel] - hidden.data[i + channel]) < ANOTHER)) continue
      if (within(row.box, x, y, 1)) found.inside++
      else found.outside++
    }
  }
  for (const letter of row.letters) {
    if (!glows.some(glow => letter.right > glow.left && letter.left < glow.right && letter.bottom > glow.top && letter.top < glow.bottom)) continue
    let [withGlow, without] = [255, 255]
    for (let y = Math.max(0, Math.floor((letter.top - clip.y) * scale)); y < Math.min(asIs.height, Math.ceil((letter.bottom - clip.y) * scale)); y++) {
      for (let x = Math.max(0, Math.floor((letter.left - clip.x) * scale)); x < Math.min(asIs.width, Math.ceil((letter.right - clip.x) * scale)); x++) {
        withGlow = Math.min(withGlow, light(asIs.data, at(x, y)))
        without = Math.min(without, light(hidden.data, at(x, y)))
      }
    }
    found.letters++
    found.lighter = Math.max(found.lighter, withGlow - without)
  }
  return found
}

/** A picture of one clear pixel. */
const CLEAR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII='

/**
 * The row of a card as it is and with its glows gone, compared pixel by pixel. `gone` says which
 * glows. A glow is not hidden for it: its picture gives its place to a clear one, so that the page
 * is put together of the same parts in both pictures and nothing else of it is painted anew.
 */
async function withAndWithout(page: Page, card: Locator, gone: string): Promise<{ row: Row, found: Compared }> {
  await card.locator('.power-row').evaluate(row => row.scrollIntoView({ block: 'center' }))
  // The bird's own picture is painted right above the row, and a card of the list asks for it only
  // when the card comes near the window: it has to be there before the first of the two pictures.
  await card.evaluate(async element => {
    const frame = () => new Promise(done => requestAnimationFrame(done))
    const art = element.querySelector('.content-wrapper')
    const since = performance.now()
    while (!/\/cards\//.test(getComputedStyle(art).backgroundImage) && performance.now() - since < 5000) await frame()
    const files = [...getComputedStyle(art).backgroundImage.matchAll(/url\("([^"]+)"\)/g)].map(found => found[1])
    await Promise.all(files.map(file => Object.assign(new Image(), { src: file }).decode().catch(() => undefined)))
  })
  const [row] = await settledRows(page, card, true)
  const clip = await around(page, row)
  const asIs = await picture(page, clip)
  const glows = card.locator(gone)
  const swap = (to: string | null) => glows.evaluateAll((all: HTMLImageElement[], clear) => Promise.all(all.map(glow => {
    if (clear) glow.dataset.was = glow.getAttribute('src')
    glow.setAttribute('src', clear ?? glow.dataset.was)
    return glow.decode()
  })), to)
  await swap(CLEAR)
  await frames(page)
  const without = await picture(page, clip)
  await swap(null)
  await frames(page)
  return { row, found: compare(asIs, without, clip, row, asIs.width / clip.width) }
}

/** A name as `birdTile` takes it: that helper reads its name as a pattern. */
const asPattern = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The card of a bird in its tile of the list: the list of a search for the bird's name, which the address asks for. */
async function inTheList(page: Page, bird: Bird): Promise<Locator> {
  await page.goto(`./?find=${encodeURIComponent(bird.name)}`)
  const tile = birdTile(page, asPattern(bird.name))
  await expect(tile, `the list shows the tile of ${bird.name} (card ${bird.id}) once`).toHaveCount(1)
  return tile.locator('app-bird-card')
}

/** The card of a bird on its page, opened from its tile. */
async function onItsPage(page: Page, bird: Bird): Promise<Locator> {
  await birdTile(page, asPattern(bird.name)).locator('mat-card').click()
  await shows(page, bird.id, { plate: bird.id in PLATES })
  return page.locator('.card-page .sheet .card-content app-bird-card')
}

for (const colour of COLOURS) {
  test(`a symbol of a ${colour} power stands on a glow that lightens the band, under the letters and inside the row: in the list and on the card's page`,
    async ({ page }) => {
      const bird = firstWith(colour, onALayer)
      expect(bird, `the build's card data has a ${colour} power with a symbol that has a glow`).toBeTruthy()

      for (const place of ['in the list', 'on its page']) {
        const card = place === 'in the list' ? await inTheList(page, bird) : await onItsPage(page, bird)
        const where = `${bird.name} (card ${bird.id}) ${place}`
        const { row, found } = await withAndWithout(page, card, 'img.icon-glow')
        expect(row.colour, `the colour of the power of ${where}`).toBe(colour)
        expect(row.pictures.filter(drawn => drawn.layer).length, `symbols of ${where} with a glow under them`).toBeGreaterThan(0)
        expect.soft(faults(row), `the power's row of ${where}`).toEqual([])
        expect.soft(found.inside, `pixels of the row of ${where} that the glows lighten`).toBeGreaterThan(0)
        expect.soft(found.outside, `pixels outside the row of ${where} that change with the glows`).toBe(0)
        expect.soft(found.letters, `letters of ${where} that a glow's frame reaches`).toBeGreaterThan(0)
        if (place === 'in the list')
          expect.soft(found.lighter, `what the darkest pixel of a letter of ${where} is lighter by over a glow, of 255`).toBeLessThanOrEqual(LETTER_LIGHTER)
        // The words are as large and in as many lines as they are with every glow taken out.
        expect.soft(fittedAnother([row], await withoutGlows(page, card)), `the text of ${where}`).toEqual([])
      }
    })
}

for (const sign of Object.keys(ONE)) {
  test(`the ${sign} of a coloured power is one picture with its glow, in the sign's own room: in the list and on the card's page`, async ({ page }) => {
    const bird = BIRDS.find(card => COLOURS.includes(card.colour) && card.marks.includes(sign))
    expect(bird, `the build's card data has a coloured power with the ${sign} in its text`).toBeTruthy()

    for (const place of ['in the list', 'on its page']) {
      const card = place === 'in the list' ? await inTheList(page, bird) : await onItsPage(page, bird)
      const where = `${bird.name} (card ${bird.id}) ${place}`
      const { row, found } = await withAndWithout(page, card, 'img.icon-on-glow')
      const drawn = row.pictures.filter(one => one.file === ONE[sign])
      expect(drawn.length, `pictures of the ${sign} with its glow in the row of ${where}`).toBeGreaterThan(0)
      expect.soft(faults(row), `the power's row of ${where}`).toEqual([])
      // It is named as the sign is named wherever it stands alone.
      expect.soft(drawn.map(one => [one.alt, one.label]), `what a screen reader is told of the ${sign} of ${where}`)
        .toEqual(drawn.map(() => [sign, `${sign} icon`]))
      expect.soft(found.inside, `pixels of the row of ${where} that the picture paints`).toBeGreaterThan(0)
      expect.soft(found.outside, `pixels outside the row of ${where} that change with the picture`).toBe(0)
      expect.soft(fittedAnother([row], await withoutGlows(page, card)), `the text of ${where}`).toEqual([])
    }
  })
}

for (const [light, dark] of Object.entries(DARK)) {
  test(`a white power has no glow and draws the ${light} dark, and a food cost draws it light: in the list and on the card's page`, async ({ page }) => {
    const bird = firstWith('white', mark => mark === light)
    expect(bird, `the build's card data has a white power with the ${light} in its text`).toBeTruthy()

    for (const place of ['in the list', 'on its page']) {
      const card = place === 'in the list' ? await inTheList(page, bird) : await onItsPage(page, bird)
      const where = `${bird.name} (card ${bird.id}) ${place}`
      const [row] = await settledRows(page, card)
      expect(row.colour, `the colour of the power of ${where}`).toBe('white')
      expect.soft(faults(row), `the power's row of ${where}`).toEqual([])
      expect.soft(row.pictures.map(drawn => drawn.file), `the symbols in the power's text of ${where}`).toContain(dark)
      expect.soft(await card.locator('.power-row .icon-slot, .power-row .icon-glow, .power-row .icon-on-glow').count(),
        `what the row of ${where} holds of a glow`).toBe(0)
      // Outside a power's text the card has the light pictures alone, and no glow.
      const beside = await card.locator('img.icon-image, img.icon-glow').evaluateAll(all => all
        .filter(img => !img.closest('.power-row .text')).map(img => img.getAttribute('src').replace(/^assets\/icons\/png\//, '').replace(/\.webp$/, '')))
      expect.soft(beside.filter(file => /dark|glow/.test(file)), `dark or glowing pictures of ${where} outside its power's text`).toEqual([])
    }
    // The page says the power in words as well, with the light pictures and no glow.
    const inWords = await page.locator('.card-page app-card-tiles .power img').evaluateAll(all => all.map(img => img.getAttribute('src')))
    expect(inWords, `the pictures of the power in words of ${bird.name} (card ${bird.id})`).toContain(`assets/icons/png/${light}.webp`)
    expect(inWords.filter(file => /dark|glow/.test(file)), `dark or glowing pictures in the power in words of ${bird.name} (card ${bird.id})`).toEqual([])
  })
}

// Every card of one colour, as the list draws it. The address lists the birds whose power has that colour.
for (const colour of COLOURS) {
  test(`every ${colour} power of the list: each glow in its frame, no row wider than it shows, and the words as without the glows`, async ({ page }) => {
    const birds = BIRDS.filter(bird => bird.colour === colour)
    await page.goto(`./?power=${colour}`)
    await expect.poll(() => tiles(page).count(), `cards of the list of ${colour} powers`).toBeGreaterThan(0)
    // The list takes its next cards when the page is scrolled to its end.
    for (let had = 0, turn = 0; turn < 60 && (had = await tiles(page).count()) < birds.length; turn++) {
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      await expect.poll(() => tiles(page).count(), `cards of the list of ${colour} powers after scroll ${turn + 1}`).toBeGreaterThan(had)
    }
    const cards = page.locator('.card-grid .card-tile app-bird-card')
    await expect(cards, `bird cards in the list of ${colour} powers`).toHaveCount(birds.length)
    const rows = await settledRows(page, cards)
    expect(rows.filter(row => row.colour !== colour).map(row => row.name), `cards of the list whose power is not ${colour}`).toEqual([])
    expect(rows.flatMap(row => row.pictures).filter(drawn => drawn.glow).length, `glows in the list of ${colour} powers`).toBeGreaterThan(0)
    expect.soft(rows.flatMap(row => faults(row).map(fault => `${row.name}: ${fault}`)), `the rows of the ${colour} powers`).toEqual([])
    expect(fittedAnother(rows, await withoutGlows(page, cards)), `the texts of the ${colour} powers`).toEqual([])
  })
}

// A glow's frame reaches three quarters of a symbol's size past the symbol, which is further than the
// row's edge is from a symbol in the first or the last line of a text that fills the row. What
// shows of a glow ends before its frame does, so little of it would be painted past the row.
test('a glow whose frame reaches past its row paints nothing outside the row', async ({ page }) => {
  // The birds whose power is brown are the most: of all of them, the card whose glow reaches furthest past its row.
  const birds = BIRDS.filter(bird => bird.colour === 'brown')
  await page.goto('./?power=brown')
  await expect.poll(() => tiles(page).count(), 'cards of the list of brown powers').toBeGreaterThan(0)
  for (let had = 0, turn = 0; turn < 60 && (had = await tiles(page).count()) < birds.length; turn++) {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    await expect.poll(() => tiles(page).count(), `cards of the list of brown powers after scroll ${turn + 1}`).toBeGreaterThan(had)
  }
  const cards = page.locator('.card-grid .card-tile app-bird-card')
  const past = (row: Row) => Math.max(0, ...row.pictures.filter(drawn => drawn.glow).map(({ glow }) =>
    Math.max(row.box.top - glow.top, glow.bottom - row.box.bottom, row.box.left - glow.left, glow.right - row.box.right)))
  const reaches = (await settledRows(page, cards)).map(past)
  const furthest = Math.max(...reaches)
  expect(furthest, 'how far the frame of a glow reaches past its row among the brown powers of the list, in px').toBeGreaterThanOrEqual(1)

  const { row, found } = await withAndWithout(page, cards.nth(reaches.indexOf(furthest)), 'img.icon-glow, img.icon-on-glow')
  expect(past(row), `how far a glow of ${row.name} reaches past the row, in px`).toBeGreaterThanOrEqual(1)
  expect(found.inside, `pixels of the row of ${row.name} that its glows paint`).toBeGreaterThan(0)
  expect(found.outside, `pixels outside the row of ${row.name} that change with its glows`).toBe(0)
})

// The reading itself, on a card whose style the test changes in the page.
test('the reading of a row names a glow at the symbol\'s own size, one aside, one that does not lighten, one over the letters and a row that cuts nothing', async ({ page }) => {
  const bird = firstWith('brown', onALayer)
  const card = await inTheList(page, bird)
  expect(faults((await settledRows(page, card))[0]), `the power's row of ${bird.name} as it is`).toEqual([])

  /** What the reading says of the row with a rule more, with every number and every symbol's name taken out. */
  const withRule = async (rule: string) => {
    const style = await page.addStyleTag({ content: rule })
    await frames(page)
    const [row] = await rowsOf(card)
    await style.evaluate(sheet => sheet.remove())
    return faults(row).map(fault => row.pictures.reduce((said, drawn) => said.replaceAll(`the ${drawn.file}`, 'the symbol'), fault).replace(/-?[\d.]+px/g, 'N'))
  }
  expect(await withRule('.icon-glow { width: 1em !important; height: 1em !important; left: calc(50% - 0.5em) !important; top: calc(50% - 0.4em) !important }'))
    .toContain('the glow of the symbol is N by N around a symbol of N: 2.5 times that is N')
  expect(await withRule('.icon-glow { left: calc(50% - 0.6em) !important }'))
    .toContain('the middle of the glow of the symbol is N right of the symbol\'s and N under it')
  expect(await withRule('.icon-glow { mix-blend-mode: normal !important }'))
    .toContain('the glow of the symbol does not lighten the band (mix-blend-mode: normal)')
  expect(await withRule('.icon-glow { z-index: 1 !important }'))
    .toContain('the glow of the symbol is not under the row\'s letters (z-index: 1)')
  expect(await withRule('.power-row { overflow: visible !important; isolation: auto !important }'))
    .toEqual(['the row makes no stacking order of its own (isolation: auto)', 'the row does not cut what reaches out of it (overflow: visible visible)'])
})

test.describe('without a connection', () => {
  // The service worker is let in here: everywhere else playwright.config.ts blocks it.
  test.use({ serviceWorkers: 'allow' })

  test('a visitor whose worker has only what it fetched by itself has every picture of a coloured power\'s row', async ({ page, context, guard, baseURL }) => {
    test.setTimeout(120_000)
    const pictures = [...LAYERS.map(file => `glow-layer/${file}`), ...Object.values(ONE), ...Object.values(DARK)].map(file => `assets/icons/png/${file}.webp`)
    // What the build's worker manifest has the worker fetch by itself: the pictures of a glow are among it.
    const groups: { installMode: string, urls: string[] }[] = JSON.parse(readFileSync(`${SITE}/ngsw.json`, 'utf8')).assetGroups
    const folder = new URL(baseURL).pathname
    const upFront = groups.filter(group => group.installMode === 'prefetch').flatMap(group => group.urls).map(file => file.slice(folder.length))
    expect(pictures.filter(file => !upFront.includes(file)), 'pictures of a glow that the worker does not fetch by itself').toEqual([])
    const kept = () => page.evaluate(async base => {
      const files: string[] = []
      for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) files.push(request.url.slice(base.length))
      return files
    }, baseURL)
    // A document of the site that does not start the app, so that what the worker's store holds was fetched by the worker.
    await page.goto('robots.txt')
    await page.evaluate(() => navigator.serviceWorker.register('ngsw-worker.js'))
    await expect.poll(async () => { const files = await kept(); return upFront.filter(file => !files.includes(file)).length },
      { message: 'files that the worker has not fetched by itself yet', timeout: 90_000 }).toBe(0)

    guard.mayFail.push(/\/robots\.txt\?without-a-connection$/, /\/ngsw\.json\?ngsw-cache-bust=/)
    await context.setOffline(true)
    const status = await page.evaluate(() => fetch('robots.txt?without-a-connection', { cache: 'no-store' }).then(answer => answer.status, () => 0))
    expect(status, 'the answer to a request for a file the worker does not keep, without a connection').not.toBe(200)
    // Nobody has seen a card yet, so no bird's own picture is kept: a card is then drawn without its bird.
    guard.mayFail.push(/\/assets\/cards\/birds(?:-plates)?\/\d+\.webp$/)

    const signs = Object.keys(ONE).map(sign => BIRDS.find(card => COLOURS.includes(card.colour) && card.marks.includes(sign)))
    for (const bird of [...COLOURS.map(colour => firstWith(colour, onALayer)), ...signs]) {
      const [row] = await settledRows(page, await inTheList(page, bird))
      expect(row.pictures.filter(drawn => drawn.glow).length, `glows in the row of ${bird.name} (card ${bird.id})`).toBeGreaterThan(0)
      expect(faults(row), `the power's row of ${bird.name} (card ${bird.id}) without a connection`).toEqual([])
    }
  })
})
