#!/usr/bin/env python3
"""anage_rule.py: from the cells of a bird's row of AnAge to the lines a page may show. No model writes a line: each
is one fixed pattern, filled with the cell's own number.

Six facts, each from the column that names it and from no other:

    weight       Adult weight (g)                              Its size
    life         Maximum longevity (yrs)                       Conservation
    clutch       Litter/Clutch size                            Nesting
    incubation   Gestation/Incubation (days)                   Nesting
    clutches     Litters/Clutches per year                     Nesting
    maturity     Female maturity (days), Male maturity (days)  Nesting

When no line is made:

  - the row is rated anything but “acceptable” or “high” in `Data quality` (the release has two other words,
    “low” and “questionable”): no line at all from that row;
  - the cell is empty;
  - a number of eggs, of clutches or of days has a fraction (4.5): by its look a mean, and the file does not say
    so. A weight and a number of years may have one: they are measures;
  - a cell is no plain number above nought, or (for the longest life) `Specimen origin` or `Sample size` holds a
    word this rule does not know.

What a line says, and no more:

  - the figure is the cell's own number, every digit of it, with a comma between the thousands, and the unit is the
    column's: grams, years, days. No span is made;
  - after the cell's own number a second unit stands in brackets where one of two fixed sums gives it, and nowhere
    else: a maturity whose days are a whole multiple of 365 says the whole years (“730 days (2 years)”), and a
    weight of 1,000 g or more says the kilograms, to three digits that count, with the word “about” (“38,925 g
    (about 38.9 kg)”). Nothing else is rounded, nothing else is turned into another unit;
  - the longest life says “in the wild” or “in captivity” as `Specimen origin` does, and neither when that cell
    says “unknown”; with a `Sample size` of “tiny” or “small” it says “at least”;
  - no “on average”, no “usually”, and “about” only before the kilograms in brackets; a sex only where the column
    names one; the columns say “maturity” and “incubation” and “clutches”, and so do the lines;
  - the cell `Source` is written as the file has it where it is empty or holds numbers of references. Where it
    names a person (“…, pers. comm.”) a record says “a personal communication” in the name's place.

Every line names AnAge. The fixed words (the patterns, the counted things, the two brackets of a second unit, the
words of the box behind a line's “i” and of the line in a page's sources) are listed in
dataset/anage-words-approved.txt, one on a line.

`Body mass (g)`, `Metabolic rate (W)`, `Temperature (K)` and every column not named above are never read here.

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import decimal
import re

ORIGIN, SAMPLE, QUALITY, SOURCE = 'Specimen origin', 'Sample size', 'Data quality', 'Source'
# The cells that qualify a figure. The record of a line keeps each of them, with its column.
QUALIFYING = (ORIGIN, SAMPLE, QUALITY, SOURCE, 'References')
GOOD_QUALITY = ('acceptable', 'high')
ORIGINS = ('wild', 'captivity', 'unknown')
SMALL_SAMPLES = ('tiny', 'small')
SAMPLES = SMALL_SAMPLES + ('medium', 'large', 'huge')

# Each fact: its id, the part of a page it belongs to with the part's heading, its columns, whether its number counts
# things (then no fraction) or measures, and the counted thing in the singular and the plural ('' where the unit is a sign).
# The part of a fact is said here and nowhere else in the rule: `fact(fid)[1]`.
FACTS = (
    ('weight', 'size', 'Its size', ('Adult weight (g)',), 'measure', ''),
    ('life', 'conservation', 'Conservation', ('Maximum longevity (yrs)',), 'measure', 'year'),
    ('clutch', 'nesting', 'Nesting', ('Litter/Clutch size',), 'count', 'egg'),
    ('incubation', 'nesting', 'Nesting', ('Gestation/Incubation (days)',), 'count', 'day'),
    ('clutches', 'nesting', 'Nesting', ('Litters/Clutches per year',), 'count', 'clutch'),
    ('maturity', 'nesting', 'Nesting', ('Female maturity (days)', 'Male maturity (days)'), 'count', 'day'),
)
FACT_IDS = tuple(f[0] for f in FACTS)
COLUMNS = tuple(c for f in FACTS for c in f[3])
UNITS = {'year': ('year', 'years'), 'egg': ('egg', 'eggs'), 'day': ('day', 'days'), 'clutch': ('clutch', 'clutches')}

# The patterns, letter for letter. {figure} and {figure2} are places for a number, {unit} and {unit2} for a counted
# thing (UNITS), {also} and {also2} for nothing or for the same number in a second unit, in brackets (ALSO).
# Everything else is fixed.
PATTERNS = {
    'weight': 'AnAge lists an adult weight of {figure} g{also}.',
    'life-unknown': 'AnAge lists the longest life on record as {figure} {unit}.',
    'life-wild': 'AnAge lists the longest life on record as {figure} {unit}, in the wild.',
    'life-captivity': 'AnAge lists the longest life on record as {figure} {unit}, in captivity.',
    'life-least-unknown': 'AnAge lists the longest life on record as at least {figure} {unit}.',
    'life-least-wild': 'AnAge lists the longest life on record as at least {figure} {unit}, in the wild.',
    'life-least-captivity': 'AnAge lists the longest life on record as at least {figure} {unit}, in captivity.',
    'clutch': 'AnAge lists a clutch of {figure} {unit}.',
    'incubation': 'AnAge lists an incubation of {figure} {unit}.',
    'clutches': 'AnAge lists {figure} {unit} a year.',
    'maturity-same': 'AnAge lists maturity at {figure} {unit}{also}, for females and for males.',
    'maturity-both': 'AnAge lists maturity at {figure} {unit}{also} for females and at {figure2} {unit2}{also2} for males.',
    'maturity-female': 'AnAge lists maturity at {figure} {unit}{also} for females.',
    'maturity-male': 'AnAge lists maturity at {figure} {unit}{also} for males.',
}

# The second unit, in brackets after the cell's own number: which fact has one, and the two fixed sums. A number of
# days that is a whole multiple of DAYS_IN_A_YEAR is that many whole years; a weight of GRAMS_IN_A_KILOGRAM or more
# is so many kilograms, cut to DIGITS_OF_KILOGRAMS digits that count (the next digit rounds it, a five upwards). No
# other fact has a second unit, and no other sum is made.
ALSO = {'weight': 'kilograms', 'maturity': 'years'}
DAYS_IN_A_YEAR, GRAMS_IN_A_KILOGRAM, DIGITS_OF_KILOGRAMS = 365, 1000, 3
ALSO_YEARS = '({figure} {unit})'
ALSO_KILOGRAMS = '(about {figure} kg)'

# The cell `Source` where it names a person, and what a record writes in the name's place. No page shows that cell
# (shown_cells), so these words are no fixed word of a page.
PERSONAL = re.compile(r'.*\bpers\. comm\.\Z', re.S)
PERSONAL_WORDS = 'a personal communication'

# The words behind a line's “i” and in a page's sources. {build}, {day}, {licence}, {body}, {body_short} are places for
# what the pin gives, {key}, {name}, {cells} for what the row gives.
BOX_TITLE = 'AnAge’s entry'
BOX_CELLS = 'AnAge, Build {build}, entry {key} ({name}): {cells}.'
BOX_REFERENCES = 'AnAge cites the references for this entry by number. This site has not read them.'
BOX_SOURCE = 'AnAge, Build {build}, released on {day}. AnAge’s data is under {licence}.'
BOX_LINK = 'See AnAge'
SOURCES_LINE = ('AnAge, Build {build} ({day}), a database of the {body} ({body_short}). Data under {licence}. '
                'The figures are AnAge’s own numbers; a figure in brackets is the same number in a second unit, worked out by this site.')
# The place of the holder's name in the line of the sources: words with the place {holder}, which is filled with the
# holder the pin keeps (licence.copyright.holder, as the host's page on its terms names it). The words follow the
# line and are fixed words like the others. The licence asks for the name: CC BY 3.0 Unported, section 4(b), read in
# its own text on 10 Dec 2026: who passes the work on keeps its copyright notices and gives “the name of the
# Original Author (or pseudonym, if applicable) if supplied”, and the host's page supplies it in the sentence on its
# copyright that the pin keeps. Empty, the line would name no holder.
SOURCES_HOLDER = ' © {holder}.'
SOURCES_LINK = 'AnAge'
LICENCE_LINK = 'The licence'

# Why a fact gives no line: a short word for a table, and the sentence it stands for.
WHY = {
    'quality': 'the row is rated “%s”, and a row that is not rated “acceptable” or “high” gives no line',
    'empty': 'the cell is empty',
    'fraction': 'a number of %s with a fraction (%s): by its look a mean, and the file does not say so',
    'shape': 'the cell (%s) is no plain number above nought',
    'origin': '“Specimen origin” holds a word this rule does not know (%s)',
    'sample': '“Sample size” holds a word this rule does not know (%s)',
}

NUMBER = re.compile(r'(?:0|[1-9][0-9]*)(?:\.[0-9]+)?\Z')
WHOLE = re.compile(r'[1-9][0-9]*\Z')
MONTHS = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')


def fact(fid):
    return next(f for f in FACTS if f[0] == fid)


def figure(cell):
    """The cell's own number as a page writes it: every digit, a comma between the thousands of its whole part."""
    whole, dot, rest = cell.partition('.')
    groups = []
    while len(whole) > 3:
        groups.insert(0, whole[-3:])
        whole = whole[:-3]
    return ','.join([whole] + groups) + dot + rest


