#!/usr/bin/env python3
"""made_up.py: a file of MADE-UP counts in the shape of the download, to build and try the tool on.

    python3 -I made_up.py five <out.zip> --keys <table of keys> --map <folder> --lists <folder> [--form squares|cell]
    python3 -I made_up.py large <out.zip> --keys <table of keys> --map <folder> --lists <folder> [--lines 3000000]
    python3 -I made_up.py codes <out.zip> --keys <table of keys> --map <folder> --lists <folder>
    python3 -I made_up.py follow-up <out.zip> --keys <table of keys> [--clash]
    python3 -I made_up.py probe <out.zip> --keys <table of keys>
    python3 -I made_up.py names-list <out.zip> --keys <table of keys>

Nothing this program writes is data. No count stands where anybody saw a bird: a count stands where a seeded
run of numbers put it, inside the lands that the bird's existing map already fills (its list in --lists, the
record's `map/<scientific name>.json`). The file says so in its name, in the name of the table inside it and in
the zip's comment, and the tool marks every picture it draws from such a file "Made-up counts, not data".

`five` makes five birds, each a case the tool must handle:

    card   2  Acorn Woodpecker       a range of many lands in one part of the world
    card 194  Red Crossbill          whole continents: a bird of several continents
    card 435  Sri Lanka Frogmouth    one island
    card 232  Swainson's Hawk        two ranges far apart
    card 357  Wrybill                so few records that it gets no map

For each: counts that fall off from a few centres inside the filled lands, a thin scatter over the rest of
them, a few squares on the sea beside a coast, and a few single records far from all others (which the rule
leaves out). `large` makes lines for every key of the table, about --lines in all, to time the reading: the
birds that have a list in --lists get the counts `five` would give them, inside their filled lands; every other
bird gets a block of squares round a square of land that the seeded run picks, which says nothing of the bird
and is there to be read, not drawn.

`five` and `large` write the numbers of the table of keys into the column specieskey, as the tool's first
days took a download to do. A download writes codes of capital letters and figures there, and the tool finds
a line's card by its name. The three other files are in a download's own shapes, with made-up codes:

`codes` is the full request's shape (specieskey, species, lat_cell, lon_cell, records, years, datasets; a table
named .csv and divided by tabs, as a download's is). It holds the five birds of `five`, square for square, each
under its own name and a code, and beside them every case of the join by name (CASES below says what each is):
a name no card has, under two codes; a card under another name of the table of names; a name under two codes;
a card under two names in one square; the species of two cards that are one race of it; a card whose name of
three words is asked by two; a name in double quotes; a name that waits for a person's yes; and a name that is
joined for a region alone, with squares inside the region, on its edge and outside it.

`follow-up` is the shape of the file of a request that follows the full one with further names: a card whose
lines lie in it alone, a card that has lines in `codes` under its own name and here under another, and a name
of no card. The two files are read as one. With --clash it also holds a name that `codes` holds, which the
reading of the two refuses.

`probe` is the shape of a small download that counts a few birds by licence, kind of record and status and
has no squares. `names-list` is the shape of a list of GBIF's own names (specieskey, species, genus, family,
records): the names of a few genera, some of them names of the table of names and some names of no card.

The same seed gives the same file, byte for byte: every number comes from random.Random(seed).random() alone,
the lines are written in one order, and the zip carries one fixed date.

Standard library only. No request.
"""
import argparse
import io
import json
import math
import os
import random
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sightings_grid import LAT_CELLS, LON_CELLS  # noqa: E402
from sightings_land import Land  # noqa: E402
from sightings_read import read_keys, square_cell  # noqa: E402

SEED = 20261206
COMMENT = b'Made-up counts, not data. Written by made_up.py from a seeded run of numbers.'
TABLE = 'made-up-counts.tsv'
TABLE_AS_A_DOWNLOADS = 'made-up-counts.csv'      # a download names its table .csv and divides it by tabs
TABLE_OF_A_PROBE = 'made-up-probe.csv'
TABLE_OF_NAMES = 'made-up-names.csv'
FIVE = (2, 194, 435, 232, 357)
SPARSE = (357,)
YEARS_MOST = 27                                  # 2000 to 2026
# The three cards the table of keys has no number for, and the names `large` writes their lines under: names
# of the table of names for these cards, in the order the tool's first request asked them.
NAMES_OF_CARDS_WITHOUT_A_KEY = {
    178: ('Accipiter gentilis', 'Astur gentilis'),
    399: ('Phasianus versicolor',),
    653: ('Nannopterum brasilianum', 'Nannopterum brasilianus', 'Phalacrocorax brasilianus'),
}


