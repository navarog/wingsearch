#!/usr/bin/env python3
"""sightings_read.py: reads the file of counts by square, checks it, and joins every line to a card.

    from sightings_read import read, Broken

    got = read(path, keys_path)        path: the zip as it was downloaded, or the table inside it

The file. One tab-separated table, a line for each bird and each half-degree square with records:

    specieskey  species  lat_cell  lon_cell  records  years  datasets          (the first form)
    specieskey  species  cell                records  years  datasets          (the second form)

lat_cell and lon_cell are whole numbers: the square's south-west corner is lat_cell / 2, lon_cell / 2 degrees.
`cell` is a code of the quarter-degree grid at its half-degree level (see cell_square below for how it is read,
and for what of that reading is an assumption).

`specieskey` is read as text and never as a number. In a download it is a code of capital letters and figures;
the made-up files of the tool's first days wrote the numbers of the table of keys there. Whatever stands in
the column, its form never stops the reading.

A table without squares (no lat_cell and lon_cell, no cell) is read as well, for what it says of names: a
small download that counts a few birds by other columns. Its lines are joined and counted, and nothing can be
planned or drawn from it. Where a table has the columns `license`, `basisofrecord`, `occurrencestatus`,
`hascoordinate` or `hasgeospatialissues`, its records are counted by what stands in each.

Read tolerantly: the columns by their names in any case and any order, with a header or without one (then in
the order above), with more columns than these (they are named in the report and not read), fields in double
quotes (in a table divided by commas a quoted field may hold a comma), a byte order mark, either kind of line
end, and whole numbers written as 12, 12.0 or 1.2E1. A record that lies on an edge of the world exactly (a
pole, the meridian of 180 degrees) is counted with the square inside that edge, in either form.

Read strictly: a line with too few columns, a count that is not a whole number, a count under one or greater
than any count can be, more years than records, a square outside the world, a square given twice for one key
and name, a table with no line, and a table that is not written in UTF-8 each stop the reading with a plain
sentence (and the line's number where there is one). Nothing is guessed.

The file is read line by line and never held whole: three million lines take about a minute.

The join. A line belongs to the card that the table of names (names.tsv, beside the table of keys) gives the
line's `species`: a name belongs to one card there. A line whose name is no card's, and every line of a table
without the column `species`, belongs to the card whose number in the table of keys (keys.tsv, column
`gbif_taxon_id_on_wikidata`; two numbers are divided by "|") is the line's specieskey, as every line did
before the table of names; how many lines were joined that way is counted. Every other line is counted under
"lines that belong to no card", by its key and its name.

A name can come under two keys, and a card's lines under two names: a square that stands twice for a card in
that way becomes one line, its records added up. Both are counted for the report.

Some lines under a name of a card's are not the card's, and are counted apart: they give the card no square
and no map. The species of a card that is one race of it (the kind `species-of-race`): a line of the whole
species is not a line of the race. A name that waits for a person's yes (`to be confirmed` in the table): a
name that one list alone ties to a card, a name of an old book that Wikispecies alone ties to the card's bird,
and a card's own name where the repository's review of the species says that the name is another bird's today,
or names a part of the card's bird alone. And a square outside the
region a name is joined for: a name that GBIF files more birds under than the card's is the card's inside one
region alone (sightings_region.py). A card's own name can be such a name, and its row then says why.

Several files of one request's shape are read as one: the full request's file and the file of a request that
follows it with further names. A name's lines lie in one file; a name with lines in two stops the reading, so
that a square's records of one name are never counted twice. So does a key whose lines carry no name and lie in
two files.

Standard library only. No request. Nothing is written.
"""
import csv
import datetime
import hashlib
import io
import os
import re
import zipfile
import zlib
from array import array

from sightings_grid import LAT_CELLS, LON_CELLS
from sightings_region import REGIONS, inside

# The names a column may have, spelled without case, spaces and underscores.
COLUMNS = {
    'key': ('specieskey', 'taxonkey'),
    'species': ('species', 'scientificname'),
    'lat_cell': ('latcell',),
    'lon_cell': ('loncell', 'lngcell'),
    'cell': ('cell', 'eqdgccode', 'eqdgc', 'qdgc', 'qdgccode', 'gridcell'),
    'records': ('records', 'occurrences', 'count'),
    'years': ('years',),
    'datasets': ('datasets',),
    # columns a small download can have beside these: the records are counted by what stands in each
    'license': ('license',),
    'basisofrecord': ('basisofrecord',),
    'occurrencestatus': ('occurrencestatus',),
    'hascoordinate': ('hascoordinate',),
    'hasgeospatialissues': ('hasgeospatialissues',),
}
ORDER = {7: ('key', 'species', 'lat_cell', 'lon_cell', 'records', 'years', 'datasets'),
         6: ('key', 'species', 'cell', 'records', 'years', 'datasets')}
