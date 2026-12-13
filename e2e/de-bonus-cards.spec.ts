import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { test, expect, expectPath, searchBox, tiles } from './fixtures'

// The German bonus cards of the Asia expansion (ids 1039 to 1049). In the German language file
// the field a card draws as its points line held the card's entry in the German appendix, and the
// field the card's page shows under "Appendix entry" was empty. A German visitor got a card with a
// paragraph in the place of its points, running out of the card's lower edge and over what is
// under the card, no points, and the English entry under "Appendix entry".
//
// Three of the eleven are opened here, in German: the two whose points line was read on a German
// card, and one of the nine whose line was read on none. Such a card has no points line in the
// workbook, so it shows the line the language file has for it from elsewhere (a machine's, which
// the file marks as one), and the English line where the file has none. Each is opened the two
// ways a bonus card can be, from the list and at its own address (a bonus card has its page either
// way), and held to four things:
//   - the card's points are the lines below, each number with the point symbol, and nothing else;
//   - its condition is the card's, with a symbol where the card prints one;
//   - under "Appendix entry" stands the German entry, the one the language file has for the card;
//   - no line of text and no symbol of the card lies outside the card.
// test/de-asia-bonus-cards.test.mjs holds the data of all eleven, with where each line was read.

interface Card {
  id: number
  name: string
  why: string
  /** The card's condition as text, and the symbols in it. */
  condition: string
  symbols: string[]
  /** Its points: for each scoring line its parts in the order they are drawn. */
  points: string[][]
  /** How the card's entry in the German appendix begins, and how the English one does. */
  entry: string
  english: string
}

const SITE = process.env.E2E_SITE || 'dist/wingsearch'
const data = (file: string) => JSON.parse(readFileSync(join(SITE, 'assets', 'data', file), 'utf8'))
/** The German file of the build. */
const GERMAN = data('i18n/de.json')
/** The English points line of card 1039, which the card shows while the German file has none for it. */
const ENGLISH_1039 = [['5 to 6 birds:', '4'], ['7+ birds:', '7']]
/** A points line of the card data as the card draws it: for each scoring line its words and its number. */
const drawnPoints = (line: string): string[][] => line.split(/;\s*/).map(scoring => {
  const [, words, points] = /^(.*:)\s*(\d+)\[point\]$/.exec(scoring.trim())
  return [words, points]
})
/** A heading of the page as German says it: the German file's words where it has them, the English ones where not. */
const heading = (english: string): string => GERMAN.other[english]?.Translated?.trim() || english

const CARDS: Card[] = [
  {
    id: 1040, name: 'Bewahrer gefährdeter Arten', why: 'a points line read on a German card',
    condition: 'Vögel, mit denen du Bonuskarten ziehen oder werten kannst', symbols: [],
    points: [['3', 'pro Vogel']],
    entry: 'Zähle, wie viele deiner gespielten Vögel das links gezeigte Symbol haben.',
    english: 'Count how many birds you have',
  },
  {
    id: 1045, name: 'Gewölleanalytiker', why: 'two scoring lines read on a German card, and two symbols in its condition',
    condition: 'Auf Vögeln gelagerte und', symbols: ['fish', 'rodent'],
    points: [['2 - 3 gelagerte:', '3'], ['4+ gelagerte:', '6']],
    entry: 'Zähle, wie viele Fisch- und Nager-Futtermarker du am Ende des Spiels auf Vögeln gelagert hast.',
    english: 'Count how many fish and rodent tokens',
  },
  {
    id: 1039, name: 'Vogelzüchter', why: 'no points line read on a German card, so the line the language file has for it, or the English one',
    condition: 'Vögel mit vollen Nestern', symbols: [],
    points: GERMAN.bonuses[1039].VP ? drawnPoints(GERMAN.bonuses[1039].VP) : ENGLISH_1039,
    entry: 'Zähle die Anzahl deiner Vögel, auf denen die maximal mögliche Anzahl an Eiern liegt',
    english: 'Count the number of birds',
  },
]

