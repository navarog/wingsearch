/**
 * What a click does in a row of the filter panel whose values a bird has exactly one of: its power
 * colour, its nest type, the way its beak points. Such a row says which of its values are in the list.
 *
 * It starts with every value in the list. A player who clicks one of them wants to see that one, so the
 * click keeps it and takes the others away; it used to take away the one that was clicked, and to see
 * one colour a player had to click the four others. After that a click adds a value or takes one away.
 * A row that would be left with nothing shows everything again, because a list without a single bird
 * is no answer to any click.
 *
 * Pure functions over the same objects the query has always had (`{ brown: true, pink: false, ... }`),
 * so the address and the reducer know nothing of this: `?power=yellow` is what it always was.
 */
export type Choice = { [name: string]: boolean }

const every = <Row extends Choice>(values: Row, on: boolean): Row =>
    Object.fromEntries(Object.keys(values).map(name => [name, on])) as Row

/** True when the row takes nothing out of the list: each of the buttons on screen is switched on. */
export const showsEverything = (values: Choice, offered: string[]): boolean =>
    offered.every(name => values[name])

/**
 * The row after a click on `name`. `offered` are the values that have a button on screen: teal and
 * yellow powers have none while no set with such a power is switched on, and what "every value" means
 * is judged by what the player can see. A value without a button follows the others: it is taken away
 * with them and comes back with them.
 *
 * `whenNoneIsLeft` is what the row falls back to when the click switched off the last value that was on.
 * For colours and nests that is everything. The beaks are the one row with a list of its own behind
 * "neither left nor right" (the birds whose beak points neither way), so there it is `'nothing'`.
 */
export const choose = <Row extends Choice>(
    values: Row, name: string, offered: string[], whenNoneIsLeft: 'everything' | 'nothing' = 'everything'
): Row => {
    if (showsEverything(values, offered))
        return { ...every(values, false), [name]: true }

    const next = { ...values, [name]: !values[name] }
    if (showsEverything(next, offered))
        return every(values, true)
    if (!offered.some(value => next[value]))
        return every(values, whenNoneIsLeft === 'everything')
    return next
}

/** The row with every value in the list again. */
export const everything = <Row extends Choice>(values: Row): Row => every(values, true)

/**
 * A filter of steps (the eggs a bird holds, what a bird costs): one button a number, each pressed
 * by itself, by the rule above. `all` are the numbers that have a button. With every number in the
 * list none is pressed, and a press keeps the one that was pressed; after that a press adds a
 * number or takes one away, and a set that would hold none, or all, shows everything again.
 */
export const chooseStep = (pressed: number[], step: number, all: number[]): number[] => {
    const before = pressed.length === all.length ? [] : pressed
    const after = before.includes(step) ? before.filter(each => each !== step) : [...before, step]
    return after.length && after.length < all.length ? all.filter(each => after.includes(each)) : [...all]
}

/**
 * The way a bird's beak points. The query has two switches, left and right: both on is no filter,
 * one on keeps the birds whose beak points that way, and neither on keeps the birds whose beak
 * points neither way. So the row can say one of three things, or nothing, and never two of them:
 * a press on what is pressed takes the filter away, and a press on another keeps that one alone.
 */
export type BeakSide = 'left' | 'right' | 'neither'

export const beakSide = (beak: { left: boolean, right: boolean }): BeakSide | null =>
    beak.left && beak.right ? null : beak.left ? 'left' : beak.right ? 'right' : 'neither'

export const chooseBeak = (beak: { left: boolean, right: boolean }, side: BeakSide): { left: boolean, right: boolean } =>
    beakSide(beak) === side ? { left: true, right: true } : { left: side === 'left', right: side === 'right' }
