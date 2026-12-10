/**
 * The width of the window from which the counts stand in the search row, beside the search field. In
 * a narrower window they stand inside the open panel.
 *
 * It is the width at which the row has room for them, measured on a build. The row holds its two
 * paddings of 24px, the search field's 300px with the 16px after it, the six counts, and the arrow,
 * whose box is 8px wide and whose drawing reaches 1.7px past the box on either side. The counts are
 * 299.81px wide with the numbers of the whole list (61, 40, 707 and 403, 378 and 376) and 314.81px
 * with the widest numbers each of them can show: their face draws 20 wider than 61 and 200 wider
 * than 707. So the row needs 689px of its own width. A browser that draws its scrollbar as part of
 * the window leaves the row that much less than the window is wide, 15px in the tests' browser, and
 * the other 17px of this number are for that.
 *
 * In a file of its own, which imports nothing, so that the browser tests can read it.
 */
export const STATS_IN_THE_ROW = 706
