#!/usr/bin/env python3
"""anage_record.py: the record of a line that rests on a row of AnAge, and the check that holds such a line.

One line of the record for each cell a fact is made of (a maturity with a figure for each sex has two), in the 36
columns of the build's record. No column is added: what this kind of source needs has a place in them.

    entry                the place of the fact: ds:anage:<build>:<the row's HAGRID>:<the column's name>
    passage              the cells as the file has them, each with its column: the fact's own cell, then the five
                         that qualify it (Specimen origin, Sample size, Data quality, Source, References); a `Source`
                         that names a person is written “a personal communication”
    book                 AnAge, its build, the row
    text_layer_file      the archive's name in its address, and the member inside it
    text_layer_sha256    the SHA-256 of the archive and of the member
    scan                 the address the archive was fetched from
    proved               by which tool the cells are read, and when the file was asked for
    part, source_kind, source_revision, licence
                         the part of the page; `dataset`; the build's number; the licence's name
    kind                 `ds`: a line made by a fixed pattern from cells
    second_reader        whether a second reader has read the line's pattern and found it true, on the words the
                         pattern has today (dataset/anage-patterns-read.json, written by dataset/anage_read.py)

A place is “release, HAGRID, column”: the build of the pin stands in every line, and a line of another build is
refused before anything else is read, because a new build shuffles the keys.

`problems` reads every recorded cell anew from the pinned table and says what a line is not. It gives each faulty
fact one word, the first of this order that fits, so that every fault has one name:

    form      the line is not in the form above (its columns, its kind, its licence, its pattern's reading)
    release   it names another build than the pin's
    row       its row is no row of the file, is no bird's, or is not the row of the line's bird
    column    its fact is none of the six, or it rests on a column that the fact's rule does not name
    part      it stands in another part of the page than its fact's
    person    it writes out a `Source` that names a person
    cell      a recorded cell is not the cell of the file
    quality   its row is not rated “acceptable” or “high”
    count     a number of eggs, clutches or days stands there with a fraction
    origin    it says “in the wild” or “in captivity” where `Specimen origin` does not, or does not where it does
    hedge     it lacks “at least” with a sample rated “tiny” or “small”, or has it without one
    line      it is, for any other reason, not what its pattern makes of its cells
    second    a second unit in brackets is not the fixed sum of its cell (whole years of a maturity whose days are a
              whole multiple of 365; kilograms to three digits that count, with “about”, of a weight from 1,000 g),
              or one is missing, or one stands where no sum gives it

The check has its own lists of the columns, the ratings and the words, apart from the rule's (anage_rule.py), so
that a slip in the rule is seen here. The patterns' words are the rule's: they are held by the approved list.

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import fractions
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import anage  # noqa: E402
import anage_rule  # noqa: E402

READINGS = os.path.join(HERE, 'anage-patterns-read.json')

# The columns of the build's record, in its order.
COLUMNS = ['bird', 'page', 'section', 'fact', 'kind', 'shown', 'passage_no', 'entry', 'passage', 'differences', 'book', 'printed_page',
           'leaf', 'text_layer_file', 'text_layer_sha256', 'page_picture', 'page_picture_sha256', 'scan', 'whose', 'proved',
           'read_on_the_picture', 'second_reading', 'note', 'part', 'source_kind', 'source_revision', 'licence', 'sentence_sha256',
           'sentence_words', 'longest_shared_run', 'shared_run_words', 'share_in_runs', 'share_in_order', 'close_to_wikipedia', 'shown_as',
           'second_reader']
KIND, SOURCE_KIND, DATASET = 'ds', 'dataset', 'anage'
ENTRY = 'ds:%s:%s:%s:%s'                                   # the data set, the build, the row's key, the column
PASSAGE = 'AnAge, Build %s, entry %s (%s): %s.'
BOOK = 'AnAge, Build %s, entry %s'
PROVED = 'the cells are read in the pinned file by dataset/anage.py (the file was asked for at %s)'
NOTE = 'a line made by the fixed pattern “%s” from the cells; what AnAge cites for them was not read'
NOT_READ = 'the pattern “%s”: not read yet'
READ_TRUE = 'the pattern “%s”: true (round %s)'
EMPTY = '(empty)'

# The check's own lists (not the rule's): which fact rests on which columns and stands in which part, which ratings let a
# line stand, which facts count things, and the words a line may say of a place and of a small sample.
NAMED = {
    'anage-weight': (('Adult weight (g)',), 'size'),
    'anage-life': (('Maximum longevity (yrs)',), 'conservation'),
    'anage-clutch': (('Litter/Clutch size',), 'nesting'),
    'anage-incubation': (('Gestation/Incubation (days)',), 'nesting'),
    'anage-clutches': (('Litters/Clutches per year',), 'nesting'),
    'anage-maturity': (('Female maturity (days)', 'Male maturity (days)'), 'nesting'),
}
QUALIFYING = ('Specimen origin', 'Sample size', 'Data quality', 'Source', 'References')
MAY_STAND = ('acceptable', 'high')
COUNTED = {'anage-clutch': ('egg', 'eggs'), 'anage-incubation': ('day', 'days'), 'anage-clutches': ('clutch', 'clutches'),
           'anage-maturity': ('day', 'days')}
MEASURED = {'anage-weight': None, 'anage-life': ('year', 'years')}
SAYS_WILD, SAYS_CAPTIVITY, SAYS_AT_LEAST = ', in the wild', ', in captivity', ' at least '
SMALL = ('tiny', 'small')
ORDER = ('form', 'release', 'row', 'column', 'part', 'person', 'cell', 'quality', 'count', 'origin', 'hedge', 'line', 'second')
# A `Source` that names a person, and the words a record has in the name's place.
A_PERSON, SAYS_PERSONAL = re.compile(r'pers\. comm\.\Z'), 'a personal communication'
# Which fact may have a second unit in brackets, and the two sums: 365 days are a year, 1,000 g a kilogram.
SECOND = {'anage-weight': 'kg', 'anage-maturity': 'years'}

A_FIGURE = r'[0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?'
PASSAGE_RX = re.compile(r'AnAge, Build (?P<build>[^,]+), entry (?P<key>[^ ]+) \((?P<name>[^)]*)\): (?P<body>.*)\.\Z', re.S)


def readings(path=READINGS):
    with open(path, encoding='utf-8') as f:
        return {p['pattern']: p for p in json.load(f)['patterns']}


def words_sha256(pattern):
    """The SHA-256 of a pattern's words as the rule has them today."""
    return hashlib.sha256(anage_rule.PATTERNS[pattern].encode('utf-8')).hexdigest()


