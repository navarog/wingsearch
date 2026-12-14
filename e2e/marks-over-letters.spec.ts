import { Page } from '@playwright/test'
import { test, expect, tiles } from './fixtures'
import {
  Drawn, Place, data, dataFiles, drawnOnCanvas, familiesInFiles, lettersOfTheBuild, lettersWithMarks, marksOf, placeOnPage, plainOf, toldOfPage,
} from './mark-place'

// A letter with a mark has its mark over itself, not over the letter after it.
//
// A reader of the Kea's page saw "Maōri" where the text says "Māori": the bar of the ā stood over
// the o. Jost, the face of the site's running text, comes in several files, each for the
// characters of its `unicode-range` (src/_fonts.scss). The file of the plain Latin letters has no
// ā. It has an a and it has the bar as a glyph of its own, and while the bar was in its range a
// browser drew ā with those two. Jost's files do not say where a mark belongs over a letter: the
// bar's glyph is drawn after the pen, and after an a the pen is where the next letter begins.
// So every long vowel in a text set in Jost (ā ē ī ō ū) had its bar after it, over the next
// letter or over the space after a word's end, in every weight, upright and in italics; only
// where it was the whole of its text was such a letter drawn right, by the file that holds it
// whole. The bar and the two dots are out of that file's range now, and the file that has each
// such letter as one glyph is asked for it.
//
// The first tests draw every letter with a mark that a data file of the build holds, in every
// text family the build serves in several files, in each style and weight the site asks for,
// between two of its own plain letters and alone, and read from the pixels where the mark stands.
// The last three read a page's own text: the line the fault was reported on, a text in another
// language with the same mark, and a text that a page sets in italics. e2e/mark-place.ts has the
// measures, with what each compares and what it cannot see, and reads the letters, the families
// and the weights from the build.
//
// One kind of letter is still drawn wrong, and the tests hold it to that: a letter and a mark
// that Unicode has no single character for, which is how seven Ukrainian names are printed with
// their stress (а and U+0301). No file can hold such a letter whole, so only a file that places
// marks draws it right. Open Sans and Pangolin do. Jost draws the stress after its letter, as it
// drew the bar. The texts are as the cards print them, and Jost's files are the designer's.
//
// Two more kinds are named below: the letters whose mark stands beside them by the rule of their
// script (`BESIDE_BY_RULE`), whatever else a family is known to draw wrong (`KNOWN`), and the letters a
// family draws in a word and not alone (`IN_A_WORD_ONLY`).

const LETTERS = lettersOfTheBuild()
const FAMILIES = familiesInFiles()
/** The family whose files place no mark over a letter (see above). */
const PLACES_NO_MARK = 'Jost'

/**
 * Letters whose mark stands beside the letter by the rule of their script. In Czech and Slovak the
 * mark of a d, a t and an l, and of a capital L, is written as a small stroke at the letter's upper
 * right, in every face, and that stroke reaches over where the next letter begins. A face draws
 * each as one glyph of its designer's. So they are held to being the family's own, in a word and
 * alone, with a mark that is drawn, and where the stroke stands is the face's to say.
 */
const BESIDE_BY_RULE = new Set(['ď', 'ť', 'ľ', 'Ľ'])

/**
 * A letter that a family is known to draw wrong, held to that until it is mended, each with what is
 * seen and why. A line here whose letter is drawn right fails, so it goes with the mend.
 */
const KNOWN: { family: string, letter: string, where: string, state: Place['state'], seen: string }[] = [
  // Latvian brought the letter. Pangolin's `latin` file has no Ē: it has an E and the bar, and its
  // range holds the bar (U+0304), so between plain letters that face draws the letter in parts,
  // with the bar where it stands over a small letter, which is inside the top stroke of the E.
  // Alone the letter is the one glyph the `latin-ext` file has. Jost's `latin` range left the bar
  // out for such letters (src/_fonts.scss); Pangolin's is the range Google gave it.
  {
    family: 'Pangolin', letter: 'Ē', where: 'between two of its plain letters', state: 'unreadable',
    seen: 'the bar is drawn inside the top stroke of the E, and the letter reads as a plain E',
  },
]

/**
 * Letters that a family draws itself in a word and leaves to a font of the device where the letter
 * stands alone, held to that with why. The family's files have no such letter. In a word the
 * browser's shaper draws it as its plain letter and its mark, which a file of the family has, and
 * alone the browser takes the whole letter from another font. A line here whose letters are drawn
 * one way in both places fails, so it goes with the mend.
 */
const IN_A_WORD_ONLY: { family: string, letters: string, why: string }[] = [
  // Cardenio Modern is looked at since it has a second file, Open Sans' Greek letters. Its own
  // file has none of these four. No text of the site sets one in it: they stand in calls that
  // old books write out, in pages of the part about the bird, whose words are set in Jost.
  {
    family: 'CardenioModernBold', letters: 'ĕĭŏŭ',
    why: 'its file has the plain letter and the breve and not the letter; no text of the site sets one in this family',
  },
]