# The columns whose values the records are counted by, in the report's order.
TALLIED = ('license', 'basisofrecord', 'occurrencestatus', 'hascoordinate', 'hasgeospatialissues')
# A column with more different values than this is no column of a few words: it is not counted further.
TALLY_MOST = 60
# The kinds of name in the table of names, each with what it is.
KINDS = {
    'card': 'the card\'s own scientific name',
    'earlier-request': 'a name the tool\'s first request asked the card by, beside its own',
    'species-of-race': 'the species of a card that is one race of it: the first two words of the card\'s name',
    'wikidata-taxon-name': 'the taxon name of the card\'s item at Wikidata, where it is not the card\'s name',
    'wikidata-synonym': 'the taxon name of an item that the card\'s item names as a taxon synonym',
    'wikidata-alias': 'an English alias of the card\'s item at Wikidata that is shaped like a scientific name',
    'gbif-list': 'the name GBIF\'s own list of names files the bird under, tied to the card by that list alone',
    'ebird': 'the name that eBird\'s taxonomy has for the species the card was matched to',
    'old-book': 'the name an old book prints for the bird, tied to the card\'s bird',
}
# What the cell `asked` of the table of names says: the full request asks for the name, a request that follows
# it does, or none does.
ASKED = ('yes', 'follow-up', 'no')
# A name of this kind is not the card's bird but the whole species the card's race belongs to: it is never joined.
NEVER = ('species-of-race',)
# A name of these kinds is tied to its card by one list's word alone: it is joined by a person's yes and no
# other way.
BY_A_YES = ('gbif-list', 'ebird')
TO_BE_CONFIRMED = 'to be confirmed'
_CONFIRMED = re.compile(r'^confirmed on (\d{4})-(\d{2})-(\d{2})$')
# A ground of a row's source that rests on an old book: where the name is printed, by the Internet Archive's
# item, the number of the leaf and the words that were read there, and after that what ties the printed name
# to the card's bird.
OLD_BOOK = 'printed for the bird in '
_PRINTED = re.compile(r'^printed for the bird in [^|]+? \(Internet Archive, [A-Za-z0-9_.-]+, leaf \d+: "[^"]+"(?: and (?:leaf \d+: )?"[^"]+")*\); \S')
# A step of such a tie that no printed page gives: Wikispecies' page alone says that the one name is the other.
WIKISPECIES_ALONE = 'by Wikispecies alone'
# Why a line under a name of a card's is counted apart, and gives the card no square: the name is the whole
# species of the card's race; it waits for a person's yes; the square lies outside the region the name is joined
# for; or the table has no squares, so that it cannot be said whether the line lies in that region.
OUTSIDE, NO_SQUARE = 'outside the card\'s region', 'no square to say whether it lies in the card\'s region'
APART_WHY = ('species', TO_BE_CONFIRMED, OUTSIDE, NO_SQUARE)
# A name is two or three words of plain letters and hyphens, the first with a capital: so it can stand in a
# request between two quotation marks as it is.
_NAME = re.compile(r'^[A-Z][a-z]+(?: [a-z]+(?:-[a-z]+)*){1,2}$')
_NO_KEY = ('', '\\N', 'NULL', 'null')
_NUMBER = re.compile(r'^(\d+)(?:\.0*)?$')
# No square holds so many records: all of GBIF holds a few thousand million.
RECORDS_MOST = 10 ** 12
MADE_UP = re.compile(r'made[-_ ]?up', re.I)
_WHOLE = re.compile(rb'^\s*"?\s*(-?\d+)(?:\.0*)?\s*"?\s*$')
_CELL = re.compile(r'^(?:([EW])(\d{1,3})([NS])(\d{1,2})|([NS])(\d{1,2})([EW])(\d{1,3}))([A-D]*)$')
SQUARES_PER_KEY = (LAT_CELLS[1] - LAT_CELLS[0] + 1) * (LON_CELLS[1] - LON_CELLS[0] + 1)
NAMES_TABLE = 'names.tsv'


class Broken(Exception):
    """The file is not what the request asks for. The message says where and what, in a plain sentence."""


def whole(field, what, line_no):
    """A whole number as the file may write it: 12, -3, 12.0, 1.2E1."""
    try:
        return int(field)
    except ValueError:
        pass
    m = _WHOLE.match(field)
    if m:
        return int(m.group(1))
    try:
        v = float(field.strip().strip(b'"'))
    except ValueError:
        v = None
    if v is None or v != v or v in (float('inf'), float('-inf')) or v != int(v):
        raise Broken('line %d: %s is %r, which is not a whole number' % (line_no, what, _show(field)))
    return int(v)


def _show(field):
    return field.decode('utf-8', 'replace')[:40]


def _text(field):
    """A field as text: without the spaces and the double quotes round it, and with one space between its words."""
    return ' '.join(field.decode('utf-8', 'replace').strip().strip('"').split())


def key_text(field):
    """A line's specieskey as text, or None where the line has none. A key is a code or a number, and is kept
    as it stands; a number written with a point (12.0) is the number (12), so that it is one key however a
    table writes it."""
    key = _text(field)
    if key in _NO_KEY:
        return None
    m = _NUMBER.match(key)
    return str(int(m.group(1))) if m else key


# ---------------------------------------------------------------- the second form's code

def cell_square(code, letters='from-origin', degrees='nearest-corner'):
    """(lat_cell, lon_cell) of a code of the quarter-degree grid at its half-degree level, such as E010N52A.

    What the code is read as:

    - Two parts name a one-degree square: E or W with the degrees of longitude, N or S with the degrees of
      latitude, in either order (the letters say which is which).
    - One letter, A to D, names a quarter of that square: a half-degree square.

    What of this is an assumption (nobody could read the grid's documentation when this was written):

    - `degrees`. 'nearest-corner': the degrees are counted from the equator and from Greenwich, so the square
      named is the one that begins at that corner and lies away from them: S01 is 1 to 2 degrees south, S00 is
      0 to 1 degree south. 'lower-edge': the number is the square's lesser edge without its sign, so S01 is
      0 to 1 degree south and there is no S00.
    - `letters`. 'from-origin': A is the quarter nearest the equator and Greenwich, B the one beside it at the
      same latitude, C the one beside A at the same longitude, D the furthest. In Africa south of the equator
      that is the old layout of the quarter-degree squares there (A north-west, B north-east, C south-west,
      D south-east). 'as-read': that old layout everywhere.

    A wrong assumption moves a square by half a degree inside its own one-degree square, never further."""
    m = _CELL.match(code.strip().strip('"').upper())
    if not m:
        raise ValueError('is not a code of the grid (such as E010N52A)')
    if m.group(1):
        ew, lon_deg, ns, lat_deg, quarter = m.group(1), int(m.group(2)), m.group(3), int(m.group(4)), m.group(9)
    else:
        ns, lat_deg, ew, lon_deg, quarter = m.group(5), int(m.group(6)), m.group(7), int(m.group(8)), m.group(9)
    if len(quarter) != 1:
        raise ValueError('names %s, not a half-degree square (one letter after the degrees)'
                         % ('a whole degree square' if not quarter else 'a square finer than half a degree'))
    north, east = ns == 'N', ew == 'E'
    if degrees == 'nearest-corner':
        lat0 = lat_deg if north else -lat_deg - 1
        lon0 = lon_deg if east else -lon_deg - 1
    elif degrees == 'lower-edge':
        if (not north and lat_deg == 0) or (not east and lon_deg == 0):
            raise ValueError('has zero degrees south or west, which the reading "lower-edge" does not know')
        lat0 = lat_deg if north else -lat_deg
        lon0 = lon_deg if east else -lon_deg
    else:
        raise ValueError('degrees must be nearest-corner or lower-edge')
    q = 'ABCD'.index(quarter)
    if letters == 'from-origin':
        far_lat, far_lon = q >= 2, q % 2 == 1
        upper = far_lat if north else not far_lat          # the northern half of the degree square
        right = far_lon if east else not far_lon           # its eastern half
    elif letters == 'as-read':
        upper, right = q < 2, q % 2 == 1
    else:
        raise ValueError('letters must be from-origin or as-read')
    return 2 * lat0 + (1 if upper else 0), 2 * lon0 + (1 if right else 0)


