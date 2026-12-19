/**
 * Where a step of a bonus card's scoring ends and the next one begins: at a semicolon, as a
 * keyboard of Latin letters types it (;) or as a Chinese sentence writes it (；, U+FF1B).
 *
 * The card and the row of the bonus cards field's open list both cut a scoring line here. A line
 * that was cut at the first of the two alone was one step in Chinese: the card then drew it up to
 * its first number and nothing after it, and the row drew it as one step wider than the list.
 */
export const STEP_END = /[;；]/
