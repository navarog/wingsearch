import { Page } from '@playwright/test'
import { test, expect, tiles } from './fixtures'
import { inLanguage, LANGUAGES } from './card-texts'
import { BONUS_CARDS, cardsIn, judgeList, openBonusList, OpenList, readOptions, SAYS, STATEMENTS } from './bonus-options'

/** The windows the open list is read in, by project. */
const WINDOWS: Record<string, [number, number][]> = {
  desktop: [[1280, 800], [772, 1024]],
  phone: [[390, 844], [360, 800], [320, 640]],
}
const windows = () => WINDOWS[test.info().project.name]

/** The list's page in `language` in a window of that size, with the list of the bonus cards field open. */
async function listIn(page: Page, language: string, [width, height]: [number, number], by: 'press' | 'keys' = 'press'): Promise<OpenList> {
  await page.setViewportSize({ width, height })
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await inLanguage(page, language)
  await openBonusList(page, by)
  return page.evaluate(readOptions)
}

for (const language of LANGUAGES) {
  test.describe(`in the language ${language}`, () => {
    test.beforeEach(async ({ context, baseURL }) => {
      if (language !== 'en') await context.addCookies([{ name: 'language', value: language, url: baseURL }])
    })

    test('every row of the open list holds its card whole, at every width of the list', async ({ page }) => {
      const cards = cardsIn(language)
      for (const size of windows()) {
        const list = await listIn(page, language, size)
        const where = `${language} at ${size.join('x')}, the list ${list.panel.clientW}px wide`
        expect(list.rows.length, `${where}: a row for every bonus card of the data`).toBe(BONUS_CARDS.length)
        const found = judgeList(list, cards)
        for (const statement of STATEMENTS) expect.soft(found[statement], `${where}: ${SAYS[statement]}`).toEqual([])
      }
    })
  })
}