def square_cell(lat_cell, lon_cell, letters='from-origin', degrees='nearest-corner'):
    """The code of a square, as cell_square reads it: longitude first."""
    lat0, upper = lat_cell // 2, lat_cell % 2 == 1
    lon0, right = lon_cell // 2, lon_cell % 2 == 1
    north, east = lat0 >= 0, lon0 >= 0
    if degrees == 'nearest-corner':
        lat_deg, lon_deg = (lat0 if north else -lat0 - 1), (lon0 if east else -lon0 - 1)
    else:
        lat_deg, lon_deg = abs(lat0), abs(lon0)
    if letters == 'from-origin':
        far_lat = upper if north else not upper
        far_lon = right if east else not right
        q = (2 if far_lat else 0) + (1 if far_lon else 0)
    else:
        q = (0 if upper else 2) + (1 if right else 0)
    return '%s%03d%s%02d%s' % ('E' if east else 'W', lon_deg, 'N' if north else 'S', lat_deg, 'ABCD'[q])


# ---------------------------------------------------------------- the table of keys

def read_keys(path):
    """The cards: [{'card', 'name', 'scientific', 'keys': [..]}], and {a number of the table: its card}.

    The numbers are Wikidata's statements of a "GBIF taxon ID" for the card's item. They are not the keys of
    a download, which are codes: a line is joined by one of them only where its name is no card's."""
    if not os.path.isfile(path):
        raise Broken('there is no table of keys %s' % os.path.basename(path))
    with open(path, encoding='utf-8', newline='') as f:
        rows = list(csv.reader(f, delimiter='\t'))
    if not rows:
        raise Broken('the table of keys is empty')
    head = [h.strip() for h in rows[0]]
    need = ('card_id', 'name', 'scientific_name', 'gbif_taxon_id_on_wikidata')
    if any(n not in head for n in need):
        raise Broken('the table of keys does not have the columns %s' % ', '.join(need))
    at = {n: head.index(n) for n in need}
    cards, by_key = [], {}
    for row in rows[1:]:
        if not row or not ''.join(row).strip():
            continue
        card = int(row[at['card_id']])
        keys = [int(k) for k in row[at['gbif_taxon_id_on_wikidata']].split('|') if k.strip()]
        entry = {'card': card, 'name': row[at['name']], 'scientific': row[at['scientific_name']], 'keys': keys}
        cards.append(entry)
        for k in keys:
            if k in by_key:
                raise Broken('the table of keys gives the key %d to two cards (%d and %d)' % (k, by_key[k], card))
            by_key[k] = card
    return cards, by_key


# ---------------------------------------------------------------- the table of names

def names_beside(keys_path):
    """Where the table of names lies when the command is not told: beside the table of keys."""
    return os.path.join(os.path.dirname(os.path.abspath(keys_path)), NAMES_TABLE)


def joined_of(kind, cell):
    """(whether a line under the name is the card's, why it is counted apart where it is not), from the kind and
    the cell `joined` of a row of the table of names. Raises ValueError with what the cell may say."""
    confirmed = _CONFIRMED.match(cell)
    if confirmed:
        try:
            datetime.date(int(confirmed.group(1)), int(confirmed.group(2)), int(confirmed.group(3)))
        except ValueError:
            confirmed = None
    if kind in NEVER:
        if cell != 'no':
            raise ValueError('a name of the kind %s is the whole species of a race and is never joined: the cell says "no"' % kind)
        return False, 'species'
    if cell == TO_BE_CONFIRMED:
        return False, TO_BE_CONFIRMED
    if confirmed:
        return True, None
    if kind in BY_A_YES:
        raise ValueError('a name of the kind %s is joined by a person\'s yes alone: the cell says "%s", or "confirmed on" and the day '
                         'of the yes (confirmed on 2026-12-09)' % (kind, TO_BE_CONFIRMED))
    if cell != 'yes':
        raise ValueError('the cell says "yes", "%s", or "confirmed on" and a day' % TO_BE_CONFIRMED)
    return True, None