def read_true(pattern, read):
    """Whether a pattern counts as read: its verdict is “true”, and the verdict was given on the words the pattern has
    today. A verdict on other words is no verdict."""
    r = read.get(pattern, {})
    return r.get('verdict') == 'true' and pattern in anage_rule.PATTERNS and r.get('read_sha256') == words_sha256(pattern)


def read_words(pattern, read):
    return READ_TRUE % (pattern, read[pattern].get('round', '')) if read_true(pattern, read) else NOT_READ % pattern


def cells_words(cells):
    return '; '.join('%s: %s' % (c, v if v != '' else EMPTY) for c, v in cells)


def rows_of(made, row, pin, page='', read=None):
    """The lines of the record for one line that the rule made (anage_rule.write) of one row of the table."""
    read = readings() if read is None else read
    build, key, name = pin['release']['build'], row[pin['table']['key']], anage.name_of(row)
    archive = pin['file']['url'].rsplit('/', 1)[1]
    out = []
    for n, (column, cell) in enumerate(made['cells'], 1):
        r = dict.fromkeys(COLUMNS, '')
        r.update(bird=name, page=page, section=made['section'], fact='%s-%s' % (DATASET, made['fact']), kind=KIND, shown=made['line'],
                 passage_no='%d of %d' % (n, len(made['cells'])), entry=ENTRY % (DATASET, build, key, column),
                 passage=PASSAGE % (build, key, name, cells_words([(column, cell)] + list(made['qualifying']))),
                 book=BOOK % (build, key), text_layer_file='%s %s' % (archive, pin['table']['member']),
                 text_layer_sha256='%s %s' % (pin['file']['sha256'], pin['members'][pin['table']['member']]['sha256']),
                 scan=pin['file']['url'], proved=PROVED % pin['file']['requested'], note=NOTE % made['pattern'], part=made['part'],
                 source_kind=SOURCE_KIND, source_revision=build, licence=pin['licence']['name'],
                 second_reader=read_words(made['pattern'], read))
        out.append(r)
    return out


