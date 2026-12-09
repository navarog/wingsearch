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

Read tolerantly: the columns by their names in any case and any order, with a header or without one (then in
the order above), with more columns than these (they are named in the report and not read), fields in double
quotes (in a table divided by commas a quoted field may hold a comma), a byte order mark, either kind of line
end, and whole numbers written as 12, 12.0 or 1.2E1. A record that lies on an edge of the world exactly (a
pole, the meridian of 180 degrees) is counted with the square inside that edge, in either form.

Read strictly: a line with too few columns, a number that is not whole, a count under one or greater than any
count can be, more years than records, a square outside the world, a square given twice for one key, a table
with no line, and a table that is not written in UTF-8 each stop the reading with a plain sentence (and the
line's number where there is one). Nothing is guessed.

The file is read line by line and never held whole: three million lines take about a minute.

The join. A line belongs to the card whose key (the table of keys, column `gbif_taxon_id_on_wikidata`; two keys
are divided by "|") is the line's specieskey. A line with another key, or none, belongs to a card without a key
when its `species` is that card's scientific name (or one of the spellings of NAMES_OF_CARDS_WITHOUT_A_KEY).
Every other line is counted under "keys of the file that belong to no card".

Standard library only. No request. Nothing is written.
"""
import csv
import hashlib
import io
import os
import re
import zipfile
import zlib
from array import array

from sightings_grid import LAT_CELLS, LON_CELLS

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
}
ORDER = {7: ('key', 'species', 'lat_cell', 'lon_cell', 'records', 'years', 'datasets'),
         6: ('key', 'species', 'cell', 'records', 'years', 'datasets')}
# The three cards the table of keys has no key for are asked by name, in these spellings (the request's own).
NAMES_OF_CARDS_WITHOUT_A_KEY = {
    178: ('Accipiter gentilis', 'Astur gentilis'),
    399: ('Phasianus versicolor',),
    653: ('Nannopterum brasilianum', 'Nannopterum brasilianus', 'Phalacrocorax brasilianus'),
}
# No square holds so many records: all of GBIF holds a few thousand million.
RECORDS_MOST = 10 ** 12
MADE_UP = re.compile(r'made[-_ ]?up', re.I)
_WHOLE = re.compile(rb'^\s*"?\s*(-?\d+)(?:\.0*)?\s*"?\s*$')
_CELL = re.compile(r'^(?:([EW])(\d{1,3})([NS])(\d{1,2})|([NS])(\d{1,2})([EW])(\d{1,3}))([A-D]*)$')
SQUARES_PER_KEY = (LAT_CELLS[1] - LAT_CELLS[0] + 1) * (LON_CELLS[1] - LON_CELLS[0] + 1)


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
    """The cards: [{'card', 'name', 'scientific', 'keys': [..]}], and the two ways from a line to a card."""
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
    cards, by_key, by_name = [], {}, {}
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
        if not keys:
            for name in (entry['scientific'],) + NAMES_OF_CARDS_WITHOUT_A_KEY.get(card, ()):
                by_name[name.strip().lower()] = card
    return cards, by_key, by_name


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


def read(path, keys_path, letters='from-origin', degrees='nearest-corner'):
    """Reads the file. Gives a dict:

    'sha256', 'bytes', 'file'           of the file as it was given
    'table', 'also_in_the_zip'          the table's name, and what else a zip held
    'lines', 'header', 'form', 'columns', 'not_read'
    'has_years', 'has_datasets'
    'made_up'                           the file's name or a zip's comment says "made-up"
    'cards'                             the table of keys, in its order
    'rows'                              {card: Rows} for every card with lines
    'joined_by_name'                    {card: lines} for the cards that were found by their name
    'merged'                            {card: squares that two keys of the card both gave, now one}
    'folded'                            lines on an edge of the world (a pole, 180 degrees), counted with the square inside it
    'no_card'                           {key or None: [species, lines, records]} of the lines that belong to no card
    'cell'                              for the second form: what was assumed, and what the file shows of it
    """
    cards, by_key, by_name = read_keys(keys_path)
    stream, table, others, made_up, close = _open(path)
    try:
        first = stream.readline()
        if first.startswith(b'\xef\xbb\xbf'):
            first = first[3:]
        if first[:2] in (b'\xff\xfe', b'\xfe\xff') or b'\x00' in first:
            raise Broken('the table %s is not written in UTF-8 (it looks like UTF-16): save it as UTF-8 and give it again' % table)
        if not first.strip():
            raise Broken('the table %s is empty' % table)
        sep = b'\t' if b'\t' in first else b','
        at, header, extra = _columns(first, sep)
        if 'key' not in at and 'species' not in at:
            raise Broken('the table has neither the column specieskey nor the column species: no line can be joined to a card')
        second_form = 'cell' in at
        if not second_form and not ('lat_cell' in at and 'lon_cell' in at):
            raise Broken('the table has neither lat_cell and lon_cell nor cell (its columns: %s)'
                         % ', '.join(sorted(at) + extra))
        if 'records' not in at:
            raise Broken('the table has no column records')
        i_key, i_species = at.get('key'), at.get('species')
        i_lat, i_lon, i_cell = at.get('lat_cell'), at.get('lon_cell'), at.get('cell')
        i_records, i_years, i_datasets = at['records'], at.get('years'), at.get('datasets')
        need = max(at.values()) + 1
        lat_lo, lat_hi = LAT_CELLS
        lon_lo, lon_hi = LON_CELLS
        n_lon = lon_hi - lon_lo + 1

        rows, seen = {}, {}
        no_card, joined_by_name, key_of_card, on_the_edge_of, edge_seen = {}, {}, {}, set(), set()
        folded = lines = 0
        cell = {'letters': letters, 'degrees': degrees, 'zero_south_or_west': 0, 'zero_north_or_east': 0} if second_form else None
        line_no = 0

        def take(line):
            nonlocal folded, lines
            f = _split(line, sep)
            if len(f) < need:
                if not line.strip():
                    return
                raise Broken('line %d has %d columns; %d are needed' % (line_no, len(f), need))
            lines += 1
            # the key, and the card
            key = None
            if i_key is not None and f[i_key].strip() not in (b'', b'\\N', b'""', b'NULL', b'null'):
                key = whole(f[i_key], 'specieskey', line_no)
            card = by_key.get(key)
            if card is None and i_species is not None:
                card = by_name.get(f[i_species].decode('utf-8', 'replace').strip().strip('"').lower())
                if card is not None:
                    joined_by_name[card] = joined_by_name.get(card, 0) + 1
            # the square
            if second_form:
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
            on_the_edge, as_written = False, (lat, lon)
            if lat == lat_hi + 1:                        # a record at 90 degrees north exactly: the last square
                lat, on_the_edge = lat_hi, True
            if lon == lon_hi + 1:                        # a record at 180 degrees east exactly: the same meridian as 180 west
                lon, on_the_edge = lon_lo, True
            if second_form and degrees == 'nearest-corner':   # the two other edges: the first form's arithmetic gives them the
                if lat == lat_lo - 1:                    # square inside the world (-180, -360); a code names the square
                    lat, on_the_edge = lat_lo, True      # beyond it (S90, W180), nearest the pole and the meridian
                if lon == lon_lo - 1:
                    lon, on_the_edge = lon_lo, True
            if on_the_edge:
                folded += 1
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
            # no square twice for a key
            ident = key if key is not None else ('name', f[i_species].strip().lower() if i_species is not None else b'')
            bits = seen.get(ident)
            if bits is None:
                bits = seen[ident] = bytearray(SQUARES_PER_KEY // 8 + 1)
            n = (lat - lat_lo) * n_lon + (lon - lon_lo)
            if on_the_edge:                              # its square may have a line of its own: the two are added up below
                twice = (ident, as_written) in edge_seen
                edge_seen.add((ident, as_written))
                on_the_edge_of.add(card)
                lat_said, lon_said = as_written
            else:
                twice = bits[n >> 3] & (1 << (n & 7))
                bits[n >> 3] |= 1 << (n & 7)
                lat_said, lon_said = lat, lon
            if twice:
                raise Broken('line %d: the square lat_cell %d, lon_cell %d stands twice for %s'
                             % (line_no, lat_said, lon_said, 'the key %d' % key if key is not None else 'the species %s' % _show(ident[1])))
            if card is None:
                got = no_card.get(key)
                if got is None:
                    got = no_card[key] = [f[i_species].decode('utf-8', 'replace').strip().strip('"') if i_species is not None else '', 0, 0]
                got[1] += 1
                got[2] += records
                return
            r = rows.get(card)
            if r is None:
                r = rows[card] = Rows()
            r.lat.append(lat)
            r.lon.append(lon)
            r.records.append(records)
            r.years.append(years)
            r.datasets.append(datasets)
            key_of_card.setdefault(card, set()).add(ident)

        if not header:
            line_no = 1
            take(first)
        else:
            line_no = 1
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

    # a card that two keys (or a key and a name) brought lines for, or a line on the world's last edge: a square
    # that is given twice in that way becomes one line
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

    return {
        'file': os.path.basename(path), 'bytes': os.path.getsize(path), 'sha256': sha256_of(path),
        'table': table, 'also_in_the_zip': others, 'lines': lines, 'header': header,
        'form': 'cell' if second_form else 'squares', 'columns': sorted(at, key=lambda k: at[k]), 'not_read': extra,
        'has_years': i_years is not None, 'has_datasets': i_datasets is not None, 'made_up': made_up,
        'cards': cards, 'rows': rows, 'joined_by_name': joined_by_name, 'merged': merged, 'folded': folded,
        'no_card': no_card, 'cell': cell,
    }
