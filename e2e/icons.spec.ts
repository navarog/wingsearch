import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Page } from '@playwright/test'
import { FAN_ART_FILTER } from '../src/app/store/fan-art-filter'
import { test, expect, tiles, openFilters, searchBox } from './fixtures'

// The icon font holds only the icons the site uses (src/assets/fonts/material-icons.list, and
// the README beside it). A page draws an icon by writing its name, and the font turns the name
// into one glyph. With a name the font does not have, the visitor sees the name's letters, or
// gaps where the font has an empty glyph for a letter. test/icon-font.test.mjs holds the
// templates and the file to the list; these tests ask the browser what it drew.

const ICONS = readFileSync(join(__dirname, '..', 'src', 'assets', 'fonts', 'material-icons.list'), 'utf8')
  .split('\n').map(line => line.split('#')[0].trim()).filter(Boolean)

interface Drawn { name: string, width: number, fonts: { family: string, web: boolean, glyphs: number }[] }

/**
 * What the browser drew for each element the selector finds: its text, its width, and the
 * browser's own account of the fonts it painted that text with (DevTools' "Rendered Fonts").
 */
async function drawn(page: Page, selector: string): Promise<Drawn[]> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
  const boxes = await page.locator(selector)
    .evaluateAll(els => els.map(el => ({ name: el.textContent.trim(), width: el.getBoundingClientRect().width })))
  expect(nodeIds.length).toBe(boxes.length)
  const out: Drawn[] = []
  for (const [i, nodeId] of nodeIds.entries()) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
    out.push({ ...boxes[i], fonts: fonts.map(font => ({ family: font.familyName, web: font.isCustomFont, glyphs: font.glyphCount })) })
  }
  await cdp.detach()
  return out
}

/** One glyph, from the site's icon font, and nothing from any other font. */
const ONE_GLYPH = [{ family: 'Material Icons', web: true, glyphs: 1 }]

test('every icon in the list is drawn as one glyph of the icon font', async ({ page }) => {
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  expect(ICONS.length).toBeGreaterThan(0)

  // Each listed name in an element of its own, with the class <mat-icon> puts on its element.
  // The last one is a control: the letters of a listed name, the other way round, are letters
  // the font has and a word it does not know, so they must not come out as one glyph.
  const control = [...ICONS[0]].reverse().join('')
  expect(ICONS).not.toContain(control)
  await page.evaluate(names => {
    const probe = document.createElement('div')
    probe.id = 'icon-probe'
    for (const name of names) {
      const icon = document.createElement('span')
      icon.className = 'material-icons'
      icon.textContent = name
      probe.append(icon)
    }
    document.body.append(probe)
  }, [...ICONS, control])
  await page.evaluate(() => document.fonts.ready)

  const icons = await drawn(page, '#icon-probe .material-icons')
  expect(icons.map(icon => icon.name)).toEqual([...ICONS, control])
  for (const icon of icons.slice(0, -1)) {
    expect(icon.fonts, `what "${icon.name}" was drawn with`).toEqual(ONE_GLYPH)
    // The class sets 24px, and an icon is as wide as it is tall.
    expect(icon.width, `the width of "${icon.name}"`).toBe(24)
  }
  const glyphs = icons.at(-1).fonts.reduce((n, font) => n + font.glyphs, 0)
  expect(glyphs, `glyphs drawn for "${control}", which is not an icon`).toBe(control.length)
})

test('the icons of the search form and of a bonus card\'s dialog are each one glyph of the icon font, and a bird\'s page draws none',
  async ({ page }) => {
  const shown = async () => {
    await page.evaluate(() => document.fonts.ready)
    const icons = (await drawn(page, 'mat-icon.material-icons')).filter(icon => icon.width > 0)
    for (const icon of icons) expect(icon.fonts, `what "${icon.name}" was drawn with`).toEqual(ONE_GLYPH)
    return icons.map(icon => icon.name)
  }

  // The open panel, with a search typed (its clear button) and a bonus card chosen (the chip's
  // remove button and the field's clear button).
  await page.goto('./')
  await expect(tiles(page)).toHaveCount(18)
  await openFilters(page)
  await searchBox(page).fill('hawk')
  const bonus = page.getByRole('combobox', { name: 'Search birds by applicable bonus cards' })
  await bonus.focus()
  await bonus.press('ArrowDown')
  await expect(page.getByRole('option').first()).toBeVisible()
  await bonus.press('Enter')
  await expect(page.locator('mat-chip-row')).toHaveCount(1)
  const inPanel = await shown()
  // The six places this test was written against are still looked at; a seventh may join them.
  // One of the six is the Fan Art Pack switch, which is drawn only while the site has that filter.
  expect(inPanel).toEqual(expect.arrayContaining(['cancel', 'close', 'filter_alt', 'gavel', 'help_outline',
    ...(FAN_ART_FILTER ? ['palette'] : [])]))
  if (!FAN_ART_FILTER) expect(inPanel).not.toContain('palette')

  // A bonus card's dialog: its close button.
  await page.goto('card/1000')
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Anatomist')
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close' }).locator('mat-icon')
  await expect(close).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const [icon] = await drawn(page, '.cdk-overlay-container mat-icon.material-icons')
  expect(icon.name).toBe('close')
  expect(icon.fonts).toEqual(ONE_GLYPH)

  // A bird's page: none. The cross of its bar is a character of a font the device has, so that a
  // page whose files are late can be left (card-page.spec.ts holds the cross itself).
  await page.goto('card/182')
  await expect(page.getByRole('dialog').locator('app-bird-card .title')).toHaveText('Osprey')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true })).toBeVisible()
  await expect(page.locator('.cdk-overlay-container mat-icon.material-icons')).toHaveCount(0)

  // Every icon these two views show is in the list. (The list may hold more: an icon of a view
  // this test does not open is covered by the test above.)
  for (const name of [...inPanel, icon.name]) expect(ICONS).toContain(name)
})