def _pick(rng, items):
    return items[int(rng.random() * len(items))]


def _between(rng, lo, hi):
    return lo + rng.random() * (hi - lo)


def _distance(a, b):
    """Between two squares, in degrees, the shorter way round."""
    dlat = (a[0] - b[0]) / 2.0
    dlon = abs(a[1] - b[1]) / 2.0
    dlon = min(dlon, 360.0 - dlon) * math.cos(math.radians((a[0] + b[0]) / 4.0))
    return math.hypot(dlat, dlon)


def _years(rng, records):
    if records == 1:
        return 1
    most = min(records, YEARS_MOST)
    return max(1, min(most, int(1 + math.log(records, 2) * _between(rng, 0.6, 1.6))))


def _datasets(rng, records):
    return max(1, min(records, int(1 + math.log10(records) * _between(rng, 0.5, 2.5))))


def _neighbours(sq):
    lat, lon = sq
    for dlat in (-1, 0, 1):
        for dlon in (-1, 0, 1):
            if (dlat or dlon) and LAT_CELLS[0] <= lat + dlat <= LAT_CELLS[1]:
                yield lat + dlat, (lon + dlon - LON_CELLS[0]) % 720 + LON_CELLS[0]


def bird_squares(rng, land, filled, sparse=False):
    """{(lat_cell, lon_cell): (records, years, datasets)} for one bird, inside `filled` (a set of squares)."""
    inside = sorted(filled)
    out = {}
    if not inside:
        return out
    if sparse:
        for _ in range(3):                                 # a few records from two years in three squares: too few for a map
            records = 2 + int(rng.random() * 4)
            out[_pick(rng, inside)] = (records, 2, 1)
    else:
        widest = min(6.0, 1.2 + math.sqrt(len(inside)) / 25.0)
        centres = [(_pick(rng, inside), 10 ** _between(rng, 0.8, 3.2), _between(rng, 0.8, widest))
                   for _ in range(3 + int(rng.random() * 3))]
        for sq in inside:
            v = sum(peak * math.exp(-_distance(sq, c) / reach) for c, peak, reach in centres) * _between(rng, 0.4, 1.6)
            records = int(v)
            if records < 1 and rng.random() < 0.02:        # the thin scatter
                records = 1 + int(rng.random() * 2)
            if records >= 1:
                out[sq] = (records, _years(rng, records), _datasets(rng, records))
        # a few squares on the sea beside a coast: neighbours of a counted square that lie in no land
        dry = land.squares_of('world')
        coast = sorted({nb for sq in out for nb in _neighbours(sq) if nb not in out and nb not in dry})
        for _ in range(min(len(coast), 4 + int(rng.random() * 5))):
            sq = _pick(rng, coast)
            records = 2 + int(rng.random() * 30)
            out[sq] = (records, max(2, _years(rng, records)), _datasets(rng, records))
    # single records far from all others
    wanted, tries = 3 + int(rng.random() * 3), 0
    while wanted and tries < 400:
        tries += 1
        sq = (int(_between(rng, -110, 140)), int(_between(rng, LON_CELLS[0], LON_CELLS[1] + 1)))
        if all(_distance(sq, other) > 9.0 for other in out) and min(_distance(sq, i) for i in inside[::max(1, len(inside) // 400)]) < 60.0:
            out[sq] = (1, 1, 1)
            wanted -= 1
    return out


def filled_squares(land, bird_list):
    """The squares inside the lands a bird's existing map fills (its list's fills, without what is "not here")."""
    inside = set()
    for fill in bird_list['fills']:
        inside |= land.squares_of(fill['area'])
    for gone in bird_list.get('not_here', []):
        inside -= land.squares_of(gone['area'])
    return inside


def _write(path, lines, form, table=TABLE):
    head = ('specieskey', 'species', 'lat_cell', 'lon_cell', 'records', 'years', 'datasets') if form == 'squares' else \
           ('specieskey', 'species', 'cell', 'records', 'years', 'datasets')
    text = io.StringIO()
    text.write('\t'.join(head) + '\n')
    for key, species, lat, lon, records, years, datasets in lines:
        where = '%d\t%d' % (lat, lon) if form == 'squares' else square_cell(lat, lon)
        text.write('%s\t%s\t%s\t%d\t%d\t%d\n' % (key, species, where, records, years, datasets))
    _zip(path, table, text.getvalue())


def _zip(path, table, text):
    info = zipfile.ZipInfo(table, date_time=(2026, 12, 6, 0, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o644 << 16
    with zipfile.ZipFile(path, 'w') as z:
        z.comment = COMMENT
        z.writestr(info, text.encode('utf-8'), compresslevel=6)


def _shuffled(rng, lines):
    for i in range(len(lines) - 1, 0, -1):
        j = int(rng.random() * (i + 1))
        lines[i], lines[j] = lines[j], lines[i]
    return lines


def five(args):
    land = Land(args.map)
    cards, _ = read_keys(args.keys)
    by_card = {c['card']: c for c in cards}
    lines = []
    for card in FIVE:
        c = by_card[card]
        with open(os.path.join(args.lists, c['scientific'] + '.json'), encoding='utf-8') as f:
            bird_list = json.load(f)
        rng = random.Random(args.seed * 1000 + card)
        squares = bird_squares(rng, land, filled_squares(land, bird_list), sparse=card in SPARSE)
        for (lat, lon), (records, years, datasets) in sorted(squares.items()):
            lines.append((c['keys'][0], c['scientific'], lat, lon, records, years, datasets))
    _write(args.out, _shuffled(random.Random(args.seed), lines), args.form)
    print('made-up: %d lines for %d birds in %s' % (len(lines), len(FIVE), os.path.basename(args.out)))


def large(args):
    land = Land(args.map)
    cards, _ = read_keys(args.keys)
    rng = random.Random(args.seed)
    anywhere = sorted(land.squares_of('world'))
    per_bird = args.lines / float(len(cards))
    lines = []
    for c in cards:
        listed = os.path.join(args.lists, c['scientific'] + '.json') if args.lists else None
        if listed and os.path.exists(listed) and c['keys']:           # a bird with a map of today: counts inside its filled lands
            with open(listed, encoding='utf-8') as f:
                bird_list = json.load(f)
            squares = bird_squares(random.Random(args.seed * 1000 + c['card']), land, filled_squares(land, bird_list), sparse=c['card'] in SPARSE)
            for (lat, lon), (records, years, datasets) in sorted(squares.items()):
                lines.append((c['keys'][0], c['scientific'], lat, lon, records, years, datasets))
            continue
        want = int(per_bird * _between(rng, 0.25, 1.75))
        centre = _pick(rng, anywhere)
        peak, reach = 10 ** _between(rng, 1.5, 4.0), _between(rng, 2.0, 12.0)
        # the squares round the centre, ring by ring, until there are enough
        half = int(math.sqrt(want) / 2.0) + 1
        keys = c['keys'] or [None]
        names = NAMES_OF_CARDS_WITHOUT_A_KEY.get(c['card'], (c['scientific'],))
        n = 0
        for dlat in range(-half, half + 1):
            lat = centre[0] + dlat
            if not LAT_CELLS[0] <= lat <= LAT_CELLS[1]:
                continue
            for dlon in range(-half, half + 1):
                lon = (centre[1] + dlon - LON_CELLS[0]) % 720 + LON_CELLS[0]
                records = 1 + int(peak * math.exp(-math.hypot(dlat, dlon) / 2.0 / reach) * _between(rng, 0.3, 1.7))
                years, datasets = _years(rng, records), _datasets(rng, records)
                if c['keys']:
                    key = keys[n % len(keys)]            # a bird with two keys: its lines by turns under each
                    species = c['scientific']
                else:
                    key = 99000000 + c['card']           # a bird asked by name: a key the table does not have
                    species = names[n % len(names)]
                lines.append((key, species, lat, lon, records, years, datasets))
                n += 1
    # lines of keys that belong to no card
    for i in range(200):
        sq = _pick(rng, anywhere)
        lines.append((98000000 + i % 3, 'Avis ignota', sq[0], (sq[1] + i - LON_CELLS[0]) % 720 + LON_CELLS[0], 1 + i, 1, 1))
    seen, kept = set(), []
    for line in lines:                                    # no square twice for a key
        ident = (line[0], line[2], line[3])
        if ident not in seen:
            seen.add(ident)
            kept.append(line)
    _write(args.out, _shuffled(rng, kept), args.form)
    print('made-up: %d lines for %d cards in %s' % (len(kept), len(cards), os.path.basename(args.out)))


# ---------------------------------------------------------------- a download's own shapes: codes, and names

_CODE_SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

# The cases of `codes` beside the five birds: (what the case is, the card or None, the name as the file writes
# it, how many codes the name comes under, the squares of each code: (lat_cell, lon_cell, records, years)).
# The names are names of the table of names for the card; the test of the table holds each to its kind.
# A name that is joined for a region alone (card 272, within "mainland Australia and Tasmania"): a block of
# squares well inside the region; a square in the last row inside its north edge (11.0 south) and one in the last
# column inside its east edge (154.0 east); the squares just beyond those two edges; and squares far outside it
# (two on Timor, one in Puerto Rico, one in Portugal).
REGION_INSIDE = tuple((lat, lon, 5, 3) for lat in range(-60, -40) for lon in range(256, 276))
REGION_EDGE_IN = ((-23, 262, 7, 3), (-60, 307, 6, 2))
REGION_EDGE_OUT = ((-22, 262, 9, 3), (-60, 308, 8, 2))
REGION_OUT = ((-21, 247, 40, 6), (-18, 251, 12, 4), (36, -133, 25, 5), (77, -19, 30, 5))

CASES = (
    ('a name no card has, under two codes', None, 'Avis ignota', (((10, 10, 3, 1), (10, 11, 4, 1), (11, 10, 2, 1)), ((10, 10, 5, 2), (12, 10, 1, 1)))),
    ('a second name no card has', None, 'Avis incognita', (((-20, 40, 6, 2),),)),
    ('a card under another name of the table of names', 100, 'Dryobates pubescens', (((84, -180, 9, 3), (84, -179, 4, 2), (85, -180, 2, 1)),)),
    ('a name under two codes, one square under both', 227, 'Actitis macularius', (((80, -200, 5, 2), (81, -200, 2, 1)), ((80, -200, 7, 4), (82, -200, 1, 1)))),
    ('a card under two names in one square: its own name', 178, 'Accipiter gentilis', (((100, 20, 4, 2), (100, 21, 6, 3)),)),
    ('a card under two names in one square: its other name', 178, 'Astur gentilis', (((100, 20, 3, 1),),)),
    ('the species of a card that is one race of it', 481, 'Anser caerulescens', (((90, -150, 30, 5), (91, -150, 12, 4), (92, -150, 7, 2)),)),
    ('the species of a second card that is one race of it', 530, 'Sternula nereis', (((-72, 348, 8, 3), (-73, 348, 2, 1)),)),
    ('a card whose name of three words is asked by two', 399, 'Phasianus versicolor', (((70, 276, 11, 4), (71, 276, 5, 2)),)),
    ('the species that card is not asked by: another card\'s own name', 503, 'Phasianus colchicus', (((104, 2, 14, 5), (104, 3, 6, 2)),)),
    ('a name in double quotes', 91, '"Corvus corax"', (((120, 30, 16, 6), (121, 30, 3, 1)),)),
    ('a name that waits for a person\'s yes', 657, 'Oressochen jubatus', (((60, -200, 9, 3), (61, -200, 4, 2)),)),
    ('a name joined for a region alone: squares inside the region, on its edge and outside it', 272, 'Taeniopygia guttata',
     (REGION_INSIDE + REGION_EDGE_IN + REGION_EDGE_OUT + REGION_OUT,)),
    ('a card whose other name lies in a second file: its own name', 201, 'Picoides borealis',
     (tuple((lat, lon, 4, 3) for lat in range(60, 70) for lon in range(-180, -160)),)),
)

# The cases of `follow-up`, the file of a request that follows the full one: (what, the card or None, the name,
# the squares). Card 201's squares here share two rows of squares with its squares in `codes`.
FOLLOW_UP = (
    ('a card with lines in both files: its other name', 201, 'Leuconotopicus borealis',
     tuple((lat, lon, 3, 2) for lat in range(68, 78) for lon in range(-180, -160))),
    ('a card whose lines lie in the second file alone', 95, 'Astur cooperii',
     tuple((lat, lon, 6, 3) for lat in range(80, 90) for lon in range(-240, -220))),
    ('a name no card has', None, 'Avis secunda', ((0, 0, 2, 1),)),
)
# With --clash: a name that `codes` holds too.
CLASH = ('a name that the first file holds as well', 100, 'Dryobates pubescens', ((86, -180, 1, 1),))


def _codes(rng, count):
    """Made-up codes of four or five capital letters and figures, each with a letter in it, no two alike."""
    out = []
    while len(out) < count:
        code = ''.join(_pick(rng, _CODE_SIGNS) for _ in range(4 + int(rng.random() * 2)))
        if not code.isdigit() and code not in out:
            out.append(code)
    return out


def codes_lines(args):
    """([(code, name, lat_cell, lon_cell, records, years, datasets)], {(card or None, name without its quotes): [codes]}):
    the lines of `codes` before they are shuffled, and the codes each name came under."""
    land = Land(args.map)
    cards, _ = read_keys(args.keys)
    by_card = {c['card']: c for c in cards}
    codes = _codes(random.Random(args.seed * 7 + 1), len(FIVE) + sum(len(case[3]) for case in CASES))
    lines, under = [], {}
    for card in FIVE:
        c = by_card[card]
        with open(os.path.join(args.lists, c['scientific'] + '.json'), encoding='utf-8') as f:
            bird_list = json.load(f)
        rng = random.Random(args.seed * 1000 + card)
        squares = bird_squares(rng, land, filled_squares(land, bird_list), sparse=card in SPARSE)
        code = codes.pop(0)
        under[(card, c['scientific'])] = [code]
        for (lat, lon), (records, years, datasets) in sorted(squares.items()):
            lines.append((code, c['scientific'], lat, lon, records, years, datasets))
    for _, card, name, groups in CASES:
        for squares in groups:
            code = codes.pop(0)
            under.setdefault((card, name.strip('"')), []).append(code)
            lines += [(code, name, lat, lon, records, years, 1) for lat, lon, records, years in squares]
    return lines, under


def codes(args):
    lines, under = codes_lines(args)
    _write(args.out, _shuffled(random.Random(args.seed), lines), 'squares', TABLE_AS_A_DOWNLOADS)
    print('made-up: %d lines under %d names and %d codes in %s' % (len(lines), len(under), sum(len(v) for v in under.values()), os.path.basename(args.out)))


def follow_up_lines(args):
    """[(code, name, lat_cell, lon_cell, records, years, datasets)] of `follow-up`, before they are shuffled."""
    cases = FOLLOW_UP + ((CLASH,) if getattr(args, 'clash', False) else ())
    lines = []
    for code, (_, _, name, squares) in zip(_codes(random.Random(args.seed * 7 + 6), len(cases)), cases):
        lines += [(code, name, lat, lon, records, years, 1) for lat, lon, records, years in squares]
    return lines


def follow_up(args):
    lines = follow_up_lines(args)
    _write(args.out, _shuffled(random.Random(args.seed + 1), lines), 'squares', TABLE_AS_A_DOWNLOADS)
    print('made-up: %d lines under %d names in %s' % (len(lines), len({line[1] for line in lines}), os.path.basename(args.out)))


# What a small download counts its records by, as a download writes each.
PROBE_COLUMNS = ('specieskey', 'species', 'license', 'basisofrecord', 'occurrencestatus', 'hascoordinate', 'hasgeospatialissues', 'records')
PROBE_NAMES = ((2, 'Melanerpes formicivorus'), (178, 'Astur gentilis'), (None, 'Avis ignota'))
_PROBE_VALUES = (('CC0_1_0', 'CC_BY_4_0', 'CC_BY_NC_4_0'), ('HUMAN_OBSERVATION', 'MACHINE_OBSERVATION', 'PRESERVED_SPECIMEN'),
                 ('DETECTED', 'NOT_DETECTED'), ('true', 'false'), ('false', 'true'))


def probe_lines(args):
    """[(code, name, licence, kind, status, has coordinates, doubtful place, records)]: for each of three names
    (a card under its own name, a card under another name, a name of no card) some of the ways a record can
    be, each once."""
    rng = random.Random(args.seed * 7 + 2)
    lines = []
    for code, (_, name) in zip(_codes(random.Random(args.seed * 7 + 3), len(PROBE_NAMES)), PROBE_NAMES):
        seen = set()
        for _ in range(14):
            way = tuple(_pick(rng, values) for values in _PROBE_VALUES)
            if way not in seen:
                seen.add(way)
                lines.append((code, name) + way + (1 + int(10 ** _between(rng, 0.0, 4.5)),))
    return lines


def probe(args):
    lines = probe_lines(args)
    _zip(args.out, TABLE_OF_A_PROBE, ''.join('\t'.join(str(v) for v in line) + '\n' for line in [PROBE_COLUMNS] + lines))
    print('made-up: %d lines under %d names in %s' % (len(lines), len(PROBE_NAMES), os.path.basename(args.out)))


# A list of names as GBIF could have them: (name, family). Some are names of the table of names (a card's own,
# or one the request does not ask for), some are names of no card, in a genus of a card or in none.
NAMES_LIST = (
    ('Recurvirostra americana', 'Recurvirostridae'),         # a card's own name: card 3, which `codes` has no line for
    ('Recurvirostra ficta', 'Recurvirostridae'),             # a name of no card, in that card's genus
    ('Leuconotopicus borealis', 'Picidae'),                  # card 201, which `codes` has lines for, under its other name
    ('Picoides ficta', 'Picidae'),                           # a name of no card, in the genus of card 201's own name
    ('Picoides inventa', 'Picidae'),
    ('Astur cooperii', 'Accipitridae'),                      # card 95, which `codes` has no line for, under the name that
                                                             # a request that follows the full one asks
    ('Oressochen jubatus', 'Anatidae'),                      # card 657, whose only lines in `codes` wait for a person's yes
    ('Melanerpes formicivorus', 'Picidae'),                  # a card that `codes` has lines for
    ('Melanerpes fictus', 'Picidae'),
    ('Avis ignota', 'Fictidae'),                             # a name of no card, in no card's genus
)


def names_lines(args):
    """[(code, name, genus, family, records)] of the made-up list of names."""
    rng = random.Random(args.seed * 7 + 4)
    return [(code, name, name.split()[0], family, 1 + int(10 ** _between(rng, 1.0, 6.0)))
            for code, (name, family) in zip(_codes(random.Random(args.seed * 7 + 5), len(NAMES_LIST)), NAMES_LIST)]


def names_list(args):
    lines = names_lines(args)
    head = ('specieskey', 'species', 'genus', 'family', 'records')
    _zip(args.out, TABLE_OF_NAMES, ''.join('\t'.join(str(v) for v in line) + '\n' for line in [head] + lines))
    print('made-up: %d names in %s' % (len(lines), os.path.basename(args.out)))


def main(argv):
    p = argparse.ArgumentParser(description='A file of made-up counts in the shape of the download. Not data.')
    p.add_argument('what', choices=('five', 'large', 'codes', 'follow-up', 'probe', 'names-list'))
    p.add_argument('out')
    p.add_argument('--keys', required=True)
    p.add_argument('--map', default=None)
    p.add_argument('--lists', default=None, help='the folder with each bird\'s list for its map of today')
    p.add_argument('--form', choices=('squares', 'cell'), default='squares')
    p.add_argument('--seed', type=int, default=SEED)
    p.add_argument('--lines', type=int, default=3000000)
    p.add_argument('--clash', action='store_true', help='follow-up: with a name that `codes` holds too')
    args = p.parse_args(argv)
    if 'made-up' not in os.path.basename(args.out).lower():
        p.error('the file\'s name must say what it is: it must hold "made-up"')
    if not args.lists and args.what in ('five', 'large', 'codes'):
        p.error('--lists is needed: the birds that have a map of today get their counts inside its filled lands')
    {'five': five, 'large': large, 'codes': codes, 'follow-up': follow_up, 'probe': probe, 'names-list': names_list}[args.what](args)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