const codes = (letter: string) => [...letter].map(ch => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ')
/** Unicode has no single character for it: it stays a letter and its mark however it is written. */
const inTwo = (letter: string) => [...letter.normalize('NFC')].length > 1

for (const { family, style, weights } of FAMILIES) {
  test(`${family}, ${style}: every letter with a mark in the site's texts has it over itself, in a word and alone`, async ({ page }) => {
    await page.goto('./')
    await expect(tiles(page).first()).toBeVisible()

    const letters = LETTERS.map(letter => ({ letter, plain: plainOf(letter) }))
    const faults = new Map<string, number[]>()
    const fault = (words: string, weight: number) => faults.set(words, [...(faults.get(words) || []), weight])
    const others = new Set<string>(), devices = new Set<string>()
    let judged = 0
    for (const weight of weights) {
      const drawn: Drawn[] = await page.evaluate(drawnOnCanvas, { family, style, weight, letters })
      for (const { letter, word, alone } of drawn) {
        const name = `${letter} (${codes(letter)})`
        const places: [string, Place][] = [['between two of its plain letters', word], ['alone', alone]]
        if (word.state === 'not the family\'s' || alone.state === 'not the family\'s') {
          // The family has no such plain letter (a Greek one, in Jost): the page's next family draws the word.
          others.add(letter)
          continue
        }
        if (family === PLACES_NO_MARK && inTwo(letter)) {
          for (const [where, place] of places) {
            if (place.byFamily && place.state === 'over') {
              fault(`${name}, ${where}: its mark is over it. This test expects ${family} to draw it after the letter, because ${family}'s files `
                + 'place no mark and no file can hold this letter whole. If that is mended, take the expectation out of this test', weight)
            }
          }
          continue
        }
        const inAWordOnly = IN_A_WORD_ONLY.some(pin => pin.family === family && [...pin.letters].includes(letter))
        if (word.byFamily !== alone.byFamily) {
          if (!(inAWordOnly && word.byFamily)) {
            fault(`${name}: ${family} draws it ${word.byFamily ? 'in a word and not alone' : 'alone and not in a word'}, and a font of the device the other`, weight)
          }
          continue
        }
        if (inAWordOnly) fault(`${name}: ${family} draws it in a word as it does alone. Take the letter out of IN_A_WORD_ONLY`, weight)
        if (!word.byFamily) {
          // A font of the device draws it both ways. Which font that is, is not this test's to say.
          devices.add(letter)
          continue
        }
        judged++
        for (const [where, place] of places) {
          const known = KNOWN.find(pin => pin.family === family && pin.letter === letter && pin.where === where)
          if (known) {
            if (place.state !== known.state) {
              fault(`${name}, ${where}: the measure says "${place.state}". This test expects "${known.state}" of ${family} (${known.seen}). `
                + 'If that is mended, take the letter out of KNOWN', weight)
            }
          } else if (place.state === 'unreadable') fault(`${name}, ${where}: the measure cannot read it (${place.why})`, weight)
          else if (place.state !== 'over' && !BESIDE_BY_RULE.has(letter)) fault(`${name}, ${where}: its mark stands after it, where the next letter is`, weight)
        }
      }
    }
    test.info().annotations.push(
      { type: 'letters', description: `${LETTERS.length} letters with a mark, each at ${weights.join(', ')}` },
      { type: 'not this family\'s', description: [...others].join(' ') || 'none' },
      { type: 'drawn by a font of the device', description: [...devices].join(' ') || 'none' },
    )
    expect(judged, `${family} ${style} draws none of the ${LETTERS.length} letters: its files did not arrive, or the measure reads nothing`).toBeGreaterThan(0)
    expect([...faults].map(([words, at]) => `${words} (at ${at.join(', ')})`), `${family} ${style}`).toEqual([])
  })
}

// ---- A page's own text ----

interface Bird { id: number, 'Common name': string, 'Scientific name': string }

/** The page the fault was reported on, and the first statement of its part about the bird that holds a letter with a mark. */
const reported = (() => {
  const bird = (data('master.json') as Bird[]).find(card => card['Common name'] === 'Kea')
  const slug = bird && data('bird-side/index.json').birds[bird['Scientific name']]
  if (!slug) return null
  const part: string = data(`bird-side/${slug}.json`).part
  const statements = [...part.matchAll(/<span class="st" data-fact="([^"]+)">([^<]*)<\/span>/g)].map(([, fact, text]) => ({ fact, letters: [...new Set(lettersWithMarks(text))] }))
  const statement = statements.find(({ letters }) => letters.length)
  return statement ? { bird, ...statement } : null
})()

/**
 * A text of a card in another language with the mark of the reported line: of the build's
 * languages, the one whose texts of that field of that kind of card hold the most letters with
 * that mark, its first card that has one, and the first such letter of that card's text.
 */
const textElsewhere = (kind: 'birds' | 'bonuses', field: 'Note' | 'Explanatory text') => {
  if (!reported) return null
  const marks = new Set(reported.letters.flatMap(marksOf))
  const sameMark = (text: string) => lettersWithMarks(text).filter(letter => marksOf(letter).some(mark => marks.has(mark)))
  const found = dataFiles('i18n').map(name => {
    const cards: Record<string, Record<string, unknown>> = data(`i18n/${name}`)[kind] || {}
    const entries = Object.entries(cards).map(([id, card]) => ({ id: Number(id), letters: sameMark(typeof card[field] === 'string' ? card[field] as string : '') }))
      .filter(({ letters }) => letters.length)
    return { language: name.replace(/\.json$/, ''), entries, count: entries.reduce((n, { letters }) => n + letters.length, 0) }
  }).sort((a, b) => b.count - a.count)[0]
  if (!found?.count) return null
  const first = found.entries.sort((a, b) => a.id - b.id)[0]
  return { language: found.language, id: first.id, letter: first.letters[0] }
}
/** A bird's appendix entry, which its page sets upright. */
const elsewhere = textElsewhere('birds', 'Note')
/**
 * A bonus card's explanatory text, which the card sets in italics, read on the card of its own page.
 * (A bonus card's appendix entry was the text in italics while its dialog set it so: its page sets
 * the entry upright, as a bird's page does.)
 */
const inItalics = textElsewhere('bonuses', 'Explanatory text')

/** Waits until nothing is still arriving: the fonts the text on the page needs, then the network. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}

/** The fonts the browser says it drew an element's text with (what DevTools shows as "Rendered Fonts") that are not files the site served. */
async function fontsOfTheDevice(page: Page, selector: string) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable')
  await cdp.send('CSS.enable')
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector })
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
  await cdp.detach()
  return fonts.filter(font => !font.isCustomFont).map(font => font.familyName)
}