// The card of the page, not the compatible bonus cards under it.
const dialogCard = (page: Page) => page.locator('.card-detail-panel .card-content > app-bonus-card')
const note = (page: Page) => page.locator('.card-detail-panel .note')

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Waits until the dialog's card is drawn as it stays: fonts in, text fitted, the dialog at rest. */
async function settled(page: Page) {
  await expect(dialogCard(page)).toBeVisible()
  let last = ''
  for (let i = 0; i < 30; i++) {
    const now = await dialogCard(page).evaluate(async card => {
      await document.fonts.ready
      // Text is fitted in an animation frame after whatever asked for it; two frames is after it.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const pictures = [...card.querySelectorAll('img')]
      const box = card.getBoundingClientRect()
      return JSON.stringify({
        moving: card.closest('.cdk-overlay-container').getAnimations({ subtree: true }).length,
        waiting: pictures.filter(img => !img.complete).length,
        box: [box.left, box.top, box.width, box.height],
        sizes: [...card.querySelectorAll<HTMLElement>('.content-wrapper *')].map(el => getComputedStyle(el).fontSize),
      })
    })
    if (now === last && /"moving":0,"waiting":0,/.test(now)) return
    last = now
    await page.waitForTimeout(100)
  }
  throw new Error(`the card in the dialog did not come to rest: ${last}`)
}

/**
 * What of the dialog's card lies outside the card: lines of text and symbols, compared as
 * rectangles with the card's own box. A line's rectangle runs from the font's ascent to its
 * descent, which is taller than the line it is set in; what is compared is the line box, that
 * rectangle less the half-leading on each side, with a pixel of slack (fit-text.spec.ts has the
 * measurement behind both).
 */
const outsideTheCard = (page: Page) => dialogCard(page).evaluate(card => {
  const wrapper = card.querySelector('.content-wrapper')
  const box = wrapper.getBoundingClientRect()
  const out = (rect: { top: number, bottom: number, left: number, right: number }) => {
    const by = Math.max(box.top - rect.top, rect.bottom - box.bottom, box.left - rect.left, rect.right - box.right)
    return by > 1 ? Math.round(by) : 0
  }
  const found: string[] = []
  const walker = document.createTreeWalker(wrapper, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue
    const lineHeight = parseFloat(getComputedStyle(node.parentElement).lineHeight)
    const range = document.createRange()
    range.selectNodeContents(node)
    const worst = Math.max(0, ...[...range.getClientRects()].map(rect => {
      const halfLeading = Math.max(0, (rect.height - lineHeight) / 2)
      return out({ top: rect.top + halfLeading, bottom: rect.bottom - halfLeading, left: rect.left, right: rect.right })
    }))
    if (worst) found.push(`"${node.textContent.trim().slice(0, 40)}" is ${worst}px outside the card`)
  }
  for (const img of wrapper.querySelectorAll('img')) {
    const by = out(img.getBoundingClientRect())
    if (by) found.push(`the symbol ${img.getAttribute('src')} is ${by}px outside the card`)
  }
  return { found, letters: wrapper.textContent.trim().length }
})

/** The symbols drawn in a part of the card: their names, and whether every picture arrived. */
const symbolsIn = (page: Page, selector: string) => dialogCard(page).locator(selector).evaluateAll(parts => parts.flatMap(part =>
  [...part.querySelectorAll('img')].map(img =>
    (img.naturalWidth > 0 ? '' : 'broken: ') + img.getAttribute('src').replace(/^assets\/icons\/png\/|\.webp$/g, ''))))