def record_of(table, pin, names=None, page_of=None, read=None):
    """The record of every line the rule writes for the birds named (every bird of the table when none is named), each
    found by its name as a card is: [the lines of the record], in the order of the names and of the rule's facts."""
    read = readings() if read is None else read
    out = []
    for name in (sorted(table.by_name) if names is None else names):
        row, _ = anage.row_for(table, name)
        if row is None:
            continue
        for _, made in anage_rule.lines(row):
            if made['line'] is not None:
                out += rows_of(made, row, pin, (page_of or {}).get(name, ''), read)
    return out


def place_of(entry):
    """(data set, build, key, column) of an entry, or None when it is not of the form."""
    parts = entry.split(':', 4)
    return tuple(parts[1:]) if len(parts) == 5 and parts[0] == 'ds' and all(parts) else None


def cells_of(passage, column):
    """What a passage records: {'build', 'key', 'name', 'cells': {column: cell}}, or None when it is not of the form."""
    m = PASSAGE_RX.match(passage)
    if not m:
        return None
    body, cells = m.group('body'), {}
    names = [column] + list(QUALIFYING)
    for i, name in enumerate(names):
        lead = '%s: ' % name
        if not body.startswith(lead):
            return None
        body = body[len(lead):]
        if i + 1 < len(names):
            cut = body.find('; %s: ' % names[i + 1])
            if cut < 0:
                return None
            cells[name], body = body[:cut], body[cut + 2:]
        else:
            cells[name] = body
    return {'build': m.group('build'), 'key': m.group('key'), 'name': m.group('name'),
            'cells': {c: ('' if v == EMPTY else v) for c, v in cells.items()}}


def pattern_rx(text):
    """A pattern as a regular expression: its fixed words letter for letter, a figure and a counted thing in its gaps."""
    out = ''
    for piece in re.split(r'(\{figure2?\}|\{unit2?\}|\{also2?\})', text):
        if piece in ('{figure}', '{figure2}'):
            out += '(?P<%s>%s)' % (piece[1:-1], A_FIGURE)
        elif piece in ('{unit}', '{unit2}'):
            out += '(?P<%s>[a-z]+)' % piece[1:-1]
        elif piece in ('{also}', '{also2}'):                  # nothing, or a space and what stands in brackets
            out += r'(?: \((?P<%s>[^()]*)\))?' % piece[1:-1]
        else:
            out += re.escape(piece)
    return re.compile(out + r'\Z')


def fits(line, fid):
    """(the pattern's name, what stands in its gaps) for the first pattern of the fact that the line fits; else (None, {}).
    The gaps: {'figures': [...], 'units': [...], 'also': [...]}, one of each for every figure of the line; a counted
    thing or a second unit that the line does not have is ''."""
    short = fid[len(DATASET) + 1:]
    for name, text in anage_rule.PATTERNS.items():
        if name == short or name.startswith(short + '-'):
            m = pattern_rx(text).match(line)
            if m:
                got = m.groupdict()
                ends = [e for e in ('', '2') if 'figure' + e in got]
                return name, {'figures': [got['figure' + e] for e in ends], 'units': [got['unit' + e] for e in ends if 'unit' + e in got],
                              'also': [got.get('also' + e) or '' for e in ends]}
    return None, {}


def second_of(fid, cell):
    """What the check itself makes of a cell as a second unit: the words that stand in the brackets, or '' where
    neither sum gives any."""
    if SECOND.get(fid) == 'years' and re.fullmatch(r'[1-9][0-9]*', cell) and int(cell) % 365 == 0:
        years = int(cell) // 365
        return '%s %s' % (group(str(years)), 'year' if years == 1 else 'years')
    if SECOND.get(fid) == 'kg' and fractions.Fraction(cell) >= 1000:
        kg = fractions.Fraction(cell) / 1000
        place = len(str(int(kg))) - 1                          # the place of the first digit: 0 for 1 to 9 kg, 1 for 10 to 99 kg
        step = fractions.Fraction(10) ** (place - 2)           # the worth of the third digit that counts
        steps = int(kg / step + fractions.Fraction(1, 2))      # the digit after it rounds, a five upwards
        if step >= 1:
            text = str(steps * int(step))
        else:
            digits = '%0*d' % (3 - place, steps)
            text = (digits[:place - 2] + '.' + digits[place - 2:]).rstrip('0').rstrip('.')
        return 'about %s kg' % group(text)
    return ''