def read_names(path, cards):
    """{a name in small letters: its row}, from the table of names; and every card of `cards` gets its 'names',
    the card's rows in the table's order. A row: {'card', 'name', 'kind', 'request' (the cell `asked`), 'asked'
    (whether a request asks for the name), 'joined', 'apart' (why its lines are counted apart, or None),
    'region' (the region it is joined for, or None)}.

    The table: a row for a card and a name a line may carry for it (card_id, scientific_name, name, kind,
    asked, joined, region, source). It is held to what the join rests on, and one plain sentence stops the
    reading:

    - a name belongs to one card, and stands once;
    - every row has a kind this tool knows (KINDS) and says where the name comes from (source);
    - `asked` is yes (the full request asks for the name), follow-up (a request that follows it does) or no;
    - `joined` says whether a line under the name is the card's (joined_of): yes; no for the species of a
      race; "to be confirmed" for a name whose lines are counted apart until a person has said yes; and
      "confirmed on" with the day of that yes, or with the day a card's own name that waited was settled
      by the card's printed name against the checklist (its source then says how, and who chose). A name
      tied by GBIF's list or by eBird's taxonomy alone (BY_A_YES) is joined in no other way: one changed
      cell turns such a row into a joined one;
    - `region` is empty, or a region of sightings_region.py that a joined name is joined for alone;
    - every card has one row of the kind `card`: its scientific name, asked by the full request. It is joined;
      or it waits for a person's yes, and then its source says why after the table of keys (the repository's
      review of the species says the name is another bird's today, or a part of the card's bird). It can be
      joined for one region alone, as any name can, and then too its source says why, in a second ground: a
      card's own name is the card's bird everywhere unless something that was read says otherwise;
    - a name of the kind `species-of-race` is the first two words of a card's name of three;
    - a ground of a source that rests on an old book (the grounds are parted by " | ") says where the name is
      printed: the Internet Archive's item, the leaf's number and the words that were read there, and then what
      ties the name to the card's bird. A name of the kind `old-book` has such a ground, and where every ground
      of its source has a step that Wikispecies alone gives, it waits for a person's yes like a name of BY_A_YES;
    - a name is two or three words of plain letters and hyphens."""
    if not os.path.isfile(path):
        raise Broken('there is no table of names %s' % os.path.basename(path))
    with open(path, encoding='utf-8', newline='') as f:
        rows = list(csv.reader(f, delimiter='\t', quoting=csv.QUOTE_NONE))
    need = ('card_id', 'scientific_name', 'name', 'kind', 'asked', 'joined', 'region', 'source')
    head = [h.strip() for h in rows[0]] if rows else []
    if any(n not in head for n in need):
        raise Broken('the table of names does not have the columns %s' % ', '.join(need))
    at = {n: head.index(n) for n in need}
    by_card = {c['card']: c for c in cards}
    for c in cards:
        c['names'] = []
    by_name, own = {}, {}
    for n, row in enumerate(rows[1:], 2):
        if not row or not ''.join(row).strip():
            continue
        if len(row) < len(head):
            raise Broken('the table of names: line %d has %d columns; %d are needed' % (n, len(row), len(head)))
        number, scientific, name, kind, asked, joined, region, source = (row[at[k]].strip() for k in need)
        if not number.isdigit() or int(number) not in by_card:
            raise Broken('the table of names: line %d names the card %s, which is no card of the table of keys' % (n, number or '(none)'))
        card = int(number)
        if scientific != by_card[card]['scientific']:
            raise Broken('the table of names: line %d calls card %d %s, and the table of keys calls it %s'
                         % (n, card, scientific or '(nothing)', by_card[card]['scientific']))
        if not _NAME.match(name):
            raise Broken('the table of names: line %d has the name "%s" (card %d), which is not two or three words of plain letters'
                         % (n, name[:60], card))
        if kind not in KINDS:
            raise Broken('the table of names gives the name %s (card %d) %s; the kinds are %s'
                         % (name, card, 'the kind "%s"' % kind[:40] if kind else 'no kind', ', '.join(KINDS)))
        if not source:
            raise Broken('the table of names does not say where the name %s (card %d) comes from (`source`)' % (name, card))
        if asked not in ASKED:
            raise Broken('the table of names: line %d says "%s" of whether the name %s is asked; it is %s' % (n, asked[:20], name, ', '.join(ASKED)))
        try:
            is_joined, apart = joined_of(kind, joined)
        except ValueError as e:
            raise Broken('the table of names: line %d says "%s" of whether the name %s (card %d) is joined; %s' % (n, joined[:40], name, card, e))
        if region and region not in REGIONS:
            raise Broken('the table of names: line %d joins the name %s for the region "%s", which is none this tool knows (%s)'
                         % (n, name, region[:60], ', '.join(sorted(REGIONS))))
        if region and not is_joined:
            raise Broken('the table of names: line %d names a region for the name %s, which is not joined: a region is where a joined name is the card\'s'
                         % (n, name))
        low = name.lower()
        if low in by_name:
            other = by_name[low]['card']
            raise Broken('the table of names gives the name %s to two cards (%d and %d): a name belongs to one card' % (name, other, card)
                         if other != card else 'the table of names has the name %s twice for card %d' % (name, card))
        if kind == 'card':
            if name != scientific:
                raise Broken('the table of names: line %d says %s is the own name of card %d, whose name is %s' % (n, name, card, scientific))
            if asked != 'yes':
                raise Broken('the table of names: line %d: the own name of card %d is asked by the full request, and its cell `asked` says "%s"'
                             % (n, card, asked))
            if region and ' | ' not in source:
                raise Broken('the table of names: line %d: the own name of card %d is joined for one region alone, and its source does not say why '
                             '(a second ground, after " | ")' % (n, card))
            if joined != 'yes' and ' | ' not in source:
                raise Broken('the table of names: line %d: the own name of card %d waits for a person\'s yes, and its source does not say why '
                             '(a second ground, after " | ")' % (n, card))
            own[card] = name
        grounds = source.split(' | ')
        printed = [g for g in grounds if g.startswith(OLD_BOOK)]
        if any(not _PRINTED.match(g) for g in printed):
            raise Broken('the table of names: line %d: the source of the name %s (card %d) names an old book and not the leaf and the words that '
                         'were read there. It is written: %s<the book> (Internet Archive, <the item>, leaf <its number>: "<the words>"); '
                         '<what ties the name to the card\'s bird>' % (n, name, card, OLD_BOOK))
        if kind == 'old-book':
            if not printed:
                raise Broken('the table of names: line %d: the name %s (card %d) is of the kind old-book, and its source names no book '
                             '("%s...")' % (n, name, card, OLD_BOOK))
            if joined == 'yes' and len(printed) == len(grounds) and all(WIKISPECIES_ALONE in g for g in printed):
                raise Broken('the table of names: line %d: the name %s (card %d) is tied to the card\'s bird by Wikispecies alone, in every ground '
                             'of its source: it is joined by a person\'s yes ("%s", and then "confirmed on" and the day) and in no other way'
                             % (n, name, card, TO_BE_CONFIRMED))
        if kind in NEVER and (len(scientific.split()) != 3 or scientific.split()[:2] != name.split()):
            raise Broken('the table of names: line %d says %s is the species of card %d, whose name %s is not a race of it'
                         % (n, name, card, scientific))
        entry = {'card': card, 'name': name, 'kind': kind, 'request': asked, 'asked': asked != 'no', 'joined': is_joined,
                 'apart': apart, 'region': region or None}
        by_name[low] = entry
        by_card[card]['names'].append(entry)
    lacking = [c['card'] for c in cards if c['card'] not in own]
    if lacking:
        raise Broken('the table of names has no row of the kind card for card %d%s'
                     % (lacking[0], ' and %d more' % (len(lacking) - 1) if len(lacking) > 1 else ''))
    return by_name


