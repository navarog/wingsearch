/**
 * A button of three states: a food of the filter panel, and a habitat among the counts. A click, a
 * tap, Space or Enter takes it one state further, and from the third back to the first:
 *
 *   0  not a filter
 *   1  only the birds that have it
 *   2  only the birds that do not
 *
 * What the button looks like in each (faint, lit, struck through) is a look, and `aria-pressed` has
 * two values for the three. These lines say the state, and what the next press does, to a screen
 * reader: the button is described by the line of its state, and a press tells the line of the state
 * it led to (`role="status"` in search.component.html), because a screen reader does not read a
 * description again when it changes.
 *
 * They are English in every language, and the elements that hold them say so: they are rows of no
 * translators' sheet yet. `NOT_WORDS` in test/interface-words.test.mjs has them by name, with that
 * reason; the day they have rows they go through the lookup like every other text.
 */
export const THREE_STATES = [
  'Not used as a filter. Press to keep only the birds that match.',
  'Keeps only the birds that match. Press to leave those birds out instead.',
  'Leaves out the birds that match. Press to stop filtering by it.',
] as const

/** The line of a state, by its number. */
export const stateLine = (state: number): string => THREE_STATES[state] ?? THREE_STATES[0]

/**
 * A key that is held down repeats, and a browser clicks a button at every repeat of Enter. One
 * press is one click, as it is on the buttons of the filter rows: the repeats are cancelled. Space
 * clicks once, when it is let go, and is left alone.
 */
export function enterOnce(event: Event) {
  if ((event as KeyboardEvent).repeat) {
    event.preventDefault()
  }
}