def one_fault(lines, table, pin, read):
    """The first fault of one fact's lines of the record, as (word, sentence); None when they hold."""
    first = lines[0]
    fid, shown, bird = first['fact'], first['shown'], first['bird']
    build = pin['release']['build']
    # form
    for r in lines:
        if r['kind'] != KIND or r['source_kind'] != SOURCE_KIND or r['licence'] != pin['licence']['name'] or r['scan'] != pin['file']['url']:
            return 'form', 'not a line of this kind (kind, source_kind, licence or address)'
        if r['shown'] != shown or r['bird'] != bird:
            return 'form', 'the lines of one fact do not say the same thing of the same bird'
        if place_of(r['entry']) is None or place_of(r['entry'])[0] != DATASET:
            return 'form', 'the entry “%s” is no place of this data set' % r['entry']
        if cells_of(r['passage'], place_of(r['entry'])[3]) is None:
            return 'form', 'the passage is not of the form “column: cell; …”'
        if r['text_layer_sha256'] != '%s %s' % (pin['file']['sha256'], pin['members'][pin['table']['member']]['sha256']):
            return 'form', 'the line does not name the pinned file by its SHA-256'
    if [r['passage_no'] for r in lines] != ['%d of %d' % (n, len(lines)) for n in range(1, len(lines) + 1)]:
        return 'form', 'the lines of the fact are not numbered one after the other'
    # release
    for r in lines:
        place, said = place_of(r['entry']), cells_of(r['passage'], place_of(r['entry'])[3])
        if place[1] != build or said['build'] != build or r['source_revision'] != build or r['book'] != BOOK % (build, place[2]):
            return 'release', 'the line names build %s, the pin build %s: a new build shuffles the keys, and no line is carried over' % (place[1], build)
    # row
    for r in lines:
        place, said = place_of(r['entry']), cells_of(r['passage'], place_of(r['entry'])[3])
        row = table.row(place[2])
        if row is None or row not in table.birds:
            return 'row', 'the file has no bird’s row with the key %s' % place[2]
        if anage.name_of(row) != bird or said['name'] != bird or said['key'] != place[2]:
            return 'row', 'the row %s is the row of %s, the line is said of %s' % (place[2], anage.name_of(row), bird)
    row = table.row(place_of(first['entry'])[2])
    # column
    if fid not in NAMED:
        return 'column', '“%s” is none of the six facts' % fid
    columns = [place_of(r['entry'])[3] for r in lines]
    if any(c not in NAMED[fid][0] for c in columns) or len(set(columns)) != len(columns):
        return 'column', 'the fact %s rests on %s, and its rule names %s' % (fid, ', '.join(columns), ', '.join(NAMED[fid][0]))
    # part
    if any(r['part'] != NAMED[fid][1] for r in lines):
        return 'part', 'the fact %s stands in the part “%s”, its rule says “%s”' % (fid, first['part'], NAMED[fid][1])
    # cell
    for r in lines:
        column = place_of(r['entry'])[3]
        said = cells_of(r['passage'], column)['cells']
        for c in [column] + list(QUALIFYING):
            if c == 'Source' and A_PERSON.search(row[c]):
                if said[c] != SAYS_PERSONAL:
                    return 'person', 'the cell “Source” of the row %s names a person, and the record does not say “%s” in the name’s place' % (
                        place_of(r['entry'])[2], SAYS_PERSONAL)
                continue
            if said[c] != row[c]:
                return 'cell', 'the record has “%s” for %s of the row %s, the file has “%s”' % (said[c], c, place_of(r['entry'])[2], row[c])
    if columns != [c for c in NAMED[fid][0] if row[c] != '']:
        return 'cell', 'the fact rests on %s, and the row has a figure in %s' % (', '.join(columns), ', '.join(c for c in NAMED[fid][0] if row[c] != '') or 'none of its columns')
    # quality
    if row['Data quality'] not in MAY_STAND:
        return 'quality', 'the row %s is rated “%s”: it gives no line' % (place_of(first['entry'])[2], row['Data quality'])
    cells = [row[c] for c in columns]
    # count
    if fid in COUNTED and any(not re.fullmatch(r'[0-9]+', cell) for cell in cells):
        return 'count', 'a number of %s with a fraction, or no number, stands as a count (%s)' % (COUNTED[fid][1], ', '.join(cells))
    # origin
    wild, captive = SAYS_WILD in shown, SAYS_CAPTIVITY in shown
    is_life = fid == 'anage-life'
    if wild != (is_life and row['Specimen origin'] == 'wild') or captive != (is_life and row['Specimen origin'] == 'captivity'):
        return 'origin', 'the line says %s, and “Specimen origin” of the row is “%s”' % (
            '“in the wild”' if wild else '“in captivity”' if captive else 'neither “in the wild” nor “in captivity”', row['Specimen origin'])
    # hedge
    if (SAYS_AT_LEAST in shown) != (is_life and row['Sample size'] in SMALL):
        return 'hedge', 'the line %s “at least”, and “Sample size” of the row is “%s”' % ('says' if SAYS_AT_LEAST in shown else 'does not say', row['Sample size'])
    # line: the pattern's words, the figures, the counted things, the reading
    name, gaps = fits(shown, fid)
    if name is None:
        return 'line', 'the line has not the words of a pattern of its fact'
    if is_life and (row['Specimen origin'] not in ('wild', 'captivity', 'unknown') or row['Sample size'] not in SMALL + ('medium', 'large', 'huge')):
        return 'line', 'the row has a word for its origin or its sample that no pattern is for'
    figures, things = gaps['figures'], gaps['units']
    if any(not re.fullmatch(r'(?:0|[1-9][0-9]*)(?:\.[0-9]+)?', cell) or float(cell) <= 0 for cell in cells):
        return 'line', 'a cell (%s) is no plain number above nought' % ', '.join(cells)
    if name == 'maturity-same':
        if len(cells) != 2 or cells[0] != cells[1]:
            return 'line', 'the line gives one figure for both sexes, the row has %s' % ' and '.join(cells)
        cells = cells[:1]
    elif name == 'maturity-both' and (len(cells) != 2 or cells[0] == cells[1]):
        return 'line', 'the line gives two figures, the row has %s' % ' and '.join(cells)
    elif name in ('maturity-female', 'maturity-male') and columns != [NAMED[fid][0][0 if name == 'maturity-female' else 1]]:
        return 'line', 'the line names one sex, and the row’s figure is in %s' % ', '.join(columns)
    if [f.replace(',', '') for f in figures] != cells or any(f != group(c) for f, c in zip(figures, cells)):
        return 'line', 'the line’s figure is %s, the cell’s %s: a figure is the cell’s own number' % (' and '.join(figures), ' and '.join(cells))
    words = COUNTED.get(fid) or MEASURED[fid]
    if words and things != [words[0] if cell == '1' else words[1] for cell in cells]:
        return 'line', 'the line counts in “%s”, and its figure is %s' % (' and '.join(things), ' and '.join(cells))
    for r in lines:
        if r['note'] != NOTE % name or r['second_reader'] != read_words(name, read) or r['proved'] != PROVED % pin['file']['requested']:
            return 'form', 'the line does not say by which pattern it is made, or whether that pattern was read'
    # second: what stands in brackets after a figure is the check's own sum of that figure's cell, or nothing
    for cell, has in zip(cells, gaps['also']):
        if has != second_of(fid, cell):
            return 'second', 'after the figure of the cell %s the line has %s in brackets, and the fixed sum gives %s' % (
                cell, '“%s”' % has if has else 'nothing', '“%s”' % second_of(fid, cell) if second_of(fid, cell) else 'nothing')
    return None


