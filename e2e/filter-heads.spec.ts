import { Page } from '@playwright/test'
import { test, expect, tiles, openFilters } from './fixtures'

// The heads of the filters' groups: each is the group's name in words, and three of them have a
// symbol of the game before the word: an egg before "Eggs", a feather before "Points" and a pair
// of wings before "Wingspan". None of the three pictures has a letter in it. The head of "Food
// cost" had a picture too, the words FOOD COST as a card letters them, so the head said "Food
// cost" twice, once in the picture and once in words. The picture left that head: it says its
// name once, in words, where the heads without a picture have theirs, and is as tall as they are.
// A picture that only letters its heading has no place in a head, and a symbol of the game stays.
//
// The heading is still the group's name for a screen reader (`aria-labelledby`), for every group.

/** The groups in the order of the form, each with its heading's words and the picture its head has. */
const HEADS: [group: string, words: string, picture: string | null][] = [
  ['kind', 'Card kind', null],
  ['habitat', 'Habitat', null],
  ['food', 'Food in the cost', null],
  ['nest', 'Nest', null],
  ['power', 'Power colour', null],
  ['eggs', 'Eggs', 'assets/icons/png/egg.webp'],
  ['points', 'Points', 'assets/icons/png/point.webp'],
  ['wingspan', 'Wingspan', 'assets/icons/png/wingspan.webp'],
  // The sheet has this name in small letters, and the head draws its first letter as a capital.
  ['cost', 'food cost', null],
  ['beak', 'Beak direction', null],
  ['bonus', 'Fits a bonus card', null],
  ['language', 'Language', null],
  ['expansions', 'Expansions', null],
  ['packs', 'Promo packs', null],
]

/** The page with the filters open: beside the list on a desk, in the list's place on a phone. */
async function open(page: Page) {
  await page.goto('./')
  await expect(tiles(page).first()).toBeVisible()
  await openFilters(page)
  await page.evaluate(() => document.fonts.ready)
}

/**
 * Every head of the open filters as it is drawn: the group, the heading's words, the pictures in
 * it, where the words begin after the head's left edge, how tall the head is, and what the group's
 * section is named by.
 */
const heads = (page: Page) => page.locator('app-search aside.filters section.fgroup').evaluateAll(sections => sections.map(section => {
  const heading = section.querySelector(':scope > .fhead > h3')
  const head = heading.parentElement.getBoundingClientRect()
  // Where the first letter of the heading stands: the first text of the heading, as a range.
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT)
  let text = walker.nextNode()
  while (text && !text.textContent.trim()) text = walker.nextNode()
  const range = document.createRange()
  range.selectNodeContents(text)
  const words = range.getBoundingClientRect()
  const round = (px: number) => Math.round(px * 10) / 10
  return {
    group: heading.id.replace(/^fg-/, ''),
    words: heading.textContent.trim().replace(/\s+/g, ' '),
    capital: getComputedStyle(text.parentElement, '::first-letter').textTransform,
    pictures: Array.from(heading.querySelectorAll('img'), picture => ({
      file: picture.getAttribute('src'), alt: picture.getAttribute('alt'), drawn: picture.complete && picture.naturalWidth > 0,
      beforeTheWords: picture.getBoundingClientRect().right <= words.left + 0.5,
      onTheWordsLine: picture.getBoundingClientRect().top < words.bottom && picture.getBoundingClientRect().bottom > words.top,
    })),
    wordsBegin: round(words.left - head.left),
    tall: round(heading.getBoundingClientRect().height),
    namedBy: section.getAttribute('aria-labelledby'),
    isSection: section.tagName.toLowerCase(),
  }
}))

test('the head of "Food cost" says its name once, in words, where a head without a picture has its words, and is as tall as one', async ({ page }) => {
  await open(page)
  const all = await heads(page)
  const cost = all.find(({ group }) => group === 'cost')
  const nest = all.find(({ group }) => group === 'nest')
  const wingspan = all.find(({ group }) => group === 'wingspan')

  expect(cost.pictures, 'the pictures in the head of "Food cost"').toEqual([])
  expect(cost.words, 'the words of the head, once').toBe('food cost')
  expect(cost.capital, 'the head draws the first letter of its words as a capital').toBe('uppercase')
  // Where the words stand: at the head's left edge, as in a head that never had a picture, and not
  // after the room of a picture (the wings before "Wingspan" are such a room).
  expect(nest.wordsBegin, 'how far right of the head\'s left edge the words of "Nest" begin, in px').toBe(0)
  expect(cost.wordsBegin, 'how far right of the head\'s left edge the words of "Food cost" begin, in px').toBe(nest.wordsBegin)
  expect(wingspan.wordsBegin, 'the words of "Wingspan" begin after its symbol, in px').toBeGreaterThan(40)
  expect(cost.tall, 'how tall the heading of "Food cost" is, beside that of "Nest", in px').toBe(nest.tall)
  // No picture of the words is asked for by the head, and none is in it by another way.
  expect(await page.locator('app-search aside.filters .fhead').evaluateAll(parts => parts.flatMap(part => [
    ...Array.from(part.querySelectorAll('img'), picture => picture.getAttribute('src')),
    ...Array.from(part.querySelectorAll('*'), each => getComputedStyle(each).backgroundImage).filter(image => image !== 'none'),
  ]).filter(file => /food-cost/.test(file))), 'pictures of the words "food cost" in a head of the filters').toEqual([])

  // The heading is the group's name, as before.
  await expect(page.getByRole('region', { name: 'food cost', exact: true }), 'the group named by its heading').toHaveCount(1)
  await expect(page.getByRole('region', { name: 'food cost', exact: true }).locator('button.step').first(), 'and its steps are in it').toBeVisible()
})

test('every head of the filters is its name in words, a symbol of the game stays before "Eggs", "Points" and "Wingspan", '
  + 'and no other head has a picture', async ({ page }) => {
  await open(page)
  const all = await heads(page)
  expect(all.map(({ group, words, pictures }) => [group, words, pictures.map(({ file }) => file)]), 'each group, its heading and its head\'s pictures')
    .toEqual(HEADS.map(([group, words, picture]) => [group, words, picture ? [picture] : []]))
  // A symbol is drawn, stands before its word on the word's line, and is kept from a screen reader, which has the word.
  for (const { group, pictures } of all) {
    for (const picture of pictures) {
      expect(picture, `the symbol in the head of "${group}"`)
        .toEqual({ file: picture.file, alt: '', drawn: true, beforeTheWords: true, onTheWordsLine: true })
    }
  }
  // Each group is a section named by its heading, as before.
  expect(all.map(({ group, namedBy, isSection }) => [group, namedBy, isSection]), 'what each group is named by')
    .toEqual(HEADS.map(([group]) => [group, `fg-${group}`, 'section']))
  // A head without a picture is as tall as every other such head, and its words begin at its left edge.
  const plain = all.filter(({ pictures }) => !pictures.length)
  expect([...new Set(plain.map(({ tall }) => tall))].length, `the heights of the headings without a picture: ${plain.map(({ tall }) => tall).join(', ')}`).toBe(1)
  expect(plain.filter(({ wordsBegin }) => wordsBegin !== 0).map(({ group }) => group), 'heads without a picture whose words do not begin at the head\'s left edge')
    .toEqual([])
})
