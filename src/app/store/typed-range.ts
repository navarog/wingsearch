import { SearchQuery } from './app.interfaces'
import { phrase } from '../phrase'
import { RANGE_ENDS, heldNumber } from './view-address'

/**
 * The two filters of a lowest and a highest number that a visitor types: points and wingspan. The
 * form shows two fields, and for the wingspan a button for the flightless birds, whose wingspan is
 * printed as `*`. Pure functions between what the fields hold and what the query holds:
 *
 * - An empty field leaves that end open. What is no number counts as an empty field. A comma is
 *   read as a point, and a number may begin or end with its point.
 * - A number is taken as it is, also one that no card holds.
 * - The first number above the second fits no bird.
 * - `*`, the flightless birds: left alone, they are in every typed range, as they always were, and
 *   nothing is said of them without a range. Said the other way, they are taken out of a typed
 *   range, or shown alone without one.
 */
export type RangeKey = 'points' | 'wingspan'

/** What the fields of a range hold: the two texts, and what was said of `*` (null while it is left alone). */
export interface TypedFields {
    from: string
    to: string
    star: boolean | null
}

type Wingspan = SearchQuery['wingspan']

/**
 * A field's text as a keyboard of any width types it: a full-width digit, point, comma, minus or
 * star (`７`, `．`, `，`, `－`, `＊`, which a Japanese keyboard types) is the plain one (NFKC, as
 * the search field reads a text).
 */
export const typedText = (text: string): string => String(text ?? '').normalize('NFKC').trim()

/** A field's text as a number; null for an empty field; NaN for what is no number. */
export const typedNumber = (text: string): number | null => {
    const typed = typedText(text).replace(',', '.')
    return typed === '' ? null : /^-?(\d+\.?\d*|\.\d+)$/.test(typed) ? heldNumber(Number(typed)) : NaN
}

/** The fields as a range: its two ends (null for an open one), and what follows from them. */
export const readFields = (key: RangeKey, fields: TypedFields) => {
    const [a, b] = [typedNumber(fields.from), typedNumber(fields.to)]
    const lo = Number.isNaN(a) ? null : a
    const hi = Number.isNaN(b) ? null : b
    const open = lo === null && hi === null
    return {
        lo, hi, open,
        badFrom: Number.isNaN(a),
        badTo: Number.isNaN(b),
        crossed: lo !== null && hi !== null && lo > hi,
        // Left alone, `*` goes with a typed range and is off without one.
        star: key === 'wingspan' && (fields.star === null ? !open : fields.star),
    }
}

/**
 * The fields with nothing in them that does not show. `*` is kept only where it was said against
 * what it is when it is left alone: off beside a typed range, on without one. Said the way it is
 * anyway, it is left alone again (null). Otherwise two forms that look the same would give two
 * lists: on and off again with no range typed looks like a form that was never touched, and a
 * range typed after that would leave the flightless birds out.
 */
export const settled = (key: RangeKey, fields: TypedFields): TypedFields =>
    fields.star !== null && (key !== 'wingspan' || fields.star === !readFields(key, fields).open)
        ? { ...fields, star: null }
        : fields

/** What the query holds for the fields. An open end is the end no card is past. */
export const toQuery = (key: RangeKey, fields: TypedFields): Wingspan => {
    const { lo, hi, open, crossed, star } = readFields(key, fields)
    const ends = RANGE_ENDS[key]
    if (open)
        return key === 'wingspan' && star ? { ...ends, flightless: 'only' } : { ...ends }
    // The first number above the second: no bird fits, a flightless one neither.
    if (crossed)
        return key === 'wingspan' ? { min: lo, max: hi, flightless: 'out' } : { min: lo, max: hi }
    const range = { min: lo ?? Math.min(ends.min, hi), max: hi ?? Math.max(ends.max, lo) }
    return key === 'wingspan' && !star ? { ...range, flightless: 'out' } : range
}

/** The fields that say what the query holds: an end that is open stays empty. */
export const toFields = (key: RangeKey, value: Wingspan): TypedFields => {
    const ends = RANGE_ENDS[key]
    const whole = value.min === ends.min && value.max === ends.max
    const crossed = value.min > value.max
    if (whole && value.flightless !== 'out')
        return { from: '', to: '', star: value.flightless === 'only' ? true : null }
    return {
        from: whole || crossed || value.min !== ends.min ? String(value.min) : '',
        to: whole || crossed || value.max !== ends.max ? String(value.max) : '',
        // A range whose first number is the higher takes the flightless birds out by itself.
        star: value.flightless === 'out' && !crossed ? false : null,
    }
}

/** Whether the query's range is the one that filters nothing. */
export const wholeRange = (key: RangeKey, value: Wingspan): boolean =>
    value.min === RANGE_ENDS[key].min && value.max === RANGE_ENDS[key].max && !value.flightless

/**
 * The ranges the cards hold, one press each: the pills under the fields. `label` is the pill's own
 * fixed name, which is what the count is told of a press; `low` and `high` say the pills at the
 * two ends, which are written in words.
 */