def group(cell):
    whole, dot, rest = cell.partition('.')
    return '{:,}'.format(int(whole)) + dot + rest if whole.isdigit() else cell


def problems(record, table, pin, read=None):
    """[{'bird', 'fact', 'word', 'says'}]: every fact of the record that does not hold, with the one word of its fault."""
    read = readings() if read is None else read
    facts, order = {}, []
    for r in record:
        key = (r.get('bird'), r.get('fact'))
        if key not in facts:
            order.append(key)
        facts.setdefault(key, []).append(r)
    out = []
    for key in order:
        try:
            found = one_fault(facts[key], table, pin, read)
        except (KeyError, IndexError, TypeError, ValueError) as e:
            found = ('form', 'the line cannot be read (%s: %s)' % (type(e).__name__, e))
        if found:
            out.append({'bird': key[0], 'fact': key[1], 'word': found[0], 'says': found[1]})
    return out


def write_tsv(path, rows, columns=COLUMNS):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write('\t'.join(columns) + '\n')
        for r in rows:
            f.write('\t'.join(str(r[c]) for c in columns) + '\n')


def read_tsv(path):
    with open(path, encoding='utf-8', newline='') as f:
        lines = f.read().split('\n')
    head = lines[0].split('\t')
    return head, [dict(zip(head, l.split('\t'))) for l in lines[1:] if l]
