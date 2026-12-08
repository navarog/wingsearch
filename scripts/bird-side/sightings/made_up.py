#!/usr/bin/env python3
"""made_up.py: a file of MADE-UP counts in the shape of the download, to build and try the tool on.

    python3 -I made_up.py five <out.zip> --keys <table of keys> --map <folder> --lists <folder> [--form squares|cell]
    python3 -I made_up.py large <out.zip> --keys <table of keys> --map <folder> --lists <folder> [--lines 3000000]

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
from sightings_read import read_keys, square_cell, NAMES_OF_CARDS_WITHOUT_A_KEY  # noqa: E402

SEED = 20261206
COMMENT = b'Made-up counts, not data. Written by made_up.py from a seeded run of numbers.'
TABLE = 'made-up-counts.tsv'
FIVE = (2, 194, 435, 232, 357)
SPARSE = (357,)
YEARS_MOST = 27                                  # 2000 to 2026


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


def _write(path, lines, form):
    head = ('specieskey', 'species', 'lat_cell', 'lon_cell', 'records', 'years', 'datasets') if form == 'squares' else \
           ('specieskey', 'species', 'cell', 'records', 'years', 'datasets')
    text = io.StringIO()
    text.write('\t'.join(head) + '\n')
    for key, species, lat, lon, records, years, datasets in lines:
        where = '%d\t%d' % (lat, lon) if form == 'squares' else square_cell(lat, lon)
        text.write('%s\t%s\t%s\t%d\t%d\t%d\n' % (key, species, where, records, years, datasets))
    info = zipfile.ZipInfo(TABLE, date_time=(2026, 12, 6, 0, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o644 << 16
    with zipfile.ZipFile(path, 'w') as z:
        z.comment = COMMENT
        z.writestr(info, text.getvalue().encode('utf-8'), compresslevel=6)


def _shuffled(rng, lines):
    for i in range(len(lines) - 1, 0, -1):
        j = int(rng.random() * (i + 1))
        lines[i], lines[j] = lines[j], lines[i]
    return lines


def five(args):
    land = Land(args.map)
    cards, _, _ = read_keys(args.keys)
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
    cards, _, _ = read_keys(args.keys)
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


def main(argv):
    p = argparse.ArgumentParser(description='A file of made-up counts in the shape of the download. Not data.')
    p.add_argument('what', choices=('five', 'large'))
    p.add_argument('out')
    p.add_argument('--keys', required=True)
    p.add_argument('--map', default=None)
    p.add_argument('--lists', default=None, help='the folder with each bird\'s list for its map of today')
    p.add_argument('--form', choices=('squares', 'cell'), default='squares')
    p.add_argument('--seed', type=int, default=SEED)
    p.add_argument('--lines', type=int, default=3000000)
    args = p.parse_args(argv)
    if 'made-up' not in os.path.basename(args.out).lower():
        p.error('the file\'s name must say what it is: it must hold "made-up"')
    if not args.lists:
        p.error('--lists is needed: the birds that have a map of today get their counts inside its filled lands')
    if args.what == 'five':
        five(args)
    else:
        large(args)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