# ---------------------------------------------------------------- the file

def _open(path):
    """(lines as bytes, the table's name, the other files of a zip, whether the file says it is made up, close)."""
    name = os.path.basename(path)
    if not os.path.isfile(path):
        raise Broken('there is no file %s' % name)
    made_up = bool(MADE_UP.search(name))
    with open(path, 'rb') as f:
        begins = f.read(4)
    if begins[:2] == b'PK' and not zipfile.is_zipfile(path):
        raise Broken('%s begins as a zip and cannot be opened as one: it may not have come whole' % name)
    if begins[:2] == b'\x1f\x8b':
        raise Broken('%s is packed with gzip; unpack it first, or give the zip as it was downloaded' % name)
    if zipfile.is_zipfile(path):
        z = zipfile.ZipFile(path)
        made_up = made_up or bool(MADE_UP.search(z.comment.decode('utf-8', 'replace')))
        members = [i for i in z.infolist() if not i.is_dir()]
        tables = [i for i in members if not re.search(r'\.(xml|json|html?|pdf|md)$|(^|/)(citations?|rights|readme|metadata)[^/]*$', i.filename, re.I)]
        if not tables:
            raise Broken('the zip holds no table (it holds: %s)' % (', '.join(i.filename for i in members) or 'nothing'))
        table = max(tables, key=lambda i: i.file_size)
        made_up = made_up or bool(MADE_UP.search(table.filename))
        return z.open(table), table.filename, [i.filename for i in members if i is not table], made_up, z.close
    f = open(path, 'rb')
    return f, os.path.basename(path), [], made_up, f.close


def _damaged(path):
    """Whether a zip does not hold what its own check sums state."""
    if not zipfile.is_zipfile(path):
        return False
    try:
        with zipfile.ZipFile(path) as z:
            return z.testzip() is not None
    except (zipfile.BadZipFile, zlib.error, EOFError):
        return True


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def _norm(name):
    return re.sub(r'[\s_"]+', '', name.decode('utf-8', 'replace') if isinstance(name, bytes) else name).lower()


def _split(line, sep):
    """The fields of a line. In a table divided by commas a field in double quotes may hold a comma."""
    if sep == b',' and b'"' in line:
        return [x.encode('utf-8') for x in next(csv.reader([line.decode('utf-8', 'replace').rstrip('\r\n')]), [])]
    return line.rstrip(b'\r\n').split(sep)


def _columns(first, sep):
    """(where each column stands, whether the first line is a header, the names of columns that are not read)."""
    fields = _split(first, sep)
    names = [_norm(f) for f in fields]
    known = {n: what for what, spellings in COLUMNS.items() for n in spellings}
    if any(n in known for n in names):
        at, extra = {}, []
        for i, n in enumerate(names):
            what = known.get(n)
            if what is None:
                extra.append(fields[i].decode('utf-8', 'replace').strip().strip('"'))
            elif what in at:
                raise Broken('the header names the column %s twice' % what)
            else:
                at[what] = i
        return at, True, extra
    order = ORDER.get(len(fields))
    if order is None:
        raise Broken('the first line is no header and has %d columns; without a header the file must have the request\'s '
                     'seven (specieskey, species, lat_cell, lon_cell, records, years, datasets) or six (with cell in place '
                     'of the two numbers)' % len(fields))
    return {what: i for i, what in enumerate(order)}, False, []


def _first_line(stream, table):
    first = stream.readline()
    if first.startswith(b'\xef\xbb\xbf'):
        first = first[3:]
    if first[:2] in (b'\xff\xfe', b'\xfe\xff') or b'\x00' in first:
        raise Broken('the table %s is not written in UTF-8 (it looks like UTF-16): save it as UTF-8 and give it again' % table)
    if not first.strip():
        raise Broken('the table %s is empty' % table)
    return first


def _form(at):
    """'cell', 'squares' or 'none' (a table without squares, which has a column the records are counted by)."""
    if 'cell' in at:
        return 'cell'
    if 'lat_cell' in at and 'lon_cell' in at:
        return 'squares'
    if 'lat_cell' in at or 'lon_cell' in at or not any(c in at for c in TALLIED):
        return None
    return 'none'


def form_of(path):
    """The form of a file's table by its first line alone, before the file is read: 'squares', 'cell', 'none',
    or None where the reading will say what the table lacks."""
    stream, table, _, _, close = _open(path)
    try:
        first = _first_line(stream, table)
        at, _, _ = _columns(first, b'\t' if b'\t' in first else b',')
    except (zipfile.BadZipFile, zlib.error, EOFError):
        return None
    finally:
        close()
    return _form(at)


