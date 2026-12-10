import { test, expect, pressesMissed, searchBox, tiles } from './fixtures'
import { QUESTION } from './count-lines'

// What a visitor who comes for the first time is shown: the historical plates on the cards of the
// birds that have one, with nothing opened to say so and nothing stored, and in the footer one
// line that says what the painted birds are, which ends with the way to the list of every plate's
// credit. That line and its button are new on the page, so they are tried where a first visit has
// them: with the cookie question unanswered, at 1280x800, at a width between 850 and 1100px where
// the question stands under the closed panel, and on a phone. A press at the middle of the button
// and just inside either end has to land on it, a press at the middle of each line of the sentence
// on the sentence, and then the button is pressed.
//
// plates.spec.ts walks the "Bird display" field and its list on a first visit at the same sizes,
// and holds who is shown what by what they have stored; display-and-plate.spec.ts holds a bird's
// page for each of those visitors.

const PICTURES_LINE = 'The painted birds are plates from old bird books, not the game\'s art.'
const CREDITS_NAME = 'Plate credits'
// Abbott's Booby has no plate: a list of this one card shows no plate, and its footer is in reach.
const BOOBY = 'Papasula abbotti'

/** With `E2E_PICTURES=<folder>` each test leaves a picture of the footer as it stands on a first visit. */
const PICTURES = process.env.E2E_PICTURES

for (const [width, height] of [[1280, 800], [1000, 800], [390, 844]]) {
  test(`a first visit shows the plates, opens nothing and stores nothing, and the footer's line about them takes its presses, at ${width}x${height}`,
    async ({ page, context, hasTouch, isMobile, guard }) => {
      test.skip(isMobile !== width < 600, 'a phone\'s screen on the phone, the two wide ones on the desktop')
      await page.setViewportSize({ width, height })
      // Every dialog that is put into the page is counted, from before the page's first script:
      // one that opens while the page starts and is closed again at once would be gone by the first look.
      await page.addInitScript(() => {
        // Material's dialogs and the CDK's, by their element: its role is written a moment after it is put in.
        const DIALOG = 'mat-dialog-container, cdk-dialog-container'
        const dialogs = new Set<Element>()
        const seen = window as unknown as { dialogsPutIn: () => number }
        seen.dialogsPutIn = () => dialogs.size
        new MutationObserver(records => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (!(node instanceof Element)) continue
              for (const dialog of [...(node.matches(DIALOG) ? [node] : []), ...node.querySelectorAll(DIALOG)]) dialogs.add(dialog)
            }
          }
        }).observe(document, { childList: true, subtree: true })
      })
      await page.goto('./')
      await expect(tiles(page)).toHaveCount(18)
      const question = page.getByRole('region', { name: QUESTION })
      await expect(question).toBeVisible()

      // The first card is on the first screen and is painted, some of the cards with a plate. Nothing has opened.
      await expect(page.locator('.card-grid .content-wrapper[style*="birds-plates/"]').first()).toBeVisible()
      const first = await tiles(page).first().boundingBox()
      expect(first.y, 'where the first card begins').toBeLessThan(height)
      await expect(tiles(page).first().locator('.content-wrapper').first()).toHaveAttribute('style', /assets\/cards\/birds/)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(await page.evaluate(() => (window as unknown as { dialogsPutIn: () => number }).dialogsPutIn()), 'dialogs put into the page since it began').toBe(0)
      expect(await context.cookies()).toEqual([])

      // The footer, under a list of one card.
      await searchBox(page).fill(BOOBY)
      await expect(tiles(page)).toHaveCount(1)
      const line = page.locator('footer .pictures')
      const button = line.getByRole('button', { name: CREDITS_NAME })
      await line.scrollIntoViewIfNeeded()
      await page.evaluate(() => document.fonts.ready)
      await expect(line).toHaveText(`${PICTURES_LINE} ${CREDITS_NAME}`)
      // The line is inside the footer's text and the window, and nothing of it is cut.
      const boxes = await line.evaluate(el => {
        const [own, text] = [el.getBoundingClientRect(), el.closest('.text').getBoundingClientRect()]
        return {
          inside: own.left >= text.left - 0.5 && own.right <= text.right + 0.5 && own.left >= 0 && own.right <= innerWidth,
          pageWider: document.documentElement.scrollWidth - innerWidth,
        }
      })
      expect(boxes).toEqual({ inside: true, pageWider: 0 })

      // A press at the middle of each line of the sentence lands on the sentence, and the button takes its own.
      const sentence = await line.locator('> span').first().evaluate(el => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
        const lines = [...el.getClientRects()].filter(row => row.width > 0 && row.height > 0)
        return {
          lines: lines.length,
          missed: lines.filter(row => !el.contains(document.elementFromPoint((row.left + row.right) / 2, (row.top + row.bottom) / 2))).length,
        }
      })
      expect(sentence.lines, 'lines of the sentence').toBeGreaterThan(0)
      expect(sentence.missed, 'lines of the sentence that a press at their middle would miss').toBe(0)
      const pressed = await pressesMissed(page, 'footer .plate-credits')
      expect(pressed.tried).toBe(3)
      expect(pressed.missed).toEqual([])
      if (PICTURES) await page.screenshot({ path: `${PICTURES}/first-visit-footer-${width}x${height}.png`, scale: 'css' })

      // Pressed, it opens the list of every plate's credit, over the page; closed, the page is as it was.
      if (hasTouch) await button.tap()
      else await button.click()
      const list = page.getByRole('dialog').filter({ has: page.locator('.plate-credits') })
      await expect(list.getByRole('heading', { name: CREDITS_NAME })).toBeVisible()
      await expect(list.locator('li').nth(1)).toBeVisible()
      await list.getByRole('button', { name: 'Close' }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(line).toBeVisible()
      // The list of credits was the one dialog of the visit.
      expect(await page.evaluate(() => (window as unknown as { dialogsPutIn: () => number }).dialogsPutIn()), 'dialogs put into the page in the whole visit').toBe(1)

      // The question is still there to answer, nothing was stored, and nobody was told.
      await expect(page.locator('app-consent button')).toHaveCount(2)
      expect(await context.cookies()).toEqual([])
      expect(guard.blockedAnalytics, 'requests to an analytics host').toEqual([])
    })
}