test('on the page the fault was reported on, the letters of its line have their marks over themselves', async ({ page }) => {
  expect(reported, 'the Kea has no part about the bird with a letter with a mark in a statement any more: this test needs another page to read').toBeTruthy()
  const line = `app-bird-side .st[data-fact="${reported.fact}"]`
  await page.goto(`card/${reported.bird.id}`)
  await expect(page.locator(line)).toBeVisible()
  await settled(page)
  for (const letter of reported.letters) {
    const place = await placeOnPage(page, line, letter)
    expect(place.state, toldOfPage(letter, place)).toBe('over')
  }
  expect(await fontsOfTheDevice(page, line), 'fonts of the device in the line').toEqual([])
})

test('on a page in another language, a letter with the same mark has it over itself', async ({ page, baseURL }) => {
  expect(elsewhere, 'no language of the build has an appendix entry with a letter that has the mark of the reported line: this test needs another text to read').toBeTruthy()
  const { language, id, letter } = elsewhere
  // A visitor who reads the site in that language.
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: language, url: baseURL }])
  const entry = 'app-bird-card-detail .how .note'
  await page.goto(`card/${id}`)
  // The page opens with the English card and is handed the translated one when the language's file is here.
  await expect(page.locator(entry)).toContainText(letter)
  await expect(page.locator(entry)).toBeVisible()
  await settled(page)
  test.info().annotations.push({ type: 'read', description: `${letter} in the appendix entry of card ${id}, in ${language}` })
  const place = await placeOnPage(page, entry, letter)
  expect(place.state, toldOfPage(letter, place)).toBe('over')
  expect(await fontsOfTheDevice(page, entry), 'fonts of the device in the entry').toEqual([])
})

test('on a page that sets a text in italics, a letter with the same mark has it over itself', async ({ page, baseURL }) => {
  expect(inItalics, 'no language of the build has a bonus card whose explanatory text holds a letter with the mark of the reported line: this test needs another text in italics to read').toBeTruthy()
  const { language, id, letter } = inItalics
  await page.context().addCookies([{ name: 'consent', value: 'denied', url: baseURL }, { name: 'language', value: language, url: baseURL }])
  const text = '.card-detail-panel .card-content > app-bonus-card .explanation'
  await page.goto(`card/${id}`)
  await expect(page.locator(text)).toContainText(letter)
  await expect(page.locator(text)).toBeVisible()
  await settled(page)
  test.info().annotations.push({ type: 'read', description: `${letter} in the explanatory text of bonus card ${id}, on the card of its page, in ${language}` })
  const place = await placeOnPage(page, text, letter)
  expect(place.font, 'a bonus card no longer sets its explanatory text in italics: this test needs another text in italics to read').toContain(' italic ')
  expect(place.state, toldOfPage(letter, place)).toBe('over')
  expect(await fontsOfTheDevice(page, text), 'fonts of the device in the text').toEqual([])
})
