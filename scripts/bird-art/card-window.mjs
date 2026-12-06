// What a card prints over its bird picture, by card kind.
//
// Measured on the built site, on the card as a bird's page shows it (400 x 624 px, the size
// browser.mjs holds it at for a preview; the page itself gives the card the width of its column,
// and the numbers are the same in percent at every size). Each box is in fractions of the card's
// width and height. e2e/bird-art.spec.ts measures the same boxes on the build under
// test and fails when the card's layout has moved away from these numbers.
//
// A picture is painted by CSS as a background: its width is `size` times the card's width, its
// height follows from its own shape, and it is placed the way `background-position` places it
// (the free space times `x` and `y`). A hummingbird card paints the picture wider than the card
// and from below its top edge, so the card cuts some of it off.

/** The card a preview is drawn on: 1 wide, 1.56 tall. */
export const CARD = { width: 400, height: 624 }

/** The shape the form asks for and the pack stores: 2 wide by 3 tall. */
export const ASKED_SHAPE = 3 / 2

export const WINDOWS = {
  Bird: {
    // bird-card.component.scss: background-size 85%, right, centre
    art: { size: 0.85, x: 1, y: 0.5 },
    // Boxes with a ground of their own: the picture under them is not seen.
    hidden: [
      { what: 'the habitat box', left: 0.068, right: 0.3457, top: 0, bottom: 0.2216 },
      { what: 'the name box', left: 0.3636, right: 1, top: 0.0468, bottom: 0.1732 },
      { what: 'the power', left: 0, right: 1, top: 0.697, bottom: 1 },
    ],
    // Printed over the picture without a ground: for the eye.
    marks: [{ what: 'the wingspan', left: 0.775, right: 0.925, top: 0.6391, bottom: 0.6934 }],
    // The rows the form's words about the picture speak of, for the report: where the name row ends and the power starts.
    nameRow: 0.22,
    below: 0.697,
  },
  Hummingbird: {
    // hummingbird-card.component.scss: background-size 110%, 85% across, -100% down
    art: { size: 1.1, x: 0.85, y: -1 },
    hidden: [
      { what: 'the group box', left: 0, right: 0.2727, top: 0.0436, bottom: 0.2636 },
      { what: 'the name box', left: 0.3027, right: 1, top: 0.0436, bottom: 0.2668 },
    ],
    marks: [{ what: 'the two symbols', left: 0, right: 0.2727, top: 0.6565, bottom: 0.9564 }],
    nameRow: 0.2668,
    below: 1,
  },
}

/** Where the card paints a picture of `shape` (height / width), in fractions of the card. */
export function artBox(kind, shape = ASKED_SHAPE) {
  const { size, x, y } = WINDOWS[kind].art
  const height = size * shape * CARD.width / CARD.height
  return { left: (1 - size) * x, top: (1 - height) * y, width: size, height }
}

/** A box of the card in fractions of the picture. It may reach outside 0..1. */
export function onPicture(kind, box, shape = ASKED_SHAPE) {
  const art = artBox(kind, shape)
  return {
    what: box.what,
    left: (box.left - art.left) / art.width,
    right: (box.right - art.left) / art.width,
    top: (box.top - art.top) / art.height,
    bottom: (box.bottom - art.top) / art.height,
  }
}

/** The part of the picture that lies on the card at all, in fractions of the picture. */
export function shownPart(kind, shape = ASKED_SHAPE) {
  const whole = onPicture(kind, { left: 0, right: 1, top: 0, bottom: 1 }, shape)
  const clamp = value => Math.min(1, Math.max(0, value))
  return { left: clamp(whole.left), right: clamp(whole.right), top: clamp(whole.top), bottom: clamp(whole.bottom) }
}

/**
 * The clear zone in the form's terms, as fractions of the picture's height: where the name
 * row ends and where the power (or, on a hummingbird card, the card's lower edge) begins.
 */
export function clearZone(kind, shape = ASKED_SHAPE) {
  const { nameRow, below } = WINDOWS[kind]
  const row = onPicture(kind, { left: 0, right: 1, top: nameRow, bottom: below }, shape)
  return { top: row.top, bottom: Math.min(1, row.bottom) }
}