def unit(thing, cell):
    """The counted thing in the singular for exactly one, else in the plural."""
    one, many = UNITS[thing]
    return one if cell == '1' else many


def kilograms(cell):
    """A number of grams as kilograms, cut to the digits that count: '38925' gives '38.9', '1005' gives '1.01', '2500'
    gives '2.5' (no nought is written at the end after a point)."""
    kg = decimal.Decimal(cell) / GRAMS_IN_A_KILOGRAM
    step = decimal.Decimal(1).scaleb(kg.adjusted() - DIGITS_OF_KILOGRAMS + 1)
    text = format(kg.quantize(step, rounding=decimal.ROUND_HALF_UP), 'f')
    return text.rstrip('0').rstrip('.') if '.' in text else text


def also(fid, cell):
    """The second unit of a fact's cell as it follows the cell's own number: a space and the brackets, or '' where
    neither fixed sum gives one."""
    if ALSO.get(fid) == 'years' and WHOLE.match(cell) and int(cell) % DAYS_IN_A_YEAR == 0:
        years = str(int(cell) // DAYS_IN_A_YEAR)
        return ' ' + ALSO_YEARS.format(figure=figure(years), unit=unit('year', years))
    if ALSO.get(fid) == 'kilograms' and float(cell) >= GRAMS_IN_A_KILOGRAM:
        return ' ' + ALSO_KILOGRAMS.format(figure=figure(kilograms(cell)))
    return ''


def source_words(cell):
    """The cell `Source` as a record writes it: as the file has it, but for a cell that names a person."""
    return PERSONAL_WORDS if PERSONAL.match(cell) else cell


def day_words(day):
    """2023-07-03 as “3 July 2023”."""
    y, m, d = day.split('-')
    return '%d %s %s' % (int(d), MONTHS[int(m) - 1], y)


def refused(why, *detail):
    """No line, and why: the reason's word, the cell that gives the reason (the last thing named), the reason in words."""
    return {'line': None, 'why': why, 'detail': detail[-1] if detail else '', 'says': WHY[why] % detail}


def cell_problem(cell, kind, thing):
    """None when the cell may stand as a figure of its kind; else why it may not."""
    if not NUMBER.match(cell) or float(cell) <= 0:
        return refused('shape', cell)
    if kind == 'count' and not WHOLE.match(cell):
        return refused('fraction', UNITS[thing][1], cell)
    return None


def write(fid, row):
    """What the rule makes of one fact of one row: {'line': the sentence, 'pattern': its pattern's name, 'cells':
    [(column, cell)] it is made of, …}, or {'line': None, 'why': …, 'says': …} when it makes none."""
    _, part, section, columns, kind, thing = fact(fid)
    if row[QUALITY] not in GOOD_QUALITY:
        return refused('quality', row[QUALITY])
    cells = [(c, row[c]) for c in columns if row[c] != '']
    if not cells:
        return refused('empty')
    for _, cell in cells:
        bad = cell_problem(cell, kind, thing)
        if bad:
            return bad
    first = cells[0][1]
    gaps = {'figure': figure(first), 'unit': unit(thing, first) if thing else '', 'also': also(fid, first)}
    if fid == 'life':
        if row[ORIGIN] not in ORIGINS:
            return refused('origin', row[ORIGIN])
        if row[SAMPLE] not in SAMPLES:
            return refused('sample', row[SAMPLE])
        pattern = 'life-%s%s' % ('least-' if row[SAMPLE] in SMALL_SAMPLES else '', row[ORIGIN])
    elif fid == 'maturity':
        female, male = row[columns[0]], row[columns[1]]
        if female and male and female != male:
            pattern = 'maturity-both'
            gaps.update(figure2=figure(male), unit2=unit(thing, male), also2=also(fid, male))
        elif female and male:
            pattern = 'maturity-same'
        else:
            pattern = 'maturity-female' if female else 'maturity-male'
    else:
        pattern = fid
    return {'line': PATTERNS[pattern].format(**gaps), 'why': '', 'says': '', 'fact': fid, 'pattern': pattern, 'part': part,
            'section': section, 'cells': cells, 'qualifying': [(c, source_words(row[c]) if c == SOURCE else row[c]) for c in QUALIFYING]}


def lines(row):
    """Every fact of a row, in the order of FACTS: [(fact id, what `write` makes of it)]."""
    return [(fid, write(fid, row)) for fid in FACT_IDS]


# ---- what a visitor sees behind the “i” and in the sources ----
def shown_cells(made):
    """The cells a line's box shows: those the line is made of, and those that shaped it or let it stand."""
    q = dict(made['qualifying'])
    with_them = (ORIGIN, SAMPLE, QUALITY) if made['fact'] == 'life' else (QUALITY,)
    return list(made['cells']) + [(c, q[c]) for c in with_them]


def cells_words(cells):
    return '; '.join('%s: %s' % (c, v if v != '' else '(empty)') for c, v in cells)


def box(made, row, pin):
    """The texts of the box behind a line's “i”, in their order: [(what it is, the text, the address it links or '')]."""
    of = {'build': pin['release']['build'], 'day': day_words(pin['release']['day']), 'licence': pin['licence']['name'],
          'key': row[pin['table']['key']], 'name': '%s %s' % (row['Genus'], row['Species']), 'cells': cells_words(shown_cells(made))}
    return [('title', BOX_TITLE, ''),
            ('cells', BOX_CELLS.format(**of), ''),
            ('references', BOX_REFERENCES, ''),
            ('source', BOX_SOURCE.format(**of), ''),
            ('link', BOX_LINK, pin['credit']['address']),
            ('link', LICENCE_LINK, pin['licence']['deed'])]


def sources_line(pin):
    """The one line of a page's sources for every line that rests on AnAge: (the text, [(a link's words, its address)])."""
    of = {'build': pin['release']['build'], 'day': day_words(pin['release']['day']), 'licence': pin['licence']['name'],
          'body': pin['credit']['body'], 'body_short': pin['credit']['body_short']}
    holder = SOURCES_HOLDER.format(holder=pin['licence']['copyright']['holder']) if SOURCES_HOLDER else ''      # the name as the host's page has it
    return SOURCES_LINE.format(**of) + holder, [(SOURCES_LINK, pin['credit']['address']), (LICENCE_LINK, pin['licence']['deed'])]


def fixed_words():
    """Every fixed word of this file, as the approved list holds it: the patterns, the counted things, the words of
    the box and of the sources."""
    out = list(PATTERNS.values())
    out += [w for pair in UNITS.values() for w in pair]
    out += [ALSO_YEARS, ALSO_KILOGRAMS]
    out += [BOX_TITLE, BOX_CELLS, BOX_REFERENCES, BOX_SOURCE, BOX_LINK, SOURCES_LINE, SOURCES_LINK, LICENCE_LINK]
    return out + ([SOURCES_HOLDER] if SOURCES_HOLDER else [])