export const RANGE_PILLS: { [key in RangeKey]: readonly { min: number, max: number, label: string, low?: boolean, high?: boolean }[] } = {
    points: [
        { min: 0, max: 2, label: '0-2' },
        { min: 3, max: 4, label: '3-4' },
        { min: 5, max: 6, label: '5-6' },
        { min: 7, max: 9, label: '7-9' },
    ],
    wingspan: [
        { min: 0, max: 30, label: 'up-to-30', low: true },
        { min: 31, max: 40, label: '31-40' },
        { min: 41, max: 50, label: '41-50' },
        { min: 51, max: 65, label: '51-65' },
        { min: 66, max: 75, label: '66-75' },
        { min: 76, max: 100, label: '76-100' },
        { min: 101, max: 500, label: 'over-100', high: true },
    ],
}

/** What the count is told of the flightless birds' button: a member of the wingspan's family. */
export const FLIGHTLESS_PRESSED = 'flightless'

/** What the birds of the site hold: the lowest and the highest number, and the number of the hummingbird cards. */
export interface Held { lo: number, hi: number, hummingbirds: number }

/**
 * Something the form says: a text of the interface (a row of the translators' sheet) with what
 * fills its places, each a thing said in its turn, a number or plain characters; or plain
 * characters alone, which no language changes (a number, a bird's name); or a heading and what is
 * said under it, with a colon between the two, as a card's page says the way a beak points.
 */
export type Said = { text: string, fill?: { [place: string]: Said | string | number } } | { plain: string }
    | { head: Said, of: Said }

const STAR_IN_A_FIELD = phrase('For the birds printed “*”, press “* flightless” under the fields: a field takes a number.')
const TWO_NO_NUMBERS = phrase('“{first}” and “{second}” are no numbers: both ends are left open.')

/**
 * The line under the fields: what is wrong with what was typed, or that no card holds such a
 * number. Null where there is nothing to say. `swap` says that the two numbers can change places.
 */
export const rangeLine = (key: RangeKey, fields: TypedFields, held: Held): { said: Said, swap: boolean } | null => {
    const { lo, hi, open, crossed, badFrom, badTo } = readFields(key, fields)
    const bad = [badFrom && fields.from.trim(), badTo && fields.to.trim()].filter(text => text) as string[]
    if (key === 'wingspan' && bad.some(text => typedText(text) === '*'))
        return { said: { text: STAR_IN_A_FIELD }, swap: false }
    if (bad.length === 1)
        return { said: { text: phrase('“{text}” is no number: that end is left open.'), fill: { text: bad[0] } }, swap: false }
    if (bad.length === 2)
        return { said: { text: TWO_NO_NUMBERS, fill: { first: bad[0], second: bad[1] } }, swap: false }
    if (crossed)
        return { said: { text: phrase('From {lo} is above To {hi}: no bird fits.'), fill: { lo, hi } }, swap: true }
    if (open || !((lo !== null && lo > held.hi) || (hi !== null && hi < held.lo)))
        return null
    const hummingbirds = (lo === null || lo <= held.hummingbirds) && (hi === null || hi >= held.hummingbirds)
    const fill = { lo: held.lo, hi: held.hi, n: held.hummingbirds }
    const text = key === 'points'
        ? (hummingbirds
            ? phrase('No bird holds such a number: the site’s birds have {lo} to {hi} points. The hummingbird cards hold {n}.')
            : phrase('No card holds such a number: the site’s birds have {lo} to {hi} points.'))
        : (hummingbirds
            ? phrase('No bird holds such a number: the site’s birds have {lo} to {hi} cm, or *. The hummingbird cards hold {n}.')
            : phrase('No card holds such a number: the site’s birds have {lo} to {hi} cm, or *.'))
    return { said: { text, fill }, swap: false }
}

/**
 * A range in words, as the head of its filter and its chip say it: `3 to 5`, `7 or more`, `up to
 * 30 cm`, `41 to 50 cm, and *`, `* only`. Null for the range that filters nothing.
 */
export const rangeWords = (key: RangeKey, value: Wingspan): Said | null => {
    if (wholeRange(key, value))
        return null
    const ends = RANGE_ENDS[key]
    const cm = key === 'wingspan'
    if (cm && value.flightless === 'only')
        return { text: phrase('* only') }
    const [lo, hi] = [value.min, value.max]
    const crossed = lo > hi
    const whole = lo === ends.min && hi === ends.max
    const numbers: Said = crossed || whole || (lo !== ends.min && hi !== ends.max)
        ? (lo === hi && cm ? { text: phrase('{n} cm'), fill: { n: lo } }
            : lo === hi ? { plain: String(lo) }
            : { text: cm ? phrase('{lo} to {hi} cm') : phrase('{lo} to {hi}'), fill: { lo, hi } })
        : lo !== ends.min ? { text: cm ? phrase('{n} cm or more') : phrase('{n} or more'), fill: { n: lo } }
        : { text: cm ? phrase('up to {n} cm') : phrase('up to {n}'), fill: { n: hi } }
    if (crossed)
        return { text: phrase('{range} (no bird: the lower number is the higher)'), fill: { range: numbers } }
    if (!cm)
        return numbers
    return { text: value.flightless === 'out' ? phrase('{range}, without *') : phrase('{range}, and *'), fill: { range: numbers } }
}