/** The open dialog shows the card as a German visitor is to get it. */
async function shown(page: Page, card: Card, how: string) {
  await expectPath(page, `card/${card.id}`)
  await expect(dialogCard(page).locator('.title'), how).toHaveText(card.name)
  await settled(page)

  // The condition, in the card's words and with the card's symbols.
  expect(oneLine(await dialogCard(page).locator('.description').innerText()), `${how}: the condition`).toBe(card.condition)
  expect(await symbolsIn(page, '.description'), `${how}: the symbols of the condition`).toEqual(card.symbols)

  // The points: these lines and no other, each number with the point symbol beside it.
  const lines = dialogCard(page).locator('.points .condition')
  await expect(lines, `${how}: the scoring lines`).toHaveCount(card.points.length)
  const points = await lines.evaluateAll(conditions => conditions.map(condition =>
    [...condition.querySelectorAll<HTMLElement>('.part')].map(part => part.innerText.replace(/\s+/g, ' ').trim())))
  expect(points, `${how}: the points`).toEqual(card.points)
  expect(await symbolsIn(page, '.points .part.point'), `${how}: a point symbol for each scoring line`).toEqual(card.points.map(() => 'point'))
  expect(await symbolsIn(page, '.points .part:not(.point)'), `${how}: no symbol in the words of a scoring line`).toEqual([])

  // Under "Appendix entry": the German entry, whole, as the language file the site served has it.
  await expect(note(page), `${how}: one appendix entry`).toHaveCount(1)
  await expect(note(page).locator('> h3')).toHaveText(heading('Appendix entry'))
  const entry = oneLine(await note(page).locator('> h3 + div').innerText())
  expect(entry.startsWith(card.entry), `${how}: the entry begins "${entry.slice(0, 60)}"`).toBe(true)
  expect(entry, `${how}: the English entry`).not.toContain(card.english)
  const inTheFile = await page.evaluate(async id => {
    const file = await (await fetch('assets/data/i18n/de.json')).json()
    const text = document.createElement('div')
    text.innerHTML = file.bonuses[id].Note
    // Read as the page reads it, line breaks and all: innerText needs the element in the page.
    document.body.append(text)
    const read = text.innerText
    text.remove()
    return read
  }, card.id)
  expect(entry, `${how}: the entry of the language file`).toBe(oneLine(inTheFile))
  // The entry is not on the card: it begins under the card, or beside it where the page has the card
  // beside what it says (from 860px of window).
  const [cardBox, noteBox] = [await dialogCard(page).boundingBox(), await note(page).boundingBox()]
  const under = noteBox.y >= cardBox.y + cardBox.height - 1, beside = noteBox.x >= cardBox.x + cardBox.width - 1
  expect(under || beside, `${how}: the entry begins under the card or beside it (the card ${JSON.stringify(cardBox)}, the entry ${JSON.stringify(noteBox)})`).toBe(true)
  expect(beside, `${how}: the entry stands beside the card exactly where the window is 860px wide or more`).toBe(page.viewportSize().width >= 860)

  // Nothing of the card outside the card.
  const outside = await outsideTheCard(page)
  expect(outside.letters, `${how}: the card has text to measure`).toBeGreaterThan(20)
  expect(outside.found, `${how}: text or symbols outside the card`).toEqual([])
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: 'de', url: baseURL }])
})

for (const card of CARDS) {
  test(`German bonus card ${card.id}, ${card.why}: opened from the list`, async ({ page }) => {
    // The list of the bonus cards alone: a word of the card's name can stand in the texts of more
    // birds than the list first shows, and the bonus cards come after the birds.
    await page.goto('./?kind=bonus')
    // The German name finds the card only once the German file is there, so this waits for it.
    await searchBox(page).fill(card.name)
    const tile = tiles(page).filter({ has: page.locator('app-bonus-card .title', { hasText: new RegExp(`^\\s*${card.name}\\s*$`) }) })
    await expect(tile).toHaveCount(1)
    await tile.click()
    await shown(page, card, 'from the list')
  })

  test(`German bonus card ${card.id}, ${card.why}: opened at its own address`, async ({ page }) => {
    // The dialog is drawn with the English card first and gets the German one when the file arrives.
    await page.goto(`card/${card.id}`)
    await shown(page, card, 'at its own address')
  })
}
