/**
 * Enter on a cross that leaves a card: the cross in the bar of a card's page, and the cross in the
 * corner of a bonus card's dialog. Each hands every keydown on it here.
 *
 * A browser clicks the button or the link that has the keyboard at every repeat of an Enter that is
 * held down, with Shift held as well, and such a click says nothing of the key it came from. (With
 * Control, Alt or Meta held Chromium clicks nothing at Enter, and the card stays; the rule is made
 * for such an Enter all the same, and ends when Enter is let go.) The first Enter leaves the card.
 * By the time the key repeats, the keyboard is on the cross of the card before, or back on what the
 * card was opened with (a guess's row of the daily puzzle): a repeat would go a step further, or
 * open the card again. So an Enter that pressed a cross presses nothing else while it is held: its
 * repeats are cancelled wherever they land, until Enter is let go. Space clicks once, when it is
 * let go, and is left alone.
 *
 * The cross of the bonus cards field of the filter panel hands its keys here as well. It goes with
 * what it cleared, and the keyboard is then in the field, whose list of suggestions is open with
 * its first card marked. That list chooses the marked card at an Enter whether or not the key was
 * cancelled, so a cancelled repeat chose a bonus card that nobody asked for. For that cross the
 * repeats are `'unheard'`: they end at the window, before anything in the page hears them.
 */
export function enterPressesOnce(key: KeyboardEvent, view: Window, repeats: 'cancelled' | 'unheard' = 'cancelled') {
  if (key.key !== 'Enter')
    return
  if (key.repeat)
    return key.preventDefault()
  const over = () => {
    view.removeEventListener('keydown', spent, true)
    view.removeEventListener('keyup', letGo, true)
  }
  // An Enter that is no repeat is a press of its own: the key was let go where the page did not
  // hear of it, so the rule cannot outlast the press it was made for.
  const spent = (later: KeyboardEvent) => {
    if (later.key !== 'Enter')
      return
    if (!later.repeat)
      return over()
    later.preventDefault()
    if (repeats === 'unheard')
      later.stopImmediatePropagation()
  }
  // Enter itself: a Shift that was held with it can be let go first, and Enter still repeats then.
  const letGo = (up: KeyboardEvent) => {
    if (up.key === 'Enter')
      over()
  }
  // On the window, before anything in the page hears the key, and beyond the cross's own time: the
  // cross is gone with its card when the repeats come.
  view.addEventListener('keydown', spent, true)
  view.addEventListener('keyup', letGo, true)
}