class Rows:
    """A bird's squares, in five rows of numbers."""

    def __init__(self):
        self.lat, self.lon = array('h'), array('h')
        self.records, self.years, self.datasets = array('q'), array('i'), array('i')

    def __len__(self):
        return len(self.lat)

    def squares(self, has_years=True):
        """[(lat_cell, lon_cell, records, years or None)]"""
        if has_years:
            return list(zip(self.lat, self.lon, self.records, self.years))
        return [(a, b, c, None) for a, b, c in zip(self.lat, self.lon, self.records)]

    def total(self):
        return sum(self.records)


def read(path, keys_path, letters='from-origin', degrees='nearest-corner', names_path=None):
    """Reads the file, or several files of one shape as one (path: a path, or a list of paths). Gives a dict:

    'sha256', 'bytes', 'file'           of the file as it was given (of the first, where there are several)
    'table', 'also_in_the_zip'          the table's name, and what else a zip held (of the first)
    'files'                             a dict of these six and 'lines', 'header', 'columns', 'not_read' for every file
    'lines', 'header', 'form', 'columns', 'not_read'
                                        'form': 'squares', 'cell', or 'none' for a table without squares; 'lines' of all files
    'has_years', 'has_datasets', 'has_key', 'has_species'
    'made_up'                           the file's name or a zip's comment says "made-up"
    'cards'                             the table of keys, in its order; each card with its 'names' of the table of names
    'rows'                              {card: Rows} for every card with lines (none for a table without squares)
    'joined'                            {card: {(name, key): [lines, records, 'name' or 'key']}}: the names and the keys a
                                        card's lines came under, and whether the name or the key alone found the card.
                                        The name is the table's own where the table has it, else as the file wrote it
    'from_files'                        {card: [which of the files gave lines of the card, counted from 0]}
    'apart'                             {card: {(name, key): [lines, records, why]}}: the lines under a name of the card's
                                        that are not the card's, with why (APART_WHY). They are in no card's rows
    'key_of_another'                    {(name, key): lines}: lines whose name is one card's and whose key is a number that
                                        the table of keys gives another card. The name decided
    'merged'                            {card: squares that two keys or two names of the card both gave, now one}
    'folded'                            lines on an edge of the world (a pole, 180 degrees), counted with the square inside it
    'no_card'                           {(key or None, name): [lines, records]} of the lines that belong to no card
    'key_forms'                         {'code', 'number', 'none': lines} by what stands in the column specieskey
    'names', 'without_name'             how many different names the lines carry, and how many lines carry none
    'tallies'                           {column: {value: [lines, records]}} for the columns of TALLIED that the table has;
                                        None for a column with more values than TALLY_MOST
    'cell'                              for the second form: what was assumed, and what the file shows of it
    """
    paths = [path] if isinstance(path, str) else list(path)
    if not paths:
        raise Broken('no file of counts was given')
    cards, by_number = read_keys(keys_path)
    by_number = {str(k): card for k, card in by_number.items()}
    by_name = read_names(names_path or names_beside(keys_path), cards)
    lat_lo, lat_hi = LAT_CELLS
    lon_lo, lon_hi = LON_CELLS
    n_lon = lon_hi - lon_lo + 1

    rows, known = {}, {}
    no_card, joined, apart, key_of_another, from_files = {}, {}, {}, {}, {}
    key_of_card, on_the_edge_of = {}, set()
    key_forms = {'code': 0, 'number': 0, 'none': 0}
    shared = {'folded': 0, 'lines': 0, 'without_name': 0, 'tallies': None, 'cell': None}

    def whose(raw_key, raw_name):
        """What a line's key and name, as the file wrote them, say of the line: (the key as text, the name, the card,
        how it was found, why it is counted apart or None, the region the name is joined for or None, what the pair
        is by, what it is called in a sentence, the form of the key)."""
        key = key_text(raw_key)
        said = _text(raw_name)
        entry = by_name.get(said.lower()) if said else None
        if entry is not None:
            card, name, how, aside, region = entry['card'], entry['name'], 'name', entry['apart'], entry['region']
            other = by_number.get(key) if key is not None else None
            if other is not None and other != card:
                key_of_another[(name, key)] = 0
        else:
            card, name, how, aside, region = (by_number.get(key) if key is not None else None), said, 'key', None, None
        if key is not None and said:
            called = 'the key %s under the name %s' % (key, said[:60])
        else:
            called = 'the key %s' % key if key is not None else 'the species %s' % said[:60]
        form = 'none' if key is None else 'number' if key.isdigit() else 'code'
        return key, name, card, how, aside, region, (key, said.lower()), called, form

    def one(path, file_no):
        """Reads one file into what all the files share; gives what is the file's own."""
        stream, table, others, made_up, close = _open(path)
        lines = line_no = 0
        try:
            first = _first_line(stream, table)
            sep = b'\t' if b'\t' in first else b','
            at, header, extra = _columns(first, sep)
            if 'key' not in at and 'species' not in at:
                raise Broken('the table has neither the column specieskey nor the column species: no line can be joined to a card')
            form = _form(at)
            if form is None:
                raise Broken('the table has neither lat_cell and lon_cell nor cell (its columns: %s)'
                             % ', '.join(sorted(at) + extra))
            second_form, no_squares = form == 'cell', form == 'none'
            if 'records' not in at:
                raise Broken('the table has no column records')
            i_key, i_species = at.get('key'), at.get('species')
            i_lat, i_lon, i_cell = at.get('lat_cell'), at.get('lon_cell'), at.get('cell')
            i_records, i_years, i_datasets = at['records'], at.get('years'), at.get('datasets')
            tallied = [(c, at[c]) for c in TALLIED if c in at]
            need = max(at.values()) + 1
            seen, edge_seen, names_here, nameless_here = {}, set(), {}, set()
            if shared['tallies'] is None:
                shared['tallies'] = {c: {} for c, _ in tallied}
            tallies = shared['tallies']
            if second_form and shared['cell'] is None:
                shared['cell'] = {'letters': letters, 'degrees': degrees, 'zero_south_or_west': 0, 'zero_north_or_east': 0}
            cell = shared['cell']

            def take(line):
                nonlocal lines
                f = _split(line, sep)
                if len(f) < need:
                    if not line.strip():
                        return
                    raise Broken('line %d has %d columns; %d are needed' % (line_no, len(f), need))
                lines += 1
                # the key and the name, and the card
                raw = (f[i_key] if i_key is not None else b'', f[i_species] if i_species is not None else b'')
                who = known.get(raw)
                if who is None:
                    who = known[raw] = whose(*raw)
                key, name, card, how, aside, region, ident, called, key_form = who
                key_forms[key_form] += 1
                # the square
                on_the_edge = False
                if no_squares:
                    pass
                elif second_form:
                    code = f[i_cell].decode('utf-8', 'replace')
                    try:
                        lat, lon = cell_square(code, letters, degrees)
                    except ValueError as e:
                        raise Broken('line %d: the cell %r %s' % (line_no, code.strip()[:40], e))
                    zero = re.search(r'[SW]0+(?![0-9])', code.upper())
                    if zero:
                        cell['zero_south_or_west'] += 1
                    elif re.search(r'[NE]0+(?![0-9])', code.upper()):
                        cell['zero_north_or_east'] += 1
                else:
                    lat = whole(f[i_lat], 'lat_cell', line_no)
                    lon = whole(f[i_lon], 'lon_cell', line_no)
                if not no_squares:
                    as_written = (lat, lon)
                    if lat == lat_hi + 1:                    # a record at 90 degrees north exactly: the last square
                        lat, on_the_edge = lat_hi, True
                    if lon == lon_hi + 1:                    # a record at 180 degrees east exactly: the same meridian as 180 west
                        lon, on_the_edge = lon_lo, True
                    if second_form and degrees == 'nearest-corner':   # the two other edges: the first form's arithmetic gives them
                        if lat == lat_lo - 1:                # the square inside the world (-180, -360); a code names the square
                            lat, on_the_edge = lat_lo, True  # beyond it (S90, W180), nearest the pole and the meridian
                        if lon == lon_lo - 1:
                            lon, on_the_edge = lon_lo, True
                    if on_the_edge:
                        shared['folded'] += 1
                    if not (lat_lo <= lat <= lat_hi and lon_lo <= lon <= lon_hi):
                        raise Broken('line %d: the square lat_cell %d, lon_cell %d lies outside the world (lat_cell runs from %d to %d, '
                                     'lon_cell from %d to %d)' % (line_no, lat, lon, lat_lo, lat_hi, lon_lo, lon_hi))
                # the counts
                records = whole(f[i_records], 'records', line_no)
                if records < 1:
                    raise Broken('line %d: records is %d; a line stands for at least one record' % (line_no, records))
                if records > RECORDS_MOST:
                    raise Broken('line %d: records is %d; no square holds so many' % (line_no, records))
                years = datasets = 0
                if i_years is not None:
                    years = whole(f[i_years], 'years', line_no)
                    if years < 1 or years > records:
                        raise Broken('line %d: years is %d with %d records; it must be from 1 to the number of records'
                                     % (line_no, years, records))
                if i_datasets is not None:
                    datasets = whole(f[i_datasets], 'datasets', line_no)
                    if datasets < 1 or datasets > records:
                        raise Broken('line %d: datasets is %d with %d records; it must be from 1 to the number of records'
                                     % (line_no, datasets, records))
                for column, i in tallied:                    # the records by what stands in a column of few words
                    tally = tallies.get(column)
                    if tally is not None:
                        value = _text(f[i])
                        got = tally.get(value)
                        if got is None:
                            if len(tally) >= TALLY_MOST:
                                tallies[column] = None
                                continue
                            got = tally[value] = [0, 0]
                        got[0] += 1
                        got[1] += records
                if (name, key) in key_of_another:
                    key_of_another[(name, key)] += 1
                if ident[1]:
                    names_here[ident[1]] = name
                else:
                    shared['without_name'] += 1
                    if key is not None:
                        nameless_here.add(key)
                if not no_squares:
                    # no square twice for a key and a name
                    bits = seen.get(ident)
                    if bits is None:
                        bits = seen[ident] = bytearray(SQUARES_PER_KEY // 8 + 1)
                    n = (lat - lat_lo) * n_lon + (lon - lon_lo)
                    if on_the_edge:                          # its square may have a line of its own: the two are added up below
                        twice = (ident, as_written) in edge_seen
                        edge_seen.add((ident, as_written))
                        lat_said, lon_said = as_written
                    else:
                        twice = bits[n >> 3] & (1 << (n & 7))
                        bits[n >> 3] |= 1 << (n & 7)
                        lat_said, lon_said = lat, lon
                    if twice:
                        raise Broken('line %d: the square lat_cell %d, lon_cell %d stands twice for %s' % (line_no, lat_said, lon_said, called))
                if card is None:
                    got = no_card.setdefault((key, name), [0, 0])
                    got[0] += 1
                    got[1] += records
                    return
                why = aside
                if why is None and region is not None:       # a name that is the card's inside one region alone
                    if no_squares:
                        why = NO_SQUARE
                    elif not inside(region, lat, lon):
                        why = OUTSIDE
                if why is not None:                          # counted under the card, and no square of the card's
                    got = apart.setdefault(card, {}).setdefault((name, key), [0, 0, why])
                    if got[2] != why:                        # a name's lines are apart for one reason in a run; the region's stands
                        got[2] = OUTSIDE
                    got[0] += 1
                    got[1] += records
                    return
                got = joined.setdefault(card, {}).setdefault((name, key), [0, 0, how])
                got[0] += 1
                got[1] += records
                from_files.setdefault(card, set()).add(file_no)
                if no_squares:                               # a table without squares: the line is joined and counted
                    return
                if on_the_edge:
                    on_the_edge_of.add(card)
                r = rows.get(card)
                if r is None:
                    r = rows[card] = Rows()
                r.lat.append(lat)
                r.lon.append(lon)
                r.records.append(records)
                r.years.append(years)
                r.datasets.append(datasets)
                key_of_card.setdefault(card, set()).add((file_no,) + ident)

            line_no = 1
            if not header:
                take(first)
            for line in stream:
                line_no += 1
                take(line)
            if not lines:
                raise Broken('the table %s holds no line of counts%s' % (table, ' after its header' if header else ''))
        except (zipfile.BadZipFile, zlib.error, EOFError) as e:
            raise Broken('the zip cannot be read to its end (it stops near line %d: %s): it may not have come whole' % (line_no, e))
        except Broken as e:
            if _damaged(path):
                raise Broken('the zip is damaged (the check sum of what it holds is not the one it states): it may not have come whole. '
                             'What was read of it: %s' % e)
            raise
        finally:
            close()
        shared['lines'] += lines
        return {'file': os.path.basename(path), 'bytes': os.path.getsize(path), 'sha256': sha256_of(path),
                'table': table, 'also_in_the_zip': others, 'lines': lines, 'header': header, 'form': form,
                'columns': sorted(at, key=lambda k: at[k]), 'not_read': extra, 'made_up': made_up,
                'has_years': i_years is not None, 'has_datasets': i_datasets is not None,
                'has_key': i_key is not None, 'has_species': i_species is not None, 'names_here': names_here,
                'nameless_here': nameless_here}

    files = []
    for file_no, each in enumerate(paths):
        try:
            got = one(each, file_no)
        except Broken as e:
            raise Broken('%s: %s' % (os.path.basename(each), e)) if len(paths) > 1 else e
        first = files[0] if files else got
        # several files are one request's shape, read as one
        for what, said in (('form', 'the same columns for the square'), ('has_years', 'the column years in both or in neither'),
                           ('has_datasets', 'the column datasets in both or in neither'),
                           ('made_up', 'counts of a download in both, or made-up counts in both')):
            if got[what] != first[what]:
                raise Broken('the files %s and %s are not of one shape (%s): they cannot be read as one' % (first['file'], got['file'], said))
        # a name's lines lie in one file: a square's records of one name are never counted twice
        for earlier in files:
            both = sorted(set(got['names_here']) & set(earlier['names_here']))
            if both:
                raise Broken('the name %s has lines in two files (%s and %s)%s: a square\'s records of one name would be counted twice. '
                             'A name\'s lines are read from one file' % (got['names_here'][both[0]], earlier['file'], got['file'],
                                                                         ', and so have %d more names' % (len(both) - 1) if len(both) > 1 else ''))
        if got['sha256'] in [f['sha256'] for f in files]:
            raise Broken('the file %s was given twice' % got['file'])
        # and so do the lines of a key that carry no name
        for earlier in files:
            nameless = sorted(got['nameless_here'] & earlier['nameless_here'], key=keys_first)
            if nameless:
                raise Broken('the key %s has lines without a name in two files (%s and %s)%s: a square\'s records of one key would be counted '
                             'twice. A key\'s lines are read from one file' % (nameless[0], earlier['file'], got['file'],
                                                                              ', and so have %d more keys' % (len(nameless) - 1) if len(nameless) > 1 else ''))
        files.append(got)
    names = set()
    for f in files:
        names |= set(f.pop('names_here'))
        f.pop('nameless_here')

    # a card that two keys or two names brought lines for, or a line on the world's last edge: a square that is
    # given twice in that way becomes one line
    merged = {}
    for card, idents in key_of_card.items():
        if len(idents) < 2 and card not in on_the_edge_of:
            continue
        r, at_square, out, twice = rows[card], {}, Rows(), 0
        for i in range(len(r)):
            sq = (r.lat[i], r.lon[i])
            j = at_square.get(sq)
            if j is None:
                at_square[sq] = len(out)
                out.lat.append(sq[0])
                out.lon.append(sq[1])
                out.records.append(r.records[i])
                out.years.append(r.years[i])
                out.datasets.append(r.datasets[i])
            else:                                         # the records add up; of the years and the datasets the file
                twice += 1                                # says only how many each key had, so the greater stands
                out.records[j] += r.records[i]
                out.years[j] = max(out.years[j], r.years[i])
                out.datasets[j] = max(out.datasets[j], r.datasets[i])
        rows[card] = out
        if twice:
            merged[card] = twice

    first = files[0]
    return {
        'file': first['file'], 'bytes': first['bytes'], 'sha256': first['sha256'],
        'table': first['table'], 'also_in_the_zip': first['also_in_the_zip'], 'files': files,
        'lines': shared['lines'], 'header': first['header'], 'form': first['form'],
        'columns': first['columns'], 'not_read': first['not_read'],
        'has_years': first['has_years'], 'has_datasets': first['has_datasets'],
        'has_key': first['has_key'], 'has_species': first['has_species'], 'made_up': first['made_up'],
        'cards': cards, 'rows': rows, 'joined': joined, 'from_files': {card: sorted(nos) for card, nos in from_files.items()},
        'apart': apart, 'key_of_another': key_of_another,
        'merged': merged, 'folded': shared['folded'], 'no_card': no_card, 'key_forms': key_forms,
        'names': len(names), 'without_name': shared['without_name'],
        'tallies': shared['tallies'] or {}, 'cell': shared['cell'],
    }


def keys_first(key):
    """The order of keys in a table: the numbers by their size, then the codes by their letters, then no key."""
    return (2, 0, '') if key is None else (0, int(key), '') if key.isdigit() else (1, 0, key)
