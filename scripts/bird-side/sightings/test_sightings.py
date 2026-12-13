#!/usr/bin/env python3
"""test_sightings.py: the tests of the map of recorded sightings.

    BIRD_MAP_DIR=<the folder with base.svg, areas.json, frames.json> python3 -I test_sightings.py

It also reads: the table of keys (keys.tsv beside this file, or SIGHTINGS_KEYS), the birds' lists for their
filled maps (BIRD_MAP_LISTS, or ../record/map beside the map's folder), the filled maps' own rule
(map_rule.py in BIRD_MAP_RULE, or ../build/tools beside the map's folder), and the check of what a page is made
of with the pages' own files (check.py in BIRD_PAGE_CHECK, or beside the map's folder; the files in
BIRD_PAGE_DATA, or src/assets/data/bird-side). A test whose file is not at hand is skipped and says so. Every count the tests read is made
up by made_up.py or written in the test. Standard library only. No request.

The table of names is held to the repository's review of the species the cards name (scripts/species/overrides.json,
or BIRD_SPECIES_REVIEW): where it says that a card's printed name is another bird's today, the card's own name waits.

The made-up counts of the five birds are made inside the lands of made-up-lists/ beside this file: the lands
those birds' maps filled on the day the counts were first made, by name and nothing else. They are a copy, so
that the made-up counts, and every number here that is read off them, stay what they are when a bird's map is
drawn again. (A bird's map was: with the lists of the day, one bird's counts came out other than these tests say.)

red_run.py plants a fault for each test here and shows the test red.
"""
import argparse
import contextlib
import hashlib
import io
import json
import math
import os
import random
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import made_up  # noqa: E402
import sightings  # noqa: E402
import sightings_download  # noqa: E402
import sightings_draw  # noqa: E402
import sightings_grid  # noqa: E402
import sightings_read  # noqa: E402
import sightings_rule  # noqa: E402
import sightings_words  # noqa: E402
from sightings_grid import LADDER, Grid, size_for  # noqa: E402
from sightings_land import Land, map_dir  # noqa: E402
from sightings_read import Broken, cell_square, read, square_cell  # noqa: E402

MAP = map_dir()
KEYS = os.environ.get('SIGHTINGS_KEYS') or os.path.join(HERE, 'keys.tsv')
# the site's own check of what a page is made of (check.py), and the pages' files, where they are at hand
CHECK = os.environ.get('BIRD_PAGE_CHECK') or os.path.normpath(os.path.join(MAP, '..'))
PAGES = os.environ.get('BIRD_PAGE_DATA') or os.path.normpath(os.path.join(MAP, '..', '..', '..', 'src', 'assets', 'data', 'bird-side'))
LISTS = os.environ.get('BIRD_MAP_LISTS') or os.path.normpath(os.path.join(MAP, '..', 'record', 'map'))
MADE_UP_LISTS = os.path.join(HERE, 'made-up-lists')      # the lands the made-up counts are made inside: see the head
RULE = os.environ.get('BIRD_MAP_RULE') or os.path.normpath(os.path.join(MAP, '..', 'build', 'tools'))
# the repository's own review of the species the cards name: what a card's printed name means today
SPECIES_REVIEW = os.environ.get('BIRD_SPECIES_REVIEW') or os.path.normpath(os.path.join(HERE, '..', '..', 'species', 'overrides.json'))
# The repository's match of the cards to eBird's taxonomy lies beside it: it names the checklist's file, and each card's species there.
EBIRD_MATCH = os.path.join(os.path.dirname(SPECIES_REVIEW), 'ebird-match.json')
LAND = Land(MAP)
P = LAND.projection
SEA, GROUND = '#f5f6f1', '#e4dfd2'               # the page's colours of the sea and the land (its style sheet's --map-sea, --map-land)
PHONE_MAP = 358.0                                # how wide a map is on a phone 390 pixels wide

_made = {}
_scratch = []


def scratch():
    """A new folder for one thing a test writes; all of them are taken away when the tests end."""
    d = tempfile.mkdtemp(prefix='sightings-test-')
    _scratch.append(d)
    return d


def five(form='squares'):
    """The made-up file of five birds, made once for each form."""
    if form not in _made:
        d = scratch()
        path = os.path.join(d, 'made-up-counts-five-%s.zip' % form)
        with contextlib.redirect_stdout(io.StringIO()):
            made_up.main(['five', path, '--keys', KEYS, '--map', MAP, '--lists', MADE_UP_LISTS, '--form', form])
        _made[form] = path
    return _made[form]


def plans_of_five():
    if 'plans' not in _made:
        got = read(five(), KEYS)
        _made['got'] = got
        _made['plans'] = {card: sightings_rule.plan(rows.squares(), LAND) for card, rows in got['rows'].items()}
    return _made['got'], _made['plans']


def table(lines, name='counts.tsv', header='specieskey\tspecies\tlat_cell\tlon_cell\trecords\tyears\tdatasets'):
    """A table written into a folder of its own; gives its path."""
    path = os.path.join(scratch(), name)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(''.join(l + '\n' for l in ([header] if header else []) + list(lines)))
    return path


def row_of_hexagons(n, records=10, years=2, first=22):
    """Squares on the equator, two degrees of longitude east of Greenwich on, that fall into n hexagons one
    degree wide, side by side: [(lat_cell, lon_cell, records, years)]."""
    return [(0, first + 2 * k, records, years) for k in range(n)]


def luminance(colour):
    def lin(c):
        c /= 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(int(colour[i:i + 2], 16)) for i in (1, 3, 5))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def in_hexagon(grid, hexagon, x, y, slack=1e-6):
    """Whether a point lies in a hexagon, worked out from its six corners and not from the grid's own rounding."""
    cx, cy = grid.middle(hexagon)
    for k in (0.0, grid.period, -grid.period):
        dx, dy = abs(x - cx - k), abs(y - cy)
        if dx <= grid.width / 2.0 + slack and dy <= grid.side + slack and dy <= grid.side * (2.0 - 2.0 * dx / grid.width) + slack:
            return True
    return False


_HEX = re.compile(r'M(-?[\d.]+) (-?[\d.]+)l((?:-?[\d.]+ ?){10})z')


def hexagons_in(svg, grid):
    """[(class, c, r, turn)] of every hexagon a picture draws; fails on a path that is none."""
    out = []
    rest = svg.replace(LAND.base, '')
    corners = grid.corners(sightings_rule.SHRINK)
    for cls, d in re.findall(r'<path class="([^"]*)" d="([^"]*)"/>', rest):
        left = _HEX.sub('', d)
        if left.strip():
            raise AssertionError('a path that is not hexagons: %r' % left[:60])
        for m in _HEX.finditer(d):
            x, y = float(m.group(1)) - corners[0][0], float(m.group(2)) - corners[0][1]
            steps = [float(v) for v in m.group(3).split()]
            for i in range(5):
                want = (corners[i + 1][0] - corners[i][0], corners[i + 1][1] - corners[i][1])
                if abs(steps[2 * i] - want[0]) > 0.006 or abs(steps[2 * i + 1] - want[1]) > 0.006:
                    raise AssertionError('a path whose sides are not a hexagon\'s: %r' % m.group(0))
            r = int(round(y / grid.row))
            c = int(round(x / (grid.width / 2.0)))
            if abs(c * grid.width / 2.0 - x) > 0.06 or abs(r * grid.row - y) > 0.06 or (c - r) % 2:
                raise AssertionError('a hexagon that does not stand on the grid: %r' % m.group(0))
            name = grid.wrapped(c, r)
            out.append((cls, name[0], name[1], (c - name[0]) // (2 * grid.n)))
    return out


# ---------------------------------------------------------------- the projection

class TheProjection(unittest.TestCase):
    def test_it_is_the_formula_of_areas_json(self):
        words = LAND.projection_words
        m = re.fullmatch(r'\(lon - (\d+(?:\.\d+)?), wrapped to \[-180, 180\)\) \* (\d+(?:\.\d+)?)', words['x'])
        self.assertTrue(m, 'the words for x in areas.json are not the ones this test knows: %r' % words['x'])
        central, units = float(m.group(1)), float(m.group(2))
        self.assertEqual((central, units), (words['central_meridian'], words['units_per_degree_of_longitude']))
        for i in range(-720, 721):
            lon = i / 4.0
            self.assertAlmostEqual(P.x(lon), ((lon - central + 180.0) % 360.0 - 180.0) * units, places=9)
        self.assertEqual(P.x(central), 0.0)
        self.assertEqual(P.x(central - 180.0), -1800.0)
        names = {'pi': math.pi, 'ln': math.log, 'tan': math.tan}
        self.assertTrue(re.fullmatch(r'[-0-9a-z.+*/() ]+', words['y']), words['y'])
        for i in range(-179, 180):
            lat = i / 2.0
            want = eval(words['y'], {'__builtins__': {}}, dict(names, lat=math.radians(lat)))
            self.assertAlmostEqual(P.y(lat), want, places=9)
            self.assertAlmostEqual(P.lat(P.y(lat)), lat, places=9)
        self.assertAlmostEqual(P.y(0.0), 0.0, places=9)
        self.assertLess(P.y(10.0), 0.0, 'north is up: y grows to the south')

    def test_it_puts_every_frame_where_frames_json_has_it(self):
        n = 0
        for fid, f in LAND.frames.items():
            x, y, w, h = f['box']
            ll = f['lonlat']
            self.assertLess(abs(P.y(ll['north']) - y), 0.35, fid)
            self.assertLess(abs(P.y(ll['south']) - (y + h)), 0.35, fid)
            across = (ll['east'] - ll['west']) % 360.0 or 360.0          # a frame may reach over 180 degrees east
            self.assertLess(abs(across * P.units - w), 0.25, fid)
            self.assertLess(abs((P.x(ll['west']) - x + 1800.0) % 3600.0 - 1800.0), 0.15, fid)
            n += 1
        self.assertGreater(n, 1000)

    def test_a_squares_middle(self):
        # the square whose south-west corner is 38 N, 122 W has its middle at 38.25 N, 121.75 W
        x, y = P.square_middle(76, -244)
        self.assertAlmostEqual(x, (-121.75 - 11.0) * 10.0, places=9)
        self.assertAlmostEqual(y, P.y(38.25), places=9)
        # every square's middle stands at x = 5 * lon_cell - 107.5, a turn of the map apart
        for lon_cell in range(-360, 360):
            self.assertAlmostEqual((P.square_middle(0, lon_cell)[0] - (5.0 * lon_cell - 107.5)) % 3600.0, 0.0, places=9)


# ---------------------------------------------------------------- the grid

class TheHexagons(unittest.TestCase):
    def test_a_square_falls_into_the_same_hexagon_every_time(self):
        rng = random.Random(7)
        squares = [(int(rng.random() * 360) - 180, int(rng.random() * 720) - 360) for _ in range(6000)]
        for width in LADDER:
            first = {sq: Grid(width).of_point(*P.square_middle(*sq)) for sq in squares}
            again = {sq: Grid(width).of_point(*P.square_middle(*sq)) for sq in reversed(squares)}
            self.assertEqual(first, again)
            # through the rule, with other counts, in another order, and as another bird's
            for order in (squares, sorted(squares), list(reversed(squares))):
                found = sightings_rule.hexagons([(a, b, 1 + i % 5, 1) for i, (a, b) in enumerate(order)], Grid(width), P)
                self.assertEqual(set(found), set(first.values()), width)
            # a turn of the map on, it is the same hexagon
            grid = Grid(width)
            for sq in squares[:500]:
                x, y = P.square_middle(*sq)
                self.assertEqual(grid.of_point(x + 3600.0, y), first[sq])
                self.assertEqual(grid.of_point(x - 3600.0, y), first[sq])

    def test_a_squares_middle_lies_in_its_hexagon(self):
        rng = random.Random(11)
        for width in LADDER:
            grid = Grid(width)
            for _ in range(4000):
                sq = (int(rng.random() * 360) - 180, int(rng.random() * 720) - 360)
                x, y = P.square_middle(*sq)
                h = grid.of_point(x, y)
                self.assertTrue(in_hexagon(grid, h, x, y), (width, sq, h))
                self.assertEqual((h[0] - h[1]) % 2, 0, 'a hexagon\'s two numbers are both even or both odd')
                self.assertTrue(-grid.n <= h[0] < grid.n)

    def test_no_middle_lies_on_the_edge_between_two_columns(self):
        for width in LADDER:
            self.assertEqual(width % 10, 0)
            self.assertEqual(3600 % width, 0)
            for lon_cell in range(-360, 360):
                x = 5.0 * lon_cell - 107.5
                self.assertNotEqual(x % (width / 2.0), 0.0)

    def test_the_six_neighbours_share_a_side_also_across_the_cut(self):
        for width in LADDER:
            grid = Grid(width)
            for h in ((0, 0), (1, 1), (-grid.n, 0), (grid.n - 1, 1), (grid.n - 2, 0)):
                near = grid.neighbours(h)
                self.assertEqual(len(set(near)), 6)
                self.assertTrue(all(nb == grid.wrapped(*nb) and -grid.n <= nb[0] < grid.n for nb in near), 'each under its one name')
                x, y = grid.middle(h)
                for nb in near:
                    nx, ny = grid.middle(nb)
                    dx = (nx - x + 1800.0) % 3600.0 - 1800.0
                    self.assertAlmostEqual(math.hypot(dx, ny - y), width, places=6)
                    self.assertIn(h, grid.neighbours(nb))

    def _empty_inside(self, width, lat_cells, lon_cells):
        grid = Grid(width)
        hit = {grid.of_point(*P.square_middle(a, b)) for a in range(*lat_cells) for b in range(*lon_cells)}
        x0, y1 = P.square_middle(lat_cells[0], lon_cells[0])
        x1, y0 = P.square_middle(lat_cells[1] - 1, lon_cells[1] - 1)
        empty = []
        for r in range(int(y0 / grid.row) - 1, int(y1 / grid.row) + 2):
            for c in range(int(x0 / (width / 2.0)) - 1, int(x1 / (width / 2.0)) + 2):
                if (c - r) % 2:
                    continue
                x, y = c * width / 2.0, r * grid.row
                if x0 + width <= x <= x1 - width and y0 + 2 * grid.side <= y <= y1 - 2 * grid.side and grid.wrapped(c, r) not in hit:
                    empty.append((c, r))
        return empty

    def test_no_hexagon_stays_empty_in_a_region_where_every_square_has_records(self):
        # one degree wide: as far as 68 degrees; two degrees wide and wider: as far as the squares go
        self.assertEqual(self._empty_inside(10, (-136, 136), (-60, 60)), [])
        for width in LADDER[1:]:
            self.assertEqual(self._empty_inside(width, (-180, 180), (-200, 200)), [], width)
        # and the number 68.4 is needed: further north, hexagons one degree wide do stay empty
        self.assertGreater(len(self._empty_inside(10, (140, 176), (-60, 60))), 0)
        self.assertLessEqual(sightings_grid.width_no_hexagon_stays_empty(P, 68.0), 10.0)
        self.assertGreater(sightings_grid.width_no_hexagon_stays_empty(P, 69.0), 10.0)

    def test_the_size_goes_by_the_frame_alone(self):
        self.assertEqual(LADDER, (10, 20, 30, 40, 60, 80))
        widths = {}
        for fid, f in LAND.frames.items():
            width = size_for(f, P)
            self.assertIn(width, LADDER)
            widths[width] = widths.get(width, 0) + 1
            # on a phone a hexagon is never under 7.9 pixels wide, and the frame never shows more than 45 side by side
            self.assertGreaterEqual(width * PHONE_MAP / f['box'][2], 7.9, fid)
            self.assertLessEqual(f['box'][2] / width, sightings_grid.ACROSS_MOST + 1e-9, fid)
            # and it is the least width that does both things the rule asks
            reach = max(abs(f['lonlat']['north']), abs(f['lonlat']['south']))
            if width > LADDER[0]:
                less = LADDER[LADDER.index(width) - 1]
                self.assertTrue(f['box'][2] / less > sightings_grid.ACROSS_MOST or reach > 68.4, fid)
            if reach > 68.5:
                self.assertGreaterEqual(width, 20, fid)
        self.assertEqual([size_for(LAND.frames[f], P) for f in ('LKA', 'NZL', 'AUS', 'SWE', 'con-north-america', 'un-americas', 'world')],
                         [10, 10, 20, 20, 40, 60, 80])
        self.assertEqual(sorted(widths), list(LADDER), 'every width of the ladder is some frame\'s')


# ---------------------------------------------------------------- the shade

class TheShade(unittest.TestCase):
    def test_the_steps(self):
        self.assertEqual(sightings_rule.STEPS, (1, 10, 100, 1000, 10000))
        for records, step in ((1, 0), (9, 0), (10, 1), (99, 1), (100, 2), (999, 2), (1000, 3), (9999, 3), (10000, 4), (5000000, 4)):
            self.assertEqual(sightings_rule.step_of(records), step, records)
        self.assertRaises(ValueError, sightings_rule.step_of, 0)
        self.assertEqual([w for _, w in sightings_words.legend()], ['1 to 9', '10 to 99', '100 to 999', '1,000 to 9,999', '10,000 or more'])

    def test_a_hexagon_is_drawn_in_the_shade_of_its_records(self):
        grid = Grid(10)
        frame = dict(LAND.frames['LKA'], id='LKA')
        fx, fy, fw, fh = frame['box']
        inside = [h for h in sorted({grid.of_point(fx + fw * i / 9.0, fy + fh * j / 5.0) for i in range(1, 9) for j in range(1, 5)})][:10]
        counts = (1, 9, 10, 99, 100, 999, 1000, 9999, 10000, 123456)
        plan = {'width': 10, 'frame': frame, 'drawn': {h: [n, 2, 1] for h, n in zip(inside, counts)}, 'left_out': {}, 'records': sum(counts), 'records_left_out': 0}
        got = {(c, r): cls for cls, c, r, turn in hexagons_in(sightings_draw.svg(plan, LAND, 'm', 'a map'), grid)}
        self.assertEqual(got, {h: 's%d' % (sightings_rule.step_of(n) + 1) for h, n in zip(inside, counts)})
        self.assertEqual(sorted(set(got.values())), ['s1', 's2', 's3', 's4', 's5'])

    def test_the_colours_are_one_hue_darker_for_more_and_stand_out_from_land_and_sea(self):
        shades = sightings_rule.SHADES
        self.assertEqual(len(shades), len(sightings_rule.STEPS))
        for a, b in zip(shades, shades[1:]):
            self.assertGreater(luminance(a), luminance(b))
            self.assertGreaterEqual(contrast(a, b), 1.3, 'two neighbouring steps can be told apart')
        for shade in shades:
            self.assertGreaterEqual(contrast(shade, GROUND), 3.0, shade)
            self.assertGreaterEqual(contrast(shade, SEA), 3.0, shade)
            r, g, b = (int(shade[i:i + 2], 16) for i in (1, 3, 5))
            self.assertTrue(r >= g >= b, 'the brown-grey of the land and the ink: %s' % shade)
        for i, shade in enumerate(shades):
            self.assertIn('.rangemap .s%d{fill:var(--seen-%d,%s)}' % (i + 1, i + 1, shade), sightings_draw.STYLE)
            self.assertIn('.seen .sw.s%d{background:var(--seen-%d,%s)}' % (i + 1, i + 1, shade), sightings_draw.BLOCK_STYLE)
        # a page's dark colours: the same steps, lighter for more
        dark = sightings_rule.SHADES_DARK
        self.assertEqual(len(dark), len(shades))
        for a, b in zip(dark, dark[1:]):
            self.assertLess(luminance(a), luminance(b))
            self.assertGreaterEqual(contrast(a, b), 1.3)
        for shade in dark:
            self.assertGreaterEqual(contrast(shade, '#342f29'), 3.0, shade)
            self.assertGreaterEqual(contrast(shade, '#211e1a'), 3.0, shade)
        self.assertIn('@media (prefers-color-scheme: dark){.seen{%s}}' % ';'.join('--seen-%d:%s' % (i + 1, c) for i, c in enumerate(dark)),
                      sightings_draw.BLOCK_STYLE)
        self.assertNotIn('prefers-color-scheme', sightings_draw.STYLE)


# ---------------------------------------------------------------- what is not drawn

class WhatIsNotDrawn(unittest.TestCase):
    def setUp(self):
        self.grid = Grid(10)

    def drawn(self, found):
        drawn, left = sightings_rule.drawn_of({h: list(v) + [1] for h, v in found.items()}, self.grid)
        return set(drawn), set(left)

    def test_a_single_report_far_from_all_others_is_left_out(self):
        self.assertEqual(sightings_rule.MIN_YEARS, 2)
        self.assertEqual(self.drawn({(0, 0): (1, 1)}), (set(), {(0, 0)}))
        self.assertEqual(self.drawn({(0, 0): (500, 1)}), (set(), {(0, 0)}), 'many records of one year are one event')
        self.assertEqual(self.drawn({(0, 0): (2, 2)}), ({(0, 0)}, set()))

    def test_a_hexagon_beside_a_drawn_one_is_drawn(self):
        # (0,0) has two years; (2,0) touches it; (4,0) touches (2,0); (40,0) and (42,0) touch each other only
        got = self.drawn({(0, 0): (5, 2), (2, 0): (1, 1), (4, 0): (1, 1), (40, 0): (3, 1), (42, 0): (9, 1), (1, 1): (1, 1)})
        self.assertEqual(got, ({(0, 0), (2, 0), (4, 0), (1, 1)}, {(40, 0), (42, 0)}))

    def test_touching_goes_across_the_cut(self):
        n = self.grid.n
        self.assertEqual(self.drawn({(-n, 0): (5, 2), (n - 2, 0): (1, 1)}), ({(-n, 0), (n - 2, 0)}, set()))

    def test_a_file_without_years_goes_by_records(self):
        drawn, left = sightings_rule.drawn_of({(0, 0): [1, None, 1], (40, 0): [2, None, 1]}, self.grid)
        self.assertEqual((set(drawn), set(left)), ({(40, 0)}, {(0, 0)}))

    def test_a_stray_square_changes_neither_the_hexagons_nor_the_frame(self):
        squares = row_of_hexagons(8, records=20)
        alone = sightings_rule.plan(squares, LAND)
        with_stray = sightings_rule.plan(squares + [(60, 200, 1, 1), (-40, -150, 7, 1)], LAND)
        self.assertTrue(alone['map'] and with_stray['map'])
        self.assertEqual(with_stray['drawn'], alone['drawn'])
        self.assertEqual(with_stray['frame']['id'], alone['frame']['id'])
        self.assertEqual((len(with_stray['left_out']), with_stray['records_left_out']), (2, 8))
        # the same square with records from two years is drawn, and the frame grows to hold it
        kept = sightings_rule.plan(squares + [(60, 200, 2, 2)], LAND)
        self.assertEqual(len(kept['drawn']), len(alone['drawn']) + 1 if kept['width'] == alone['width'] else len(kept['drawn']))
        self.assertNotEqual(kept['frame']['id'], alone['frame']['id'])
        self.assertEqual(kept['left_out'], {})


    def test_one_far_place_with_reports_from_two_years_can_take_a_map_away_and_is_named(self):
        # What the rule does not stop, held as it is: the made-up bird of one island (12 hexagons one degree wide)
        # and one more square, at 52 north and 10 east, with two records.
        got, plans = plans_of_five()
        island = got['rows'][435].squares()
        built = plans[435]
        self.assertEqual((built['map'], built['frame']['id'], built['width'], len(built['drawn'])), (True, 'LKA', 10, 12))
        self.assertIsNone(sightings_rule.far_groups(island, LAND, built))
        # from one year: nothing changes
        one = sightings_rule.plan(island + [(104, 20, 2, 1)], LAND)
        self.assertEqual((one['map'], one['frame']['id'], one['width'], set(one['drawn']), one['records_left_out']),
                         (True, 'LKA', 10, set(built['drawn']), built['records_left_out'] + 2))
        # from two years: the square is drawn, the frame goes round it, the hexagons grow, and the bird has no map
        more = island + [(104, 20, 2, 2)]
        two = sightings_rule.plan(more, LAND)
        self.assertEqual((two['map'], two['why'], two['frame']['id'], two['width'], len(two['drawn'])),
                         (False, 'few hexagons', 'pair-con-africa-con-europe', 40, 4))
        # the report's finder names it: one hexagon with two records decides, and without it the island has its map
        far = sightings_rule.far_groups(more, LAND, two)
        self.assertEqual((far['hexagons'], far['records'], far['decides']), (1, 2, True))
        self.assertEqual((far['plan']['map'], far['plan']['frame']['id'], far['plan']['width'], set(far['plan']['drawn'])),
                         (True, 'LKA', 10, set(built['drawn'])))
        # a far group that holds a fair share of the records is no small far group
        share = island + [(104 + i, 20 + j, 40, 2) for i in range(4) for j in range(4)]
        self.assertIsNone(sightings_rule.far_groups(share, LAND, sightings_rule.plan(share, LAND)))
        # groups: the hexagons that touch, the one with the most records first
        grid = Grid(10)
        found = sightings_rule.hexagons(row_of_hexagons(3) + row_of_hexagons(2, records=50, first=40), grid, P)
        self.assertEqual([len(g) for g in sightings_rule.groups(found, grid)], [2, 3])
        # and the command writes it into its report and its table
        out = os.path.join(scratch(), 'out')
        key = next(c for c in got['cards'] if c['card'] == 435)['keys'][0]
        lines = ['%d\tBatrachostomus moniliger\t%d\t%d\t%d\t%d\t1' % ((key,) + sq) for sq in more]
        ran = run_the_command(table(lines, name='made-up-island.tsv'), out, '--cards', '435')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        self.assertIn('### Birds whose map a small far group decides (1)', report)
        self.assertIn('| 435 | Sri Lanka Frogmouth | no map (fewer than 8 hexagons are drawn; frame `pair-con-africa-con-europe`, hexagons 4° wide, 4 drawn) '
                      '| frame `LKA`, hexagons 1° wide, 12 drawn | 2 records in 1 hexagon |', report)
        with open(os.path.join(out, 'birds.tsv'), encoding='utf-8') as f:
            rows = [l.rstrip('\n').split('\t') for l in f]
        row = dict(zip(rows[0], next(r for r in rows if r[0] == '435')))
        self.assertEqual((row['outcome'], row['far_groups_hexagons'], row['far_groups_records'], row['far_groups_decide'],
                          row['frame_without_far_groups'], row['hexagon_width_without_far_groups'], row['outcome_without_far_groups']),
                         ('falls back', '1', '2', 'yes', 'LKA', '10', 'map'))
        self.assertFalse(os.path.exists(os.path.join(out, 'sri-lanka-frogmouth.svg')))


# ---------------------------------------------------------------- the frame

class TheFrame(unittest.TestCase):
    def test_it_is_the_filled_maps_rule(self):
        if not os.path.exists(os.path.join(RULE, 'map_rule.py')):
            self.skipTest('map_rule.py is not at hand (BIRD_MAP_RULE)')
        os.environ['BIRD_MAP_DIR'] = MAP
        sys.path.insert(0, RULE)
        import map_rule
        n = 0
        for area in sorted(LAND.areas):
            ext = map_rule.extent([area])
            self.assertEqual(sightings_rule.frame_for(ext, LAND.frames)['id'], map_rule.pick_frame([area])['id'], area)
            n += 1
        for name in sorted(os.listdir(LISTS)):
            with open(os.path.join(LISTS, name), encoding='utf-8') as f:
                ids = [fill['area'] for fill in json.load(f)['fills']]
            self.assertEqual(sightings_rule.frame_for(map_rule.extent(ids), LAND.frames)['id'], map_rule.pick_frame(ids)['id'], name)
            self.assertEqual(sightings_rule.union([LAND.areas[i]['extent'] for i in ids]), map_rule.union([LAND.areas[i]['extent'] for i in ids]))
            n += 1
        self.assertGreater(n, 770)
        # and for boxes no frame was cut for: every area with the next one of the list, and with two others
        rng = random.Random(3)
        ids = sorted(LAND.areas)
        apart = {}
        for i, area in enumerate(ids):
            for others in ([ids[(i + 1) % len(ids)]], [ids[int(rng.random() * len(ids))], ids[int(rng.random() * len(ids))]]):
                both = [area] + others
                want = map_rule.pick_frame(both)['id']
                self.assertEqual(sightings_rule.frame_for(map_rule.extent(both), LAND.frames)['id'], want, both)
                apart[want] = apart.get(want, 0) + 1
        self.assertGreater(len(apart), 150, 'the boxes asked for are of many kinds')
        self.assertEqual(sightings_words.frame_edges(dict(LAND.frames['NZL'], id='NZL')), map_rule.frame_edges(LAND.frames['NZL']))

    def test_a_frame_for_a_part_alone_is_given_to_a_box_in_that_part_and_to_no_other(self):
        # The filled maps' rule can have frames for one small part of a country alone (a group of islands that stands
        # apart from it in the sea), each cut for the part together with its country. Whether the list of this
        # repository has such a frame depends on the build that was taken in, so the step is tried on a list made up
        # here: the frames of the repository, and one more for a part whose box is made up.
        frames = {fid: dict(f) for fid, f in LAND.frames.items() if not f.get('for_a_part_alone')}
        world = frames['world-antarctica']['box']
        part = [world[0] + 40.0, world[1] + world[3] / 2.0, world[0] + 46.0, world[1] + world[3] / 2.0 + 5.0]
        with_its_land = [part[0] - 60.0, part[1] - 30.0, 120.0, 70.0]
        frames['land-made-up'] = {'box': with_its_land, 'of': ['a land', 'a part'], 'cut_for': [part[0] - 50.0, part[1] - 20.0, part[2], part[3]],
                                  'for_a_part_alone': 'a part', 'the_part_alone': part}
        inside = (part[0] + 1.0, part[1] + 1.0, part[2] - 1.0, part[3] - 1.0)
        self.assertEqual(sightings_rule.frame_for(inside, frames)['id'], 'land-made-up')
        self.assertEqual(sightings_rule.frame_for((part[0] - 0.5, part[1] - 0.5, part[2] + 0.5, part[3] + 0.5), frames)['id'], 'land-made-up')
        # a box that reaches out of the part is given another frame, though the frame of the part holds it and is about it
        beyond = (part[0] - 30.0, part[1] - 10.0, part[2] - 1.0, part[3] - 1.0)
        without = {fid: f for fid, f in frames.items() if fid != 'land-made-up'}
        self.assertNotEqual(sightings_rule.frame_for(beyond, frames)['id'], 'land-made-up')
        self.assertEqual(sightings_rule.frame_for(beyond, frames)['id'], sightings_rule.frame_for(beyond, without)['id'])
        # not even the very box the frame was cut for
        cut_for = tuple(frames['land-made-up']['cut_for'])
        self.assertEqual(sightings_rule.frame_for(cut_for, frames)['id'], sightings_rule.frame_for(cut_for, without)['id'])
        # and a list without such a frame is read as it was
        self.assertEqual(sightings_rule.frame_for(inside, without)['id'], sightings_rule.frame_for(inside, {fid: dict(f) for fid, f in without.items()})['id'])
        # the land's own reading gives each such frame of the repository the box of its part
        for fid, frame in LAND.frames.items():
            self.assertEqual(frame.get('the_part_alone'), list(LAND.areas[frame['for_a_part_alone']]['extent']) if frame.get('for_a_part_alone') else None, fid)

    def test_the_frame_holds_every_drawn_hexagon_and_the_width_fits_the_frame(self):
        got, plans = plans_of_five()
        seen = 0
        for card, plan in plans.items():
            if not plan['map']:
                continue
            seen += 1
            grid = Grid(plan['width'])
            self.assertGreaterEqual(plan['width'], size_for(plan['frame'], P), card)
            if plan['width'] > LADDER[0]:                # and no lesser width would have done
                less = LADDER[LADDER.index(plan['width']) - 1]
                squares = got['rows'][card].squares()
                found = sightings_rule.hexagons(squares, Grid(less), P)
                drawn, _ = sightings_rule.drawn_of(found, Grid(less))
                frame = sightings_rule.frame_for(sightings_rule.union([Grid(less).box(h) for h in drawn]), LAND.frames)
                self.assertLess(less, size_for(frame, P), card)
            fx, fy, fw, fh = plan['frame']['box']
            top = LAND.frames['world-antarctica']['box'][1]
            for h in plan['drawn']:
                x0, y0, x1, y1 = grid.box(h)
                self.assertTrue(any(fx - 0.7 <= x0 + k * 3600.0 and x1 + k * 3600.0 <= fx + fw + 0.7 for k in (-1, 0, 1))
                                or fw >= 3600.0 - 1e-6, (card, h))
                self.assertTrue(max(y0, top) >= fy - 0.7 and y1 <= fy + fh + 0.7, (card, h))
                self.assertTrue(y1 > fy and y0 < fy + fh, 'the frame shows the hexagon, or a part of it: %r' % ((card, h),))
            # every hexagon is drawn, where the frame shows it
            where = sightings_draw.places(plan, LAND)
            self.assertEqual({grid.wrapped(int(round(x / (plan['width'] / 2.0))), int(round(y / grid.row))) for _, x, y in where}, set(plan['drawn']))
            for _, x, y in where:
                self.assertTrue(fx - plan['width'] / 2.0 < x < fx + fw + plan['width'] / 2.0)
        self.assertEqual(seen, 4)

    def test_the_five_birds_get_the_frames_and_the_numbers_the_report_states(self):
        got, plans = plans_of_five()
        said = {card: (p['map'], p.get('why'), p['frame']['id'], p['width'], len(p['drawn']), p['records'], len(p['left_out']),
                       p['records_left_out'], len(p['beyond'])) for card, p in plans.items()}
        self.assertEqual(said, {
            2: (True, None, 'un-americas', 60, 34, 78224, 4, 4, 0),
            194: (True, None, 'world', 80, 343, 594897, 9, 11, 0),
            435: (True, None, 'LKA', 10, 12, 12894, 3, 3, 0),
            232: (True, None, 'un-americas', 60, 188, 693677, 5, 5, 0),
            357: (False, 'few hexagons', 'NZL', 10, 3, 9, 5, 5, 0),
        })
        by_step = {card: [sum(1 for v in p['drawn'].values() if sightings_rule.step_of(v[0]) == i) for i in range(5)] for card, p in plans.items() if p['map']}
        self.assertEqual(by_step, {2: [10, 6, 8, 8, 2], 194: [173, 41, 58, 54, 17], 435: [2, 0, 4, 6, 0], 232: [40, 33, 52, 42, 21]})

    def test_a_hexagon_over_the_maps_northern_edge_is_cut_there_and_the_box_goes_no_further(self):
        # squares from 80 to 84 degrees north, 10 to 40 degrees east: their northmost hexagons reach over the edge
        squares = [(a, b, 10, 2) for a in range(160, 168) for b in range(20, 80)]
        plan = sightings_rule.plan(squares, LAND)
        self.assertTrue(plan['map'])
        grid = Grid(plan['width'])
        top = LAND.frames['world-antarctica']['box'][1]
        over = [h for h in plan['drawn'] if grid.box(h)[1] < top - 1.0]
        self.assertTrue(over, 'a drawn hexagon reaches north of the edge')
        self.assertFalse(plan['beyond'])
        # the frame is the one the fills' rule gives the box that ends at the edge
        boxes = [grid.box(h) for h in plan['drawn']]
        cut = (min(b[0] for b in boxes), max(top, min(b[1] for b in boxes)), max(b[2] for b in boxes), max(b[3] for b in boxes))
        self.assertEqual(plan['frame']['id'], sightings_rule.frame_for(cut, LAND.frames)['id'])
        self.assertNotEqual(plan['frame']['id'], 'world-antarctica')
        # and the picture has the hexagon, which the frame cuts
        svg = sightings_draw.svg(plan, LAND, 'map-x-seen', 'x')
        self.assertEqual({(c, r) for _, c, r, _ in hexagons_in(svg, grid)}, set(plan['drawn']))
        self.assertLess(min(grid.box(h)[1] for h in over), plan['frame']['box'][1])

    def test_every_hexagon_the_words_count_stands_in_the_picture(self):
        n = sightings_words.number

        def held(squares, name):
            plan = sightings_rule.plan(squares, LAND)
            self.assertEqual(plan['records'] + plan['records_left_out'] + plan['records_beyond'], sum(sq[2] for sq in squares), name)
            self.assertFalse(set(plan['drawn']) & set(plan['beyond']), name)
            self.assertEqual(plan['records'], sum(v[0] for v in plan['drawn'].values()), name)
            if not plan['map']:
                return plan
            grid = Grid(plan['width'])
            w = sightings_words.words(plan, LAND, squares)
            svg = sightings_draw.svg(plan, LAND, 'map-x-seen', w['alt'], base=False)
            self.assertEqual({(c, r) for _, c, r, _ in hexagons_in(svg, grid)}, set(plan['drawn']), name)
            self.assertIn(' %s hexagons hold %s records. ' % (n(len(plan['drawn'])), n(plan['records'])), w['alt'], name)
            fx, fy, fw, fh = plan['frame']['box']
            for h in plan['drawn']:
                x0, y0, x1, y1 = grid.box(h)
                self.assertTrue(y1 > fy and y0 < fy + fh and any(x1 + k * 3600.0 > fx and x0 + k * 3600.0 < fx + fw for k in (-1, 0, 1)), (name, h))
            if plan['beyond']:
                said = 'Not shown, north of 84° N: %s records in %s.' % (
                    n(plan['records_beyond']), '1 hexagon' if len(plan['beyond']) == 1 else '%s hexagons' % n(len(plan['beyond'])))
                self.assertIn(said, w['alt'], name)
                self.assertIn(('beyond', said), w['parts']['rule'], name)
            else:
                self.assertNotIn('Not shown', w['alt'] + w['rule'], name)
            return plan

        # squares from 86 to 90 degrees north all the way round: nothing of it is on any map
        cap = [(a, b, 5, 2) for a in range(172, 180) for b in range(-360, 360)]
        plan = held(cap, 'the cap')
        self.assertEqual((plan['map'], plan['why'], plan['drawn'], plan['records'], plan['records_beyond']), (False, 'beyond the map', {}, 0, 28800))
        self.assertEqual(sightings_words.fallback_words(plan), 'Every hexagon that would be drawn lies north of 84° N, where no map reaches. '
                                                               'The page keeps its map filled by named lands.')
        self.assertEqual(round(LAND.frames['world']['lonlat']['north']), sightings_rule.NORTH)
        self.assertEqual(min(round(f['lonlat']['north']) for fid, f in LAND.frames.items() if fid.startswith('world')), sightings_rule.NORTH)
        # a block in Europe (48 to 54 north, 5 to 17 east), and with it a block at 88 north, 150 to 140 west
        europe = [(a, b, 10, 2) for a in range(96, 108) for b in range(10, 34)]
        far_north = [(a, b, 7, 2) for a in range(176, 178) for b in range(-300, -280)]
        alone, both = held(europe, 'europe'), held(europe + far_north, 'europe and the far north')
        self.assertTrue(alone['map'] and both['map'])
        self.assertEqual((both['records_beyond'], both['records']), (7 * len(far_north), alone['records']))
        self.assertGreater(len(both['beyond']), 0)
        # what no picture can show does not move the frame either
        self.assertEqual((both['frame']['id'], both['width'], set(both['drawn'])), (alone['frame']['id'], alone['width'], set(alone['drawn'])))
        # a block round the north of Greenland (82 to 86 north, 60 to 20 west): a part of it is shown, a part is not
        plan = held([(a, b, 3, 2) for a in range(164, 172) for b in range(-120, -40)], 'the north of Greenland')
        self.assertTrue(plan['map'] and plan['beyond'] and plan['drawn'])
        # no hexagon of a map lies wholly north of the edge, in a frame that reaches further north too (the Americas: 87.6 N)
        north_of_canada = [(a, b, 3, 2) for a in range(150, 176) for b in range(-200, -160)]       # 75 to 88 north, 100 to 80 west
        plan = held(north_of_canada, 'north of Canada')
        top = LAND.frames['world']['box'][1]
        grid = Grid(plan['width'])
        self.assertTrue(plan['beyond'] and all(grid.box(h)[3] > top for h in plan['drawn']) and all(grid.box(h)[3] <= top + 1.0 for h in plan['beyond']))
        # and for blocks a seeded run picks, many of them far north
        rng = random.Random(23)
        with_a_map = beyond = 0
        for k in range(40):
            a0, b0 = int(rng.random() * 60) + 120, int(rng.random() * 700) - 360
            squares = {(a, (b + 360) % 720 - 360): (a, (b + 360) % 720 - 360, 1 + int(rng.random() * 40), 1 + int(rng.random() * 2))
                       for a in range(a0, min(180, a0 + 4 + int(rng.random() * 40))) for b in range(b0, b0 + 4 + int(rng.random() * 120))}
            plan = held(sorted(squares.values()), 'seeded %d' % k)
            with_a_map += plan['map']
            beyond += bool(plan['beyond'])
        self.assertGreater(with_a_map, 25)
        self.assertGreater(beyond, 5)

    def test_two_birds_with_the_same_hexagons_get_the_same_frame(self):
        got, plans = plans_of_five()
        squares = got['rows'][2].squares()
        again = sightings_rule.plan(list(reversed(squares)), LAND)
        self.assertEqual((again['frame']['id'], again['width'], again['box'], again['drawn']),
                         (plans[2]['frame']['id'], plans[2]['width'], plans[2]['box'], plans[2]['drawn']))
        # other counts in the same squares: other shades, the same hexagons and the same frame
        other = sightings_rule.plan([(a, b, c * 3 + 1, d) for a, b, c, d in squares], LAND)
        self.assertEqual((other['frame']['id'], other['width'], other['box'], set(other['drawn'])),
                         (plans[2]['frame']['id'], plans[2]['width'], plans[2]['box'], set(plans[2]['drawn'])))
        self.assertNotEqual([v[0] for v in other['drawn'].values()], [v[0] for v in plans[2]['drawn'].values()])

    def test_a_bird_of_several_continents_gets_a_frame_of_the_world(self):
        def block(lat_cell, lon_cell, high=24, across=30):
            return [(lat_cell + i, lon_cell + j, 30, 3) for i in range(high) for j in range(across)]
        europe, america, australia = block(90, 0), block(70, -210), block(-66, 270)      # 45 N 0 E, 35 N 105 W, 33 S 135 E
        plan = sightings_rule.plan(europe + america + australia, LAND)
        self.assertEqual((plan['map'], plan['frame']['id'], plan['width']), (True, 'world', 80))
        # the frame of the world that shows them in one piece: no hexagon lies across its edge
        self.assertEqual(len(sightings_draw.places(plan, LAND)), len(plan['drawn']))
        pacific = sightings_rule.plan(america + australia, LAND)
        self.assertEqual((pacific['frame']['id'], pacific['width']), ('world-pacific', 80))
        self.assertEqual(len(sightings_draw.places(pacific, LAND)), len(pacific['drawn']))
        # a group on both shores of the Bering Strait, where the frame 'world' is cut: the other frame of the world
        bering = sightings_rule.plan(block(120, 340, 24, 40) + block(60, 220) + block(80, -20), LAND)     # with 35 N 115 E and 45 N 5 W
        self.assertEqual((bering['frame']['id'], bering['width']), ('world-pacific', 80))
        self.assertEqual(len(sightings_draw.places(bering, LAND)), len(bering['drawn']))
        # far in the south as well: the frame that shows Antarctica
        south = sightings_rule.plan(europe + america + block(-150, 0), LAND)
        self.assertEqual(south['frame']['id'], 'world-antarctica')
        # everywhere: the world, and the hexagons on its edge are drawn at both ends
        everywhere = sightings_rule.plan(block(-100, -360, 200, 720), LAND)
        self.assertEqual((everywhere['frame']['id'], everywhere['width']), ('world', 80))
        self.assertGreater(len(sightings_draw.places(everywhere, LAND)), len(everywhere['drawn']))
        # one continent alone: a frame of its own and finer hexagons
        alone = sightings_rule.plan(block(96, 4, 6, 6), LAND)
        self.assertLess(alone['frame']['box'][2], 600.0)
        self.assertEqual(alone['width'], 10)
        # three small groups on three continents: eight degrees a hexagon leaves too few of them, so no map
        small = sightings_rule.plan(block(96, 4, 6, 6) + block(80, -200, 6, 6) + block(-60, 280, 6, 6), LAND)
        self.assertEqual((small['map'], small['why'], small['width']), (False, 'few hexagons', 80))
        self.assertTrue(small['frame']['id'].startswith('world'))

    def test_the_box_is_the_narrowest_way_to_lay_the_hexagons_out_that_a_frame_holds(self):
        got, plans = plans_of_five()
        for card, plan in plans.items():
            for width in LADDER:
                grid = Grid(width)
                boxes = [grid.box(h) for h in sightings_rule.hexagons(got['rows'][card].squares(), grid, P)]
                ways = sightings_rule.layouts(boxes)
                first = sightings_rule.union(boxes)
                self.assertTrue(all(abs(a - b) < 1e-5 for a, b in zip(ways[0], first)), (card, width))
                self.assertEqual([w[2] - w[0] for w in ways], sorted(w[2] - w[0] for w in ways))
                frame, box = sightings_rule.frame_of(boxes, LAND.frames)
                if sightings_rule.frame_for(first, LAND.frames, or_none=True):
                    self.assertEqual((frame['id'], box), (sightings_rule.frame_for(first, LAND.frames)['id'], ways[0]))
        # two boxes at the two ends of the map are laid side by side; a third in the middle makes that way too wide
        a, b, c = (-1700.0, 0.0, -1600.0, 50.0), (1600.0, 0.0, 1700.0, 50.0), (-50.0, 0.0, 50.0, 50.0)
        self.assertEqual(sightings_rule.layouts([a, b])[0], (1600.0, 0.0, 2000.0, 50.0))
        self.assertEqual([w[0] for w in sightings_rule.layouts([a, b, c])], [-50.0, 1600.0, -1700.0])
        self.assertEqual(sightings_rule.frame_for(sightings_rule.layouts([a, b, c])[0], LAND.frames, or_none=True), None)
        self.assertEqual(sightings_rule.frame_of([a, b, c], LAND.frames)[0]['id'], 'world')

    def test_a_bird_on_both_shores_of_the_cut_is_drawn_in_one_piece(self):
        # the map is cut at 169 degrees west, between Chukotka and Alaska
        chukotka = [(128 + i, 344 + j, 30, 3) for i in range(10) for j in range(10)]     # 64 to 69 N, 172 to 177 E
        alaska = [(128 + i, -336 + j, 30, 3) for i in range(10) for j in range(5)]       # 64 to 69 N, 168 to 165.5 W
        plan = sightings_rule.plan(chukotka + alaska, LAND)
        self.assertTrue(plan['map'])
        fx, fy, fw, fh = plan['frame']['box']
        self.assertTrue(plan['frame']['crosses_the_cut'] and fw < 1800.0, plan['frame']['id'])
        xs = [x for _, x, y in sightings_draw.places(plan, LAND)]
        self.assertEqual(len(xs), len(plan['drawn']))
        self.assertTrue(all(fx <= x <= fx + fw for x in xs))
        self.assertLess(max(xs) - min(xs), 400.0, 'the two shores lie side by side, not at the two ends of the map')
        self.assertTrue(min(xs) < 1800.0 < max(xs))
        svg = sightings_draw.svg(plan, LAND, 'm', 'a map')
        self.assertEqual(re.findall(r'<use [^>]*>', svg), ['<use href="#m-b" x="3600"/>'], 'the base is shown a second time, a turn on')
        hexagons_in(svg, Grid(plan['width']))
        # and from the other side: the Aleutian islands, on both sides of the cut, in a frame of America
        aleutians = sightings_rule.plan([(104 + i, -350 + j, 30, 3) for i in range(6) for j in range(30)], LAND)
        self.assertTrue(aleutians['map'] and aleutians['frame']['crosses_the_cut'])
        self.assertLess(aleutians['frame']['box'][0], -1800.0)
        self.assertEqual(re.findall(r'<use [^>]*>', sightings_draw.svg(aleutians, LAND, 'm', 'a map')), ['<use href="#m-b" x="-3600"/>'])


# ---------------------------------------------------------------- the fallback

class TheFallback(unittest.TestCase):
    def test_too_few_hexagons_or_too_few_records_give_no_map(self):
        # the one number: a bird has a map of sightings from eight drawn hexagons on, and none with seven
        self.assertEqual((sightings_rule.MIN_HEXAGONS, sightings_rule.MIN_RECORDS), (8, 50))
        eight = sightings_rule.plan(row_of_hexagons(8, records=10), LAND)
        self.assertEqual((eight['map'], len(eight['drawn']), eight['records'], eight['width']), (True, 8, 80, 10))
        seven = sightings_rule.plan(row_of_hexagons(7, records=100), LAND)
        self.assertEqual((seven['map'], seven['why'], len(seven['drawn'])), (False, 'few hexagons', 7))
        thin = sightings_rule.plan(row_of_hexagons(8, records=6) + [(0, 38, 1, 1)], LAND)
        self.assertEqual((thin['map'], thin['why'], thin['records']), (False, 'few records', 49))
        just = sightings_rule.plan(row_of_hexagons(8, records=6) + [(0, 38, 2, 1)], LAND)
        self.assertEqual((just['map'], just['records']), (True, 50))
        one_year = sightings_rule.plan(row_of_hexagons(9, records=40, years=1), LAND)
        self.assertEqual((one_year['map'], one_year['why']), (False, 'nothing drawn'))
        self.assertEqual(sightings_rule.plan([], LAND)['why'], 'no lines')
        for why in ('no lines', 'nothing drawn', 'few hexagons', 'few records'):
            self.assertIn(why, sightings_rule.WHY)

    def test_the_made_up_bird_with_little_falls_back(self):
        got, plans = plans_of_five()
        self.assertEqual({card: plan['map'] for card, plan in plans.items()}, {2: True, 194: True, 435: True, 232: True, 357: False})
        self.assertEqual(plans[357]['why'], 'few hexagons')
        self.assertIn('keeps its map filled by named lands', sightings_words.fallback_words(plans[357]))


# ---------------------------------------------------------------- the reader

class TheReader(unittest.TestCase):
    def test_both_forms_of_the_file_give_the_same_squares(self):
        a, b = read(five('squares'), KEYS), read(five('cell'), KEYS)
        self.assertEqual((a['form'], b['form']), ('squares', 'cell'))
        self.assertEqual(a['lines'], b['lines'])
        self.assertEqual(sorted(a['rows']), sorted(b['rows']))
        for card in a['rows']:
            self.assertEqual(sorted(zip(*[getattr(a['rows'][card], n) for n in ('lat', 'lon', 'records', 'years', 'datasets')])),
                             sorted(zip(*[getattr(b['rows'][card], n) for n in ('lat', 'lon', 'records', 'years', 'datasets')])), card)
        self.assertGreater(a['lines'], 20000)

    def test_the_code_of_a_square(self):
        # every square of the world has one code, and the code gives the square back, in each reading
        for letters in ('from-origin', 'as-read'):
            for degrees in ('nearest-corner', 'lower-edge'):
                codes = set()
                for lat in range(-180, 180):
                    for lon in range(-360, 360, 7):
                        code = square_cell(lat, lon, letters, degrees)
                        codes.add(code)
                        self.assertEqual(cell_square(code, letters, degrees), (lat, lon), (code, letters, degrees))
                self.assertEqual(len(codes), 360 * len(range(-360, 360, 7)))
        # the quarter-degree squares of southern Africa, where the grid comes from: 33 S 18 E, letter C, is the
        # south-west quarter of that degree square (34 S to 33.5 S, 18 E to 18.5 E)
        self.assertEqual(cell_square('E018S33C'), (-68, 36))
        self.assertEqual(cell_square('S33E018C'), (-68, 36), 'latitude first is read as well')
        self.assertEqual(cell_square(' e018s33c '), (-68, 36))
        self.assertEqual(cell_square('E018S33C', letters='as-read'), (-68, 36), 'south of the equator and east of Greenwich the two layouts are one')
        # north and east: A is the quarter at the corner nearest the equator and Greenwich, or the north-west one
        self.assertEqual(cell_square('E010N52A'), (104, 20))
        self.assertEqual(cell_square('E010N52A', letters='as-read'), (105, 20))
        self.assertEqual(cell_square('E010N52D'), (105, 21))
        # zero degrees south or west: the square that begins at the equator, or at Greenwich
        self.assertEqual(cell_square('W000S00A'), (-1, -1))
        self.assertEqual(cell_square('W001S01A', degrees='lower-edge'), (-1, -1))
        for bad in ('E010N52', 'E010N52AB', 'X010N52A', 'E010E52A', '104', ''):
            self.assertRaises(ValueError, cell_square, bad)
        self.assertRaises(ValueError, cell_square, 'W000N10A', 'from-origin', 'lower-edge')

    def test_it_reads_tolerantly(self):
        want = [(76, -244, 12, 3, 2), (77, -244, 1, 1, 1)]

        def squares(path):
            r = read(path, KEYS)['rows'][2]
            return sorted(zip(r.lat, r.lon, r.records, r.years, r.datasets))
        plain = table(['2478133\tMelanerpes formicivorus\t76\t-244\t12\t3\t2', '2478133\tMelanerpes formicivorus\t77\t-244\t1\t1\t1'])
        self.assertEqual(squares(plain), want)
        # no header: the request's order
        self.assertEqual(squares(table(['2478133\tMelanerpes formicivorus\t76\t-244\t12\t3\t2', '2478133\tMelanerpes formicivorus\t77\t-244\t1\t1\t1'], header=None)), want)
        self.assertFalse(read(table(['2478133\tx\t76\t-244\t12\t3\t2'], header=None), KEYS)['header'])
        # the columns in another order and another case, more columns, quotes, numbers with a point, other line ends, a mark at the start
        odd = table(['"3"\t"12.0"\t"-244"\tCC0\t"Melanerpes formicivorus"\t2\t7.6E1\t2478133\r', '1\t1\t-244.0\tCC0\tMelanerpes formicivorus\t1\t77\t2478133\r', ''],
                    header='﻿YEARS\tRecords\tLON_CELL\tlicence\tSpecies\tDatasets\tLat_Cell\tSpeciesKey\r')
        self.assertEqual(squares(odd), want)
        got = read(odd, KEYS)
        self.assertEqual((got['not_read'], got['lines'], got['header']), (['licence'], 2, True))
        # the second form without a header
        self.assertEqual(squares(table(['2478133\tMelanerpes formicivorus\t%s\t12\t3\t2' % square_cell(76, -244),
                                        '2478133\tMelanerpes formicivorus\t%s\t1\t1\t1' % square_cell(77, -244)], header=None)), want)
        # a file without the columns of years and datasets is read, and says so
        bare = read(table(['2478133\t76\t-244\t12'], header='specieskey\tlat_cell\tlon_cell\trecords'), KEYS)
        self.assertEqual((bare['has_years'], bare['has_datasets'], bare['rows'][2].squares(False)), (False, False, [(76, -244, 12, None)]))
        # a zip: the table inside it, whatever its name, beside a file that is no table
        d = scratch()
        z = os.path.join(d, 'download.zip')
        with zipfile.ZipFile(z, 'w') as f:
            with open(plain, encoding='utf-8') as t:
                f.writestr('0001234-261206123456789.csv', t.read())
            f.writestr('citation.txt', 'a line')
        got = read(z, KEYS)
        self.assertEqual((got['table'], got['also_in_the_zip'], got['made_up']), ('0001234-261206123456789.csv', ['citation.txt'], False))
        self.assertEqual(squares(z), want)

    def test_a_broken_file_is_refused_with_a_plain_message(self):
        ok = '2478133\tMelanerpes formicivorus\t76\t-244\t12\t3\t2'
        cases = (
            ([ok, '2478133\tMelanerpes formicivorus\t76\t-243'], None, 'line 3 has 4 columns; 7 are needed'),
            ([ok, '2478133\tMelanerpes formicivorus\t76.5\t-243\t1\t1\t1'], None, "line 3: lat_cell is '76.5', which is not a whole number"),
            ([ok, '2478133\tMelanerpes formicivorus\t76\t-243\tmany\t1\t1'], None, "line 3: records is 'many', which is not a whole number"),
            ([ok, '2478133\tMelanerpes formicivorus\t76\t-243\t0\t1\t1'], None, 'line 3: records is 0; a line stands for at least one record'),
            ([ok, '2478133\tMelanerpes formicivorus\t76\t-243\t2\t3\t1'], None, 'line 3: years is 3 with 2 records'),
            ([ok, '2478133\tMelanerpes formicivorus\t76\t-243\t2\t1\t5'], None, 'line 3: datasets is 5 with 2 records'),
            ([ok, '2478133\tMelanerpes formicivorus\t181\t-243\t2\t1\t1'], None, 'line 3: the square lat_cell 181, lon_cell -243 lies outside the world'),
            ([ok, '2478133\tMelanerpes formicivorus\t76\t-361\t2\t1\t1'], None, 'line 3: the square lat_cell 76, lon_cell -361 lies outside the world'),
            ([ok, '2478133\tMelanerpes formicivorus\t76\t-244\t5\t1\t1'], None,
             'line 3: the square lat_cell 76, lon_cell -244 stands twice for the key 2478133 under the name Melanerpes formicivorus'),
            (['2478133\tx\t76\t-244\t12\t3\t2', '2478133\tx\t76\t-244\t5\t1\t1'], None, 'stands twice for the key 2478133 under the name x'),
            (['2478133\t\t76\t-244\t12\t3\t2', '2478133\t\t76\t-244\t5\t1\t1'], None, 'line 3: the square lat_cell 76, lon_cell -244 stands twice for the key 2478133'),
            (['\tMelanerpes formicivorus\t76\t-244\t12\t3\t2', '\tMelanerpes formicivorus\t76\t-244\t5\t1\t1'], None,
             'stands twice for the species Melanerpes formicivorus'),
            (['2478133\tMelanerpes formicivorus\t76\t-244\t12'], '', 'the first line is no header and has 5 columns'),
            ([ok], 'specieskey\tspecies\tlat_cell\tlon_cell\tyears\tdatasets\textra', 'the table has no column records'),
            (['2478133\tx\t76\t12\t3\t2'], 'specieskey\tspecies\tlat_cell\trecords\tyears\tdatasets', 'the table has neither lat_cell and lon_cell nor cell'),
            (['76\t-244\t12\t3\t2'], 'lat_cell\tlon_cell\trecords\tyears\tdatasets', 'neither the column specieskey nor the column species'),
            ([ok], 'specieskey\tspecies\tlat_cell\tlon_cell\trecords\trecords\tdatasets', 'the header names the column records twice'),
            (['2478133\tx\tE010N52\t12\t3\t2'], 'specieskey\tspecies\tcell\trecords\tyears\tdatasets', "line 2: the cell 'E010N52' names a whole degree square, not a half-degree square"),
            (['2478133\tx\tE010N52AB\t12\t3\t2'], 'specieskey\tspecies\tcell\trecords\tyears\tdatasets', "line 2: the cell 'E010N52AB' names a square finer than half a degree"),
            (['2478133\tx\t104|20\t12\t3\t2'], 'specieskey\tspecies\tcell\trecords\tyears\tdatasets', "line 2: the cell '104|20' is not a code of the grid"),
            ([], '', 'is empty'),
        )
        for lines, header, words in cases:
            path = table(lines) if header is None else table(lines, header=header or None)
            with self.assertRaises(Broken) as caught:
                read(path, KEYS)
            self.assertIn(words, str(caught.exception))
            self.assertNotIn('Traceback', str(caught.exception))
        # a zip with no table in it
        z = os.path.join(scratch(), 'download.zip')
        with zipfile.ZipFile(z, 'w') as f:
            f.writestr('metadata.xml', '<a/>')
        with self.assertRaises(Broken) as caught:
            read(z, KEYS)
        self.assertIn('the zip holds no table', str(caught.exception))
        # a file that is not there, a zip that did not come whole, a file packed another way
        with self.assertRaises(Broken) as caught:
            read(os.path.join(scratch(), 'download.zip'), KEYS)
        self.assertIn('there is no file download.zip', str(caught.exception))
        with open(five(), 'rb') as f:
            whole_zip = f.read()
        for cut, words in ((len(whole_zip) // 2, 'begins as a zip and cannot be opened as one: it may not have come whole'),):
            half = os.path.join(scratch(), 'download.zip')
            with open(half, 'wb') as f:
                f.write(whole_zip[:cut])
            with self.assertRaises(Broken) as caught:
                read(half, KEYS)
            self.assertIn(words, str(caught.exception))
        spoiled = os.path.join(scratch(), 'download.zip')            # whole in its frame, spoiled inside
        with open(spoiled, 'wb') as f:
            f.write(whole_zip[:60000] + bytes(4000) + whole_zip[64000:])
        with self.assertRaises(Broken) as caught:
            read(spoiled, KEYS)
        self.assertIn('the zip is damaged (the check sum of what it holds is not the one it states): it may not have come whole', str(caught.exception))
        packed = os.path.join(scratch(), 'download.tsv.gz')
        with open(packed, 'wb') as f:
            f.write(b'\x1f\x8b\x08\x00' + bytes(20))
        with self.assertRaises(Broken) as caught:
            read(packed, KEYS)
        self.assertIn('is packed with gzip', str(caught.exception))
        # and the command says the same sentence, writes nothing, and ends with 2
        out = os.path.join(scratch(), 'out')
        bad = table([ok, '2478133\tMelanerpes formicivorus\t76\t-244\t5\t1\t1'])
        run = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings.py'), bad, '--keys', KEYS, '--map', MAP, '--out', out],
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
        self.assertEqual(run.returncode, 2)
        self.assertEqual(run.stderr.strip(), 'sightings: the file was refused. line 3: the square lat_cell 76, lon_cell -244 stands twice '
                                             'for the key 2478133 under the name Melanerpes formicivorus')
        self.assertFalse(os.path.exists(out))

    def test_every_line_is_joined_to_a_card_or_counted(self):
        path = table([
            '2478133\tMelanerpes formicivorus\t76\t-244\t12\t3\t2',
            '2481798\tActitis macularius\t80\t-200\t5\t2\t1',                 # a card with two keys: the first
            '6098965\tActitis macularia\t80\t-200\t7\t4\t2',                  # the second, the same square
            '6098965\tActitis macularia\t81\t-200\t1\t1\t1',
            '2480520\tAstur gentilis\t100\t20\t4\t2\t1',                      # a card without a key, by one of its names
            '\tAccipiter gentilis\t100\t21\t6\t3\t1',                         # and without any key in the line
            '5555\tAvis ignota\t10\t10\t3\t1\t1',                             # a key and a name of no card
            '5555\tAvis ignota\t10\t11\t4\t1\t1',
            '2478133\tMelanerpes formicivorus\t180\t-244\t2\t1\t1',           # a record at the pole exactly
            '2478133\tMelanerpes formicivorus\t76\t360\t3\t2\t1',             # a record at 180 degrees east exactly,
            '2478133\tMelanerpes formicivorus\t76\t-360\t4\t1\t1',            # in a square that has a line of its own
        ])
        got = read(path, KEYS)
        self.assertEqual(got['lines'], 11)
        self.assertEqual(sorted(got['rows']), [2, 178, 227])
        self.assertEqual(sorted(got['rows'][227].squares()), [(80, -200, 12, 4), (81, -200, 1, 1)])
        self.assertEqual(got['merged'], {227: 1, 2: 1})
        self.assertEqual(sorted(got['rows'][178].squares()), [(100, 20, 4, 2), (100, 21, 6, 3)])
        # how each line found its card: by its name where the table of names has it, by its key alone where it has not
        self.assertEqual(got['joined'][178], {('Astur gentilis', '2480520'): [1, 4, 'name'], ('Accipiter gentilis', None): [1, 6, 'name']})
        self.assertEqual(got['joined'][227], {('Actitis macularius', '2481798'): [1, 5, 'name'], ('Actitis macularia', '6098965'): [2, 8, 'key']})
        self.assertEqual(got['joined'][2], {('Melanerpes formicivorus', '2478133'): [4, 21, 'name']})
        self.assertEqual(got['no_card'], {('5555', 'Avis ignota'): [2, 7]})
        self.assertEqual((got['apart'], got['key_of_another']), ({}, {}))
        self.assertEqual(got['key_forms'], {'code': 0, 'number': 10, 'none': 1})
        self.assertEqual(sorted(got['rows'][2].squares()), [(76, -360, 7, 2), (76, -244, 12, 3), (179, -244, 2, 1)])
        self.assertEqual(got['folded'], 2)
        # two lines on the edge for one square, and no other line of the bird: one square
        edge = read(table(['5229153\tAnarhynchus frontalis\t180\t360\t2\t1\t1', '5229153\tAnarhynchus frontalis\t180\t-360\t3\t2\t1',
                           '5229153\tAnarhynchus frontalis\t179\t360\t4\t3\t1']), KEYS)
        self.assertEqual((edge['rows'][357].squares(), edge['folded'], edge['merged']), ([(179, -360, 9, 3)], 3, {357: 2}))
        # the same line of the edge twice is refused like any other
        with self.assertRaises(Broken) as caught:
            read(table(['5229153\tAnarhynchus frontalis\t180\t10\t2\t1\t1', '5229153\tAnarhynchus frontalis\t180\t10\t3\t2\t1']), KEYS)
        self.assertIn('line 3: the square lat_cell 180, lon_cell 10 stands twice for the key 5229153 under the name Anarhynchus frontalis', str(caught.exception))
        self.assertEqual(len(got['cards']), 747)
        self.assertEqual(sum(len(c['keys']) for c in got['cards']), 746)
        self.assertEqual(sorted(c['card'] for c in got['cards'] if not c['keys']), [178, 399, 653])
        with open(path, 'rb') as f:
            self.assertEqual(got['sha256'], hashlib.sha256(f.read()).hexdigest())
        self.assertEqual(got['bytes'], os.path.getsize(path))

    def test_a_record_on_an_edge_of_the_world_is_read_in_both_forms(self):
        # four records of one bird: at the north pole, on 180 east, on 180 west, at the south pole
        first = read(table(['2478133\tx\t180\t20\t2\t1\t1', '2478133\tx\t20\t360\t3\t2\t1',
                            '2478133\tx\t20\t-360\t4\t1\t1', '2478133\tx\t-180\t20\t5\t3\t1']), KEYS)
        want = [(-180, 20, 5, 3), (20, -360, 7, 2), (179, 20, 2, 1)]
        self.assertEqual((sorted(first['rows'][2].squares()), first['folded']), (want, 2))
        # the same four as the codes name them: the square beyond the edge, nearest the pole and the meridian
        self.assertEqual((cell_square('E010N90A'), cell_square('E180N10A'), cell_square('W180N10A'), cell_square('E010S90A')),
                         ((180, 20), (20, 360), (20, -361), (-181, 20)))
        head = 'specieskey\tspecies\tcell\trecords\tyears\tdatasets'
        second = read(table(['2478133\tx\tE010N90A\t2\t1\t1', '2478133\tx\tE180N10A\t3\t2\t1',
                             '2478133\tx\tW180N10A\t4\t1\t1', '2478133\tx\tE010S90A\t5\t3\t1'], header=head), KEYS)
        self.assertEqual((sorted(second['rows'][2].squares()), second['folded']), (want, 4))
        # a square further out is no edge: it is refused, in both forms
        for line, form in (('2478133\tx\tW180N10B\t4\t1\t1', head), ('2478133\tx\tW181N10A\t4\t1\t1', head), ('2478133\tx\tE010S90C\t4\t1\t1', head),
                           ('2478133\tx\t20\t-361\t4\t1\t1', None), ('2478133\tx\t-181\t20\t4\t1\t1', None), ('2478133\tx\t181\t20\t4\t1\t1', None)):
            with self.assertRaises(Broken) as caught:
                read(table([line], header=form) if form else table([line]), KEYS)
            self.assertIn('lies outside the world', str(caught.exception), line)
        # with the other reading of the degrees a code names the square inside the edge, and nothing is folded
        other = read(table(['2478133\tx\tW180N10A\t4\t1\t1', '2478133\tx\tE010S90A\t5\t3\t1'], header=head), KEYS, degrees='lower-edge')
        self.assertEqual(other['folded'], 0)

    def test_of_two_tables_in_a_zip_the_larger_is_read(self):
        d = scratch()
        z = os.path.join(d, 'download.zip')
        with zipfile.ZipFile(z, 'w') as f:
            f.writestr('a-first-and-small.tsv', 'specieskey\tspecies\tlat_cell\tlon_cell\trecords\tyears\tdatasets\n2478133\tx\t1\t1\t1\t1\t1\n')
            f.writestr('counts.tsv', 'specieskey\tspecies\tlat_cell\tlon_cell\trecords\tyears\tdatasets\n'
                       + ''.join('2478133\tMelanerpes formicivorus\t76\t%d\t12\t3\t2\n' % b for b in range(-244, -234)))
            f.writestr('rights.txt', 'x' * 5000)
            f.writestr('metadata.xml', '<x>' + 'y' * 5000 + '</x>')
        got = read(z, KEYS)
        self.assertEqual((got['table'], got['lines']), ('counts.tsv', 10))
        self.assertEqual(got['also_in_the_zip'], ['a-first-and-small.tsv', 'rights.txt', 'metadata.xml'])

    def test_the_second_forms_codes_with_zero_degrees_are_counted_and_the_report_says_what_they_show(self):
        head = 'specieskey\tspecies\tcell\trecords\tyears\tdatasets'
        some = ['2478133\tx\t%s\t2\t1\t1' % code for code in ('W000N10A', 'E010S00B', 'E000N10A', 'E010N00A', 'E011N00A', 'E012N12A', 'W012S12A')]
        got = read(table(some, header=head), KEYS)
        self.assertEqual((got['cell']['zero_south_or_west'], got['cell']['zero_north_or_east'], got['cell']['degrees'], got['cell']['letters']),
                         (2, 3, 'nearest-corner', 'from-origin'))
        out = os.path.join(scratch(), 'out')
        self.assertEqual(run_the_command(table(some, name='made-up-codes.tsv', header=head), out).returncode, 0)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        self.assertIn('- Form: the second (a code of the grid in the column `cell`).', report)
        self.assertIn('- Lines whose code has zero degrees south or west: 2. Lines with zero degrees north or east: 3.', report)
        self.assertIn('the file agrees with that reading', report)
        self.assertNotIn('Look at this', report)
        # many lines just north and east of the two lines and none just south or west: the other reading may be the file's
        north = ['2478133\tx\tE%03dN00A\t2\t1\t1' % k for k in range(120)]
        out = os.path.join(scratch(), 'out')
        self.assertEqual(run_the_command(table(north, name='made-up-codes.tsv', header=head), out).returncode, 0)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        self.assertIn('- Lines whose code has zero degrees south or west: 0. Lines with zero degrees north or east: 120.', report)
        self.assertIn('**Look at this.**', report)
        self.assertIn('`--cell-degrees lower-edge`', report)

    def test_slips_of_a_file_and_of_the_command_end_in_a_plain_sentence(self):
        ok = '2478133\tMelanerpes formicivorus\t76\t-244\t12\t3\t2'
        # a count no square can hold
        with self.assertRaises(Broken) as caught:
            read(table([ok, '2478133\tx\t77\t-244\t10000000000000000000\t3\t2']), KEYS)
        self.assertEqual(str(caught.exception), 'line 3: records is 10000000000000000000; no square holds so many')
        # a header and no line
        with self.assertRaises(Broken) as caught:
            read(table([]), KEYS)
        self.assertEqual(str(caught.exception), 'the table counts.tsv holds no line of counts after its header')
        # a table in UTF-16
        path = os.path.join(scratch(), 'counts.tsv')
        with open(path, 'w', encoding='utf-16') as f:
            f.write('specieskey\tspecies\tlat_cell\tlon_cell\trecords\tyears\tdatasets\n' + ok + '\n')
        with self.assertRaises(Broken) as caught:
            read(path, KEYS)
        self.assertIn('is not written in UTF-8 (it looks like UTF-16)', str(caught.exception))
        # a table divided by commas whose name of a species holds a comma, in quotes: read
        commas = table(['2478133,"Melanerpes formicivorus (Swainson, 1827)",76,-244,12,3,2', '5555,"Avis ignota, of no card",10,10,3,1,1'],
                       header='specieskey,species,lat_cell,lon_cell,records,years,datasets')
        got = read(commas, KEYS)
        self.assertEqual((got['rows'][2].squares(), got['no_card']), ([(76, -244, 12, 3)], {('5555', 'Avis ignota, of no card'): [1, 3]}))
        # the command: none of these, and no slip of its own options, ends in a trace
        for file, more, said in ((table([ok, '2478133\tx\t77\t-244\t10000000000000000000\t3\t2']), (), 'no square holds so many'),
                                 (table([]), (), 'holds no line of counts'),
                                 (path, (), 'is not written in UTF-8'),
                                 (five(), ('--cards', 'abc'), '--cards takes the numbers of cards divided by commas, or "all"; it was given "abc"'),
                                 (five(), ('--cards', '2,9999'), 'There is no card 9999 in the table of keys')):
            out = os.path.join(scratch(), 'out')
            ran = run_the_command(file, out, *more)
            self.assertEqual(ran.returncode, 2, said)
            self.assertIn(said, ran.stderr)
            self.assertNotIn('Traceback', ran.stderr)
            self.assertFalse(os.path.exists(out), said)

    def test_a_made_up_file_says_so(self):
        self.assertTrue(read(five(), KEYS)['made_up'])
        self.assertFalse(read(table(['2478133\tx\t76\t-244\t12\t3\t2']), KEYS)['made_up'])
        self.assertTrue(read(table(['2478133\tx\t76\t-244\t12\t3\t2'], name='Made_Up-counts.tsv'), KEYS)['made_up'])
        # the zip's comment alone is enough, under any name
        d = scratch()
        z = os.path.join(d, 'download.zip')
        with zipfile.ZipFile(z, 'w') as f:
            f.comment = made_up.COMMENT
            f.writestr('table.tsv', '2478133\tx\t76\t-244\t12\t3\t2\n')
        self.assertTrue(read(z, KEYS)['made_up'])


# ---------------------------------------------------------------- the picture

def a_small_file(name):
    """A bird with a map (a block of 64 squares and one far single record), a bird with one square, and three
    lines of a key that belongs to no card."""
    lines = ['2478133\tMelanerpes formicivorus\t%d\t%d\t10\t2\t1' % (a, b) for a in range(72, 80) for b in range(-244, -236)]
    lines += ['2478133\tMelanerpes formicivorus\t20\t100\t1\t1\t1', '5229153\tAnarhynchus frontalis\t-88\t340\t4\t2\t1']
    lines += ['98000000\tAvis ignota\t%d\t7\t10\t1\t1' % a for a in (1, 2, 3)]
    return table(lines, name=name)


def run_the_command(file, out, *more):
    return subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings.py'), file, '--keys', KEYS, '--map', MAP, '--out', out] + list(more),
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)


def a_download():
    """The made-up counts under a name that does not say so, as a download would come: for the tests of what a
    map from a download is and is not. (Still made up; nothing is drawn from it outside these tests.)"""
    if 'download' not in _made:
        path = os.path.join(scratch(), 'counts.tsv')
        with zipfile.ZipFile(five()) as z, open(path, 'wb') as f:
            f.write(z.read(made_up.TABLE))
        _made['download'] = path
    return _made['download']


class TheReport(unittest.TestCase):
    def test_the_command_reports_what_the_file_holds(self):
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(a_small_file('made-up-small.tsv'), out, '--cards', '2,357,3')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        self.assertEqual(sorted(os.listdir(out)), ['REPORT.md', 'acorn-woodpecker.html', 'acorn-woodpecker.json', 'acorn-woodpecker.svg',
                                                   'birds.tsv', 'joined.tsv', 'no-card.tsv', 'seen.css'])
        # birds.tsv: a line for each of the 747 cards, and what became of it
        with open(os.path.join(out, 'birds.tsv'), encoding='utf-8') as f:
            rows = [l.rstrip('\n').split('\t') for l in f]
        self.assertEqual(tuple(rows[0]), sightings.BIRDS_COLUMNS)
        self.assertEqual(len(rows), 748)
        self.assertTrue(all(len(r) == len(rows[0]) for r in rows))
        birds = {int(r[0]): dict(zip(rows[0], r)) for r in rows[1:]}
        outcomes = {}
        for b in birds.values():
            outcomes[b['outcome']] = outcomes.get(b['outcome'], 0) + 1
        self.assertEqual(outcomes, {'map': 1, 'falls back': 1, 'no lines': 745})
        w = birds[2]
        self.assertEqual((w['name'], w['squares'], w['records'], w['joined_by'], w['outcome'], w['why'], w['hexagon_width'], w['records_drawn'],
                          w['hexagons_left_out'], w['records_left_out'], w['hexagons_beyond'], w['far_groups_hexagons']),
                         ('Acorn Woodpecker', '65', '641', 'name', 'map', '', '10', '640', '1', '1', '0', ''))
        self.assertEqual(int(w['hexagons_drawn']), len(sightings_rule.plan([(a, b, 10, 2) for a in range(72, 80) for b in range(-244, -236)], LAND)['drawn']))
        b = birds[357]
        self.assertEqual((b['name'], b['squares'], b['records'], b['outcome'], b['why'], b['frame'], b['hexagons_drawn'], b['records_drawn']),
                         ('Wrybill', '1', '4', 'falls back', 'few hexagons', sightings_rule.plan([(-88, 340, 4, 2)], LAND)['frame']['id'], '1', '4'))
        self.assertEqual([birds[3][k] for k in ('name', 'squares', 'records', 'outcome', 'frame', 'hexagons_drawn')], ['American Avocet', '0', '0', 'no lines', '', ''])
        # every line of both tables says that its numbers are made up
        self.assertEqual({r[-1] for r in rows[1:]}, {'made-up counts, not data'})
        with open(os.path.join(out, 'no-card.tsv'), encoding='utf-8') as f:
            self.assertEqual(f.read(), 'specieskey\tspecies\tlines\trecords\tcounts\n98000000\tAvis ignota\t3\t30\tmade-up counts, not data\n')
        # joined.tsv: the name and the key every card's lines came under
        with open(os.path.join(out, 'joined.tsv'), encoding='utf-8') as f:
            self.assertEqual(f.read(), '\t'.join(sightings.JOINED_COLUMNS) + '\n'
                             '2\tAcorn Woodpecker\tMelanerpes formicivorus\tcard\t2478133\tname\t65\t641\tmade-up counts, not data\n'
                             '357\tWrybill\tAnarhynchus frontalis\tcard\t5229153\tname\t1\t4\tmade-up counts, not data\n')
        # REPORT.md
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        for said in ('**Made-up counts, not data.**',
                     '- Table: `made-up-small.tsv`, 69 lines after a header.',
                     '- Form: the first (lat_cell and lon_cell).',
                     '- Cards in the table of keys: 747. With lines in the file: 2. Without: 745.',
                     '- What stands in the column `specieskey`: a code on 0 lines, a whole number on 69 lines, nothing on 0 lines.',
                     '- Different names in the column `species`: 3. Lines without a name: 0.',
                     '- Lines joined to a card by their name (`species`, through the table of names): 66. By their key alone (a number of the '
                     'table of keys; the name is no card\'s, or the table has no column `species`): 0, for 0 cards.',
                     '- Cards found under another name than their own: none.',
                     '- Names that came under two keys: none.',
                     '- Cards whose lines came under two names: none.',
                     '- Lines that belong to no card (their name is no card\'s, and their key is no number of the table of keys): 3, '
                     'under 1 pair of a key and a name (`no-card.tsv`).',
                     '- Birds that would get a map of sightings: 1. Birds with lines that fall back to their filled map: 1.',
                     '  - fewer than 8 hexagons are drawn: 1.',
                     '- Records in hexagons that the rule leaves out: 1 of 645 (0.16%).',
                     '### Birds that fall back (1)',
                     '| 357 | Wrybill | fewer than 8 hexagons are drawn | 1 | 4 |',
                     '### Birds whose map a small far group decides (0)',
                     '- Card 357, Wrybill: no map. Only 1 hexagon would be drawn; a map needs 8.',
                     '- Card 3, American Avocet: no map. The file has no line for this bird.'):
            self.assertIn(said, report)
        self.assertIn(sightings_read.sha256_of(a_small_file('made-up-small.tsv')), report)
        # the same counts under a name that does not say "made-up": the tables say so too
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(a_small_file('counts.tsv'), out, '--cards', '2', '--date', '7 December 2026', '--doi', '10.15468/dl.abc123', '--licence', 'CC0 1.0')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        for name in ('birds.tsv', 'joined.tsv', 'no-card.tsv', 'REPORT.md'):
            with open(os.path.join(out, name), encoding='utf-8') as f:
                text = f.read()
            self.assertNotIn('ade-up', text, name)
            if name != 'REPORT.md':
                self.assertEqual({l.split('\t')[-1] for l in text.splitlines()[1:]}, {'download'}, name)


class TheLand(unittest.TestCase):
    def test_a_shape_that_lies_over_the_maps_cut_is_met_on_both_sides(self):
        import sightings_land
        half, over, told = LAND.period / 2.0, 0, 0
        for pid, (name, rings, box) in sorted(LAND.paths.items()):
            # the part of the shape beyond the map's own 3,600 units: west of its western edge, or east of its eastern
            for lo, hi, turn, west in ((box[0], -half, LAND.period, True), (half, box[2], -LAND.period, False)):
                if hi - lo < 0.2:
                    continue
                # the sides of the shape that a line from a point of that part, away from the map, can cross
                sides = [(p, q) for ring, rb in rings if rb[0] < hi and rb[2] > lo
                         for p, q in zip(ring, ring[1:] + ring[:1]) if (min(p[0], q[0]) < hi if west else max(p[0], q[0]) > lo)]
                y0, y1 = min(min(p[1], q[1]) for p, q in sides), max(max(p[1], q[1]) for p, q in sides)
                steps_x, steps_y = max(2, int((hi - lo) / 0.21)), max(2, min(900, int((y1 - y0) / 0.37)))
                for i in range(steps_x):
                    for j in range(steps_y):
                        x, y = lo + (i + 0.5) * (hi - lo) / steps_x, y0 + (j + 0.5) * (y1 - y0) / steps_y
                        crossed = 0                      # inside the shape: an odd number of its sides is crossed
                        for (xa, ya), (xb, yb) in sides:
                            if (ya > y) != (yb > y):
                                at = xa + (y - ya) * (xb - xa) / (yb - ya)
                                crossed += (at < x) if west else (at > x)
                        if crossed % 2:
                            over += 1
                            # the point as the map names it, a turn on: it lies in the shape
                            self.assertTrue(LAND._inside(pid, x + turn, y), (pid, x, y))
                            there = sum(1 for ring, rb in rings if rb[0] <= x + turn <= rb[2] and rb[1] <= y <= rb[3]
                                        and sightings_land._in_ring(ring, x + turn, y))
                            told += not there % 2        # and in the shape as it is drawn there it does not
        self.assertGreater(over, 50, 'points of shapes beyond the cut were asked')
        self.assertGreater(told, 10, 'and some of them lie in the shape only by the turn')


class ThePicture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = os.path.join(scratch(), 'out')
        cls.ran = run_the_command(five(), cls.out)
        cls.svgs = {}
        for name in sorted(os.listdir(cls.out)):
            if name.endswith('.svg'):
                with open(os.path.join(cls.out, name), encoding='utf-8') as f:
                    cls.svgs[name[:-4]] = f.read()

    def test_the_command_draws_the_four_maps_and_no_fifth(self):
        self.assertEqual(self.ran.returncode, 0, self.ran.stderr)
        self.assertEqual(sorted(self.svgs), ['acorn-woodpecker', 'red-crossbill', 'sri-lanka-frogmouth', 'swainsons-hawk'])
        self.assertEqual(sorted(os.listdir(self.out)), sorted(
            ['REPORT.md', 'birds.tsv', 'joined.tsv', 'no-card.tsv', 'seen.css'] + [b + e for b in self.svgs for e in ('.svg', '.html', '.json')]))
        with open(os.path.join(self.out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        self.assertIn('Card 357, Wrybill: no map. Only 3 hexagons would be drawn; a map needs 8.', report)
        self.assertIn('**Made-up counts, not data.**', report)
        self.assertIn('With lines in the file: 5. Without: 742.', report)
        self.assertIn(sightings_read.sha256_of(five()), report)

    def test_a_second_run_leaves_nothing_of_the_first_in_the_folder(self):
        out = os.path.join(scratch(), 'out')
        self.assertEqual(run_the_command(five(), out).returncode, 0)
        first = sorted(os.listdir(out))
        self.assertEqual(len([n for n in first if n.endswith(('.svg', '.html', '.json'))]), 12)
        # a file in which no bird gets a map, into the same folder: no piece of the first run is left beside its report
        ran = run_the_command(table(['2478133\tMelanerpes formicivorus\t76\t-244\t12\t3\t2'], name='made-up-one-line.tsv'), out)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        self.assertEqual(sorted(os.listdir(out)), ['REPORT.md', 'birds.tsv', 'joined.tsv', 'no-card.tsv', 'seen.css'])
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            self.assertIn('- Card 2, Acorn Woodpecker: no map.', f.read())
        # and a download without its credit (no map is drawn) takes the pieces of an earlier run away too
        self.assertEqual(run_the_command(five(), out).returncode, 0)
        self.assertEqual(sorted(os.listdir(out)), first)
        self.assertEqual(run_the_command(a_download(), out).returncode, 3)
        self.assertEqual(sorted(os.listdir(out)), ['REPORT.md', 'birds.tsv', 'joined.tsv', 'no-card.tsv'])
        # a folder that holds anything else is refused, and nothing in it is touched
        self.assertEqual(run_the_command(five(), out).returncode, 0)
        for name, what in (('notes.txt', 'a note'), ('other.json', '{"slug": "other"}'), ('stray.svg', '<svg/>')):
            with open(os.path.join(out, name), 'w', encoding='utf-8') as f:
                f.write(what)
            before = {n: os.path.getmtime(os.path.join(out, n)) for n in os.listdir(out)}
            ran = run_the_command(table(['2478133\tMelanerpes formicivorus\t76\t-244\t12\t3\t2'], name='made-up-one-line.tsv'), out)
            self.assertEqual(ran.returncode, 2, name)
            self.assertIn('holds what this command did not write (%s): give it a folder of its own' % name, ran.stderr)
            self.assertEqual({n: os.path.getmtime(os.path.join(out, n)) for n in os.listdir(out)}, before)
            os.remove(os.path.join(out, name))
        ran = run_the_command(five(), os.path.join(out, 'REPORT.md'))
        self.assertEqual(ran.returncode, 2)
        self.assertNotIn('Traceback', ran.stderr)

    def test_two_neighbouring_hexagons_stay_two(self):
        got, plans = plans_of_five()
        for name, svg in sorted(self.svgs.items()):
            width = int(re.search(r'data-hexagon="(\d+)"', svg).group(1))
            rest = svg.replace(LAND.base, '')
            seen = 0
            for d in re.findall(r'<path class="s[1-5]" d="([^"]*)"/>', rest):
                for m in _HEX.finditer(d):
                    steps = [float(v) for v in m.group(3).split()]
                    xs, x = [0.0], 0.0
                    for i in range(5):
                        x += steps[2 * i]
                        xs.append(x)
                    drawn = max(xs) - min(xs)                    # how wide the hexagon is drawn
                    self.assertLess(abs(drawn - 0.92 * width), 0.03, name)
                    self.assertGreaterEqual(width - drawn, 0.05 * width, 'a gap of the ground between two neighbours')
                    seen += 1
            self.assertGreater(seen, 10)
        self.assertNotIn('stroke', re.sub(r'\.rm-b \.coast path\{[^}]*\}', '', sightings_draw.STYLE))

    def test_the_picture_and_the_piece_can_be_made_again_from_the_birds_json_alone(self):
        for name in self.svgs:
            with open(os.path.join(self.out, name + '.json'), encoding='utf-8') as f:
                numbers = json.load(f)
            with open(os.path.join(self.out, name + '.html'), encoding='utf-8') as f:
                piece = f.read()
            self.assertEqual(sightings.again(numbers, LAND), (self.svgs[name], piece), name)
            self.assertEqual(numbers['file_sha256'], sightings_read.sha256_of(five()))
            self.assertEqual(sum(n for _, _, n in numbers['drawn']), numbers['records'])
            self.assertEqual(len(numbers['drawn']), numbers['hexagons'])

    def test_two_runs_give_the_same_bytes(self):
        # the made-up file
        again = os.path.join(scratch(), 'made-up-counts-five-squares.zip')
        with contextlib.redirect_stdout(io.StringIO()):
            made_up.main(['five', again, '--keys', KEYS, '--map', MAP, '--lists', MADE_UP_LISTS])
        with open(five(), 'rb') as a, open(again, 'rb') as b:
            self.assertEqual(a.read(), b.read())
        other = os.path.join(scratch(), 'made-up-counts-other-seed.zip')
        with contextlib.redirect_stdout(io.StringIO()):
            made_up.main(['five', other, '--keys', KEYS, '--map', MAP, '--lists', MADE_UP_LISTS, '--seed', '7'])
        with open(five(), 'rb') as a, open(other, 'rb') as b:
            self.assertNotEqual(a.read(), b.read(), 'another seed gives another file')
        # everything the command writes
        second = os.path.join(scratch(), 'out')
        self.assertEqual(run_the_command(five(), second).returncode, 0)
        self.assertEqual(sorted(os.listdir(second)), sorted(os.listdir(self.out)))
        for name in os.listdir(self.out):
            with open(os.path.join(self.out, name), 'rb') as a, open(os.path.join(second, name), 'rb') as b:
                self.assertEqual(a.read(), b.read(), name)
        # and from the lines in another order
        with zipfile.ZipFile(five()) as z:
            lines = z.read(made_up.TABLE).decode('utf-8').splitlines()
        turned = table(sorted(lines[1:]), name='made-up-counts-sorted.tsv', header=lines[0])
        third = os.path.join(scratch(), 'out')
        self.assertEqual(run_the_command(turned, third).returncode, 0)
        for name in self.svgs:
            with open(os.path.join(third, name + '.svg'), 'rb') as a, open(os.path.join(self.out, name + '.svg'), 'rb') as b:
                self.assertEqual(a.read(), b.read(), name)

    def test_the_picture_holds_the_base_and_hexagons_and_nothing_else(self):
        got, plans = plans_of_five()
        slugs = {sightings.slug_of(c['name']): c['card'] for c in got['cards']}
        for name, svg in self.svgs.items():
            plan = plans[slugs[name]]
            self.assertEqual(svg.count(LAND.base), 1, 'the base stands in the picture once, byte for byte')
            rest = svg.replace(LAND.base, '')
            self.assertNotIn('<!--', rest)
            tags = re.findall(r'<([a-zA-Z]+)', rest)
            self.assertEqual(sorted(set(tags) - {'rect', 'text'}), ['g', 'path', 'style', 'svg', 'title'] + (['use'] if 'use' in tags else []))
            self.assertNotIn('<image', rest)
            self.assertNotIn('href="http', rest)
            self.assertNotIn('url(', rest)
            # every path outside the base is hexagons of the grid, each a drawn hexagon in the shade of its records
            grid = Grid(plan['width'])
            self.assertEqual(int(re.search(r'data-hexagon="(\d+)"', svg).group(1)), plan['width'])
            drawn = hexagons_in(svg, grid)
            self.assertEqual({(c, r) for _, c, r, _ in drawn}, set(plan['drawn']))
            for cls, c, r, turn in drawn:
                self.assertEqual(cls, 's%d' % (sightings_rule.step_of(plan['drawn'][(c, r)][0]) + 1))
            self.assertEqual(len(drawn), len(sightings_draw.places(plan, LAND)))
            self.assertEqual(len(re.findall(r'<path', rest)), len({cls for cls, _, _, _ in drawn}), 'one path for each step that is drawn')
            # a path has a class and a shape and nothing more: no stroke, no style of its own
            for attributes in re.findall(r'<path([^>]*)/>', rest):
                self.assertTrue(re.fullmatch(r' class="s[1-5]" d="[-0-9. Mlz]+"', attributes), attributes[:80])
            # the only line of the picture is the coast
            style = re.search(r'<style>(.*?)</style>', rest).group(1)
            self.assertEqual(style, sightings_draw.STYLE)
            stroked = [sel for sel, body in re.findall(r'([^{}]+)\{([^{}]*)\}', style) if 'stroke' in body]
            self.assertEqual(stroked, ['.rm-b .coast path'])
            for use in re.findall(r'<use [^>]*>', rest):
                self.assertTrue(re.fullmatch(r'<use href="#map-%s-seen-b" x="-?3600"/>' % name, use), use)
            # the frame
            self.assertEqual(re.search(r'data-frame="([^"]+)"', svg).group(1), plan['frame']['id'])
            box = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]
            self.assertEqual(box, [round(v, 1) for v in plan['frame']['box']])

    def test_a_map_from_made_up_counts_says_so_inside_the_picture(self):
        for name, svg in self.svgs.items():
            rest = svg.replace(LAND.base, '')
            self.assertEqual(re.findall(r'<text[^>]*>([^<]*)</text>', rest), ['Made-up counts, not data'], name)
            self.assertEqual(rest.count('<rect'), 1)
            self.assertIn('drawn from made-up counts, not data', re.search(r'<title[^>]*>([^<]*)</title>', rest).group(1))
            box = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]
            x, y, w, h = (float(v) for v in re.search(r'<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"', rest).groups())
            self.assertTrue(box[0] <= x and x + w <= box[0] + box[2] + 0.2 and box[1] <= y and y + h <= box[1] + box[3] + 0.2)
            size = float(re.search(r'font-size="([^"]+)"', rest).group(1))
            self.assertGreaterEqual(size * PHONE_MAP / box[2], 11.0, 'the words can be read on a phone')
            with open(os.path.join(self.out, name + '.html'), encoding='utf-8') as f:
                block = f.read()
            self.assertIn('<span data-label>Recorded sightings since 2000</span> <span data-seen="made-up">(made-up counts, not data)</span>', block)
            self.assertIn('&lt;date of the download&gt;', block)

    def test_a_map_from_a_download_carries_its_credit_and_no_mark(self):
        out = os.path.join(scratch(), 'out')
        run = run_the_command(a_download(), out)
        self.assertEqual(run.returncode, 3)
        self.assertIn('no map was drawn. A map from a download carries its credit', run.stderr)
        self.assertEqual(sorted(os.listdir(out)), ['REPORT.md', 'birds.tsv', 'joined.tsv', 'no-card.tsv'])
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            self.assertNotIn('ade-up', f.read())
        out = os.path.join(scratch(), 'out')
        run = run_the_command(a_download(), out, '--date', '7 December 2026', '--doi', '10.15468/dl.abc123', '--licence', 'CC BY 4.0', '--cards', '2,435')
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertEqual(sorted(n for n in os.listdir(out) if n.endswith('.svg')), ['acorn-woodpecker.svg', 'sri-lanka-frogmouth.svg'])
        for name in ('acorn-woodpecker', 'sri-lanka-frogmouth'):
            with open(os.path.join(out, name + '.svg'), encoding='utf-8') as f:
                svg = f.read()
            rest = svg.replace(LAND.base, '')
            self.assertEqual(sorted(set(re.findall(r'<([a-zA-Z]+)', rest)) - {'use'}), ['g', 'path', 'style', 'svg', 'title'])
            self.assertNotIn('ade-up', rest)
            self.assertEqual(svg.replace('<g class="stamp">', ''), svg)
            # but for the mark it is the picture the made-up file gave
            marked = re.sub(r'<g class="stamp">.*?</g>\n', '', self.svgs[name]).replace(', drawn from made-up counts, not data', '')
            self.assertEqual(svg, marked)
            with open(os.path.join(out, name + '.html'), encoding='utf-8') as f:
                block = f.read()
            self.assertIn('<span data-seen="credit">Sightings: GBIF.org (7 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123. '
                          'Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/legalcode).</span> '
                          '<span data-label>This site uses the counts for no commercial purpose.</span> '
                          '<span data-label>Counted by half-degree square.</span> <span data-label>Coast: Natural Earth, public domain.</span>', block)
            # the request counts eBird's records, so no map says anything of eBird
            self.assertNotIn('eBird', block)
            # every text of the piece stands in an element that says what it is
            words_outside = re.sub(r'<svg.*?</svg>', '', block, flags=re.S)
            words_outside = re.sub(r'<(span|p)\b[^>]*\sdata-(label|seen)(="[^"]*")?[^>]*>[^<]*</\1>', '', words_outside)
            self.assertEqual(re.sub(r'<[^>]*>|\s', '', words_outside), '')
            self.assertNotIn('&lt;', block.replace('<!--base--><!--/base-->', ''))
            self.assertNotIn('ade-up', block)
            self.assertIn('<!--base--><!--/base-->', block)
            self.assertNotIn(LAND.base, block)


# ---------------------------------------------------------------- the download's own record

KEY = '0001234-261208123456789'
META = {'key': KEY, 'doi': '10.15468/dl.abc123', 'license': 'http://creativecommons.org/licenses/by-nc/4.0/legalcode',
        'created': '2026-12-08T10:15:30.123+00:00', 'status': 'SUCCEEDED', 'totalRecords': 2468013, 'numberDatasets': 1357,
        'request': {'format': 'SQL_TSV_ZIP', 'sql': 'SELECT specieskey, species, FLOOR(decimallatitude * 2) AS lat_cell FROM occurrence '
                                                    'WHERE license IN (\'CC0_1_0\', \'CC_BY_4_0\', \'CC_BY_NC_4_0\') AND "year" >= 2000'}}


def a_gbif_download(meta=META, key=KEY, zipped=True):
    """(the file of counts, its record) in a folder of their own, named as a download's two files are. The counts
    are the made-up ones under a name that does not say so (a_download); `meta` is the record, None for no record."""
    d = scratch()
    counts = os.path.join(d, 'gbif-%s.zip' % key)
    if zipped:
        with zipfile.ZipFile(counts, 'w', zipfile.ZIP_DEFLATED) as z:
            z.write(a_download(), '%s.csv' % key)
    else:
        counts = os.path.join(d, 'gbif-%s.tsv' % key)
        shutil.copyfile(a_download(), counts)
    record = None
    if meta is not None:
        record = os.path.join(d, 'gbif-%s.meta.json' % key)
        with open(record, 'w', encoding='utf-8') as f:
            json.dump(meta, f)
    return counts, record


class TheDownload(unittest.TestCase):
    def test_the_credit_is_read_from_the_downloads_own_record(self):
        counts, record = a_gbif_download()
        d = sightings_download.read_meta(record, counts)
        self.assertEqual((d['key'], d['doi'], d['date'], d['licence'], d['licence_address']),
                         (KEY, '10.15468/dl.abc123', '08 December 2026', 'CC BY-NC 4.0', 'http://creativecommons.org/licenses/by-nc/4.0/legalcode'))
        self.assertEqual(sightings_download.citation(d['date'], d['doi']),
                         'GBIF.org (08 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123')
        # the day is the one the time names, whatever its hour and however the time ends
        for created, day in (('2026-12-08T23:59:59.999+00:00', '08 December 2026'), ('2026-01-31T00:00:00.000+0000', '31 January 2026'),
                             ('2027-02-01', '01 February 2027'), ('2026-12-08 10:15', '08 December 2026')):
            self.assertEqual(sightings_download.day_of(created), day)
        for created in ('8 December 2026', '2026-13-01T00:00:00', '2026-02-30T00:00:00', '', None, 20261208):
            self.assertIsNone(sightings_download.day_of(created), created)
        # a licence is known by its address however it is written, and printed as the record writes it
        for address, name in (('http://creativecommons.org/licenses/by-nc/4.0/legalcode', 'CC BY-NC 4.0'),
                              ('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'),
                              ('http://creativecommons.org/publicdomain/zero/1.0/legalcode', 'CC0 1.0'),
                              ('HTTPS://WWW.creativecommons.org/licenses/by/4.0/legalcode.en', 'CC BY 4.0')):
            self.assertEqual(sightings_download.licence_of(address), (name, address))
        # the command, with the record found beside the file of counts: no option names the download
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(counts, out, '--cards', '2')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        with open(os.path.join(out, 'acorn-woodpecker.html'), encoding='utf-8') as f:
            block = f.read()
        self.assertIn('<span data-seen="credit">Sightings: GBIF.org (08 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123. '
                      'Licence: CC BY-NC 4.0 (http://creativecommons.org/licenses/by-nc/4.0/legalcode).</span> '
                      '<span data-label>This site uses the counts for no commercial purpose.</span>', block)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        for line in ('## The download', '- Read from the download\'s own record. Key: `%s`. Created: 2026-12-08T10:15:30.123+00:00.' % KEY,
                     '- Citation: GBIF.org (08 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123',
                     '- Licence: CC BY-NC 4.0 (http://creativecommons.org/licenses/by-nc/4.0/legalcode).',
                     '- The record says: `totalRecords` 2468013, `numberDatasets` 1357.',
                     '- The request does not leave eBird\'s dataset out: eBird\'s records are counted, and no map says otherwise.',
                     '- The request counts from the year 2000 on, as the maps\' heading says.',
                     '- Licences the request names: `CC0_1_0`, `CC_BY_4_0`, `CC_BY_NC_4_0`.'):
            self.assertIn(line + '\n', report)
        # given by --meta, from another folder, it is the same; a table that is no zip is taken as well
        tsv, record_of_tsv = a_gbif_download(zipped=False)
        elsewhere = os.path.join(scratch(), 'gbif-%s.meta.json' % KEY)
        os.replace(record_of_tsv, elsewhere)
        out2 = os.path.join(scratch(), 'out')
        ran = run_the_command(tsv, out2, '--cards', '2', '--meta', elsewhere)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        with open(os.path.join(out2, 'acorn-woodpecker.html'), encoding='utf-8') as f:
            self.assertEqual(f.read(), block)

    def stopped(self, meta, said, key=KEY, more=()):
        """The command stops with one plain sentence that holds `said`, and writes nothing."""
        counts, record = a_gbif_download(meta, key)
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(counts, out, '--cards', '2', *more)
        self.assertEqual(ran.returncode, 2, (said, ran.stderr))
        self.assertEqual(ran.stderr.count('\n'), 1, ran.stderr)
        self.assertTrue(ran.stderr.startswith('sightings: nothing was written. '), ran.stderr)
        self.assertIn(said, ran.stderr)
        self.assertNotIn('Traceback', ran.stderr)
        self.assertFalse(os.path.exists(out), said)

    def test_a_key_the_credit_needs_is_missed_in_one_plain_sentence(self):
        self.assertEqual(sightings_download.NEEDED, ('key', 'doi', 'license', 'created', 'status'))
        for key in sightings_download.NEEDED:
            self.stopped({k: v for k, v in META.items() if k != key}, 'has no `%s`: a map\'s credit cannot be written without it.' % key)
            self.stopped(dict(META, **{key: ''}), 'has no `%s`' % key)
            self.stopped(dict(META, **{key: 7}), 'has 7 as its `%s`, which is no text.' % key)
        # what a credit does not need may be missing: the two numbers. The request may not: the next test but two
        counts, record = a_gbif_download({k: META[k] for k in sightings_download.NEEDED + ('request',)})
        d = sightings_download.read_meta(record, counts)
        self.assertEqual((d['total_records'], d['datasets']), (None, None))
        self.assertEqual(len(d['request']), 3)
        # a file that is no record at all
        counts, record = a_gbif_download()
        for text in ('', '[1, 2]', '{"key": '):
            with open(record, 'w', encoding='utf-8') as f:
                f.write(text)
            with self.assertRaises(Broken) as stop:
                sightings_download.read_meta(record, counts)
            self.assertIn('could not be read as the file GBIF answers with', str(stop.exception))
        # a doi that is none, and a time that names no day
        self.stopped(dict(META, doi='dl.abc123'), 'has "dl.abc123" as its `doi`, which is no DOI.')
        self.stopped(dict(META, created='8 December 2026'), 'says it was `created` "8 December 2026", which is no time that begins with a day.')
        # a doi written as an address is the same doi
        counts, record = a_gbif_download(dict(META, doi='https://doi.org/10.15468/dl.abc123'))
        self.assertEqual(sightings_download.read_meta(record, counts)['doi'], '10.15468/dl.abc123')

    def test_a_licence_it_has_no_name_for_stops_it(self):
        self.assertEqual([name for name, _ in sightings_download.LICENCES], ['CC0 1.0', 'CC BY 4.0', 'CC BY-NC 4.0'])
        for address in ('http://creativecommons.org/licenses/by-nc-sa/4.0/legalcode', 'http://creativecommons.org/licenses/by/3.0/legalcode',
                        'CC_BY_NC_4_0', 'unspecified', 'http://creativecommons.org/licenses/by-nc/4.0/legalcode/more'):
            self.stopped(dict(META, license=address),
                         'states the licence %s, which is none this tool has a name for (it knows CC0 1.0, CC BY 4.0, CC BY-NC 4.0).' % json.dumps(address))

    def test_the_record_has_to_be_the_zips_own(self):
        other = '0009999-261208123456789'
        self.stopped(dict(META, key=other), 'says its `key` is %s, and the file gbif-%s.zip is named for the download %s: they are not one download.'
                     % (other, KEY, KEY))
        # a file of counts that is not named for a download cannot be told to be the record's
        counts, record = a_gbif_download()
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(a_download(), out, '--cards', '2', '--meta', record)
        self.assertEqual(ran.returncode, 2, ran.stderr)
        self.assertIn('The file of counts (counts.tsv) is not named gbif-<key>.zip', ran.stderr)
        self.assertFalse(os.path.exists(out))

    def test_only_a_finished_download_is_read(self):
        # the word of a finished download is one constant, and the sentence prints what the record holds
        self.assertEqual(sightings_download.FINISHED, 'SUCCEEDED')
        for status in ('RUNNING', 'PREPARING', 'FAILED', 'succeeded', 'FILE_ERASED'):
            self.stopped(dict(META, status=status), 'says its `status` is "%s", not SUCCEEDED: only a finished download is read.' % status)

    def test_the_request_is_held_to_what_the_maps_say(self):
        ebird = " AND datasetkey <> '4fa7b334-ce0d-4e88-aaae-2e0c138d049e'"
        without = dict(META, request={'sql': META['request']['sql'] + ebird})
        # a request that leaves eBird out, under maps that would count it: stopped; with --without-ebird the maps say so
        self.stopped(without, 'holds a request that leaves eBird\'s dataset out')
        counts, record = a_gbif_download(without)
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(counts, out, '--cards', '2', '--without-ebird')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        with open(os.path.join(out, 'acorn-woodpecker.html'), encoding='utf-8') as f:
            self.assertIn('<span data-label>eBird’s records are not counted.</span>', f.read())
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            self.assertIn('- The request leaves eBird\'s dataset out, and the maps say so.\n', f.read())
        # and the other way round
        self.stopped(META, 'holds a request that does not leave eBird\'s dataset out, and --without-ebird', more=('--without-ebird',))
        # the heading says "since 2000"
        for sql in (META['request']['sql'].replace('"year" >= 2000', '"year" >= 1990'), META['request']['sql'].replace(' AND "year" >= 2000', '')):
            self.stopped(dict(META, request={'sql': sql}), 'does not say `"year" >= 2000`, and every map\'s heading says "since 2000".')
        self.assertEqual(sightings_download.SINCE, sightings_words.SINCE)
        # however the service writes the request back
        for sql in ('select * from occurrence where year >= 2000', 'SELECT 1 WHERE "YEAR">=2000 AND x'):
            self.assertEqual(len(sightings_download.held_to(sql, True)), 3)

    def test_a_record_has_to_hold_its_request(self):
        # two sentences of every map rest on the request: a record without it stops the command, and says the other door
        for request in (None, {}, {'format': 'SQL_TSV_ZIP'}, {'sql': '  '}, {'sql': 7}, 'SELECT 1 WHERE "year" >= 2000'):
            meta = {k: v for k, v in META.items() if k != 'request'}
            if request is not None:
                meta['request'] = request
            self.stopped(meta, 'does not hold the request (`request.sql`), so the maps\' heading ("since 2000") and what they say of eBird\'s '
                               'records cannot be held to it: a run without the record states the download with --date, --doi and --licence.')

    def test_ebirds_dataset_is_left_out_where_the_request_says_so_and_by_no_other_mention(self):
        sql, key = META['request']['sql'], sightings_download.EBIRD
        other = '50c9509d-22c7-4a22-a47d-8c48425ef4a7'
        for form in (" AND datasetkey <> '%s'", " AND datasetkey != '%s'", ' AND "datasetkey"<>\'%s\'', " AND NOT datasetkey = '%s'",
                     " AND NOT (datasetkey = '%s')", " AND datasetkey NOT IN ('%s')", " AND datasetkey NOT IN ('" + other + "', '%s')"):
            for written in (key, key.upper()):
                self.assertEqual(sightings_download.held_to(sql + form % written, False)[0],
                                 'The request leaves eBird\'s dataset out, and the maps say so.', form)
                with self.assertRaises(Broken, msg=form) as stop:
                    sightings_download.held_to(sql + form % written, True)
                self.assertIn('holds a request that leaves eBird\'s dataset out', str(stop.exception))
        # another dataset left out says nothing of eBird's
        self.assertIn('does not leave eBird\'s dataset out', sightings_download.held_to(sql + " AND datasetkey <> '%s'" % other, True)[0])
        # a request for eBird's records alone names the dataset too. No mention but the forms above is read as
        # leaving it out, whatever the maps would say: the command stops
        for form in (" AND datasetkey = '%s'", " AND datasetkey IN ('%s')", " AND datasetkey <> '%s' OR datasetkey = '%s'", ' -- %s',
                     " AND datasetkey NOT IN ('%s', '%s')"):
            for counted in (True, False):
                with self.assertRaises(Broken, msg=form) as stop:
                    sightings_download.held_to(sql + form.replace('%s', key), counted)
                self.assertIn('names eBird\'s dataset (%s) in a way that is not read as leaving it out' % key, str(stop.exception))
        alone = dict(META, request={'sql': sql + " AND datasetkey = '%s'" % key})
        self.stopped(alone, 'in a way that is not read as leaving it out')
        self.stopped(alone, 'in a way that is not read as leaving it out', more=('--without-ebird',))

    def test_the_three_options_do_without_the_record_and_never_beside_it(self):
        counts, record = a_gbif_download()
        out = os.path.join(scratch(), 'out')
        for more, said in ((('--doi', '10.15468/dl.other'), 'leave out --doi.'),
                           (('--date', '1 January 2027', '--licence', 'CC0 1.0'), 'leave out --date, --licence.')):
            ran = run_the_command(counts, out, '--cards', '2', '--meta', record, *more)
            self.assertEqual(ran.returncode, 2, ran.stderr)
            self.assertIn('The date, the DOI and the licence are read from the download\'s own record (gbif-%s.meta.json): %s' % (KEY, said), ran.stderr)
            self.assertFalse(os.path.exists(out))
        # the three options name a download without its record: also where a record lies beside the file
        ran = run_the_command(counts, out, '--cards', '2', '--date', '9 December 2026', '--doi', 'https://doi.org/10.15468/dl.other', '--licence', 'cc0 1.0')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        with open(os.path.join(out, 'acorn-woodpecker.json'), encoding='utf-8') as f:
            numbers = json.load(f)
        self.assertEqual((numbers['doi'], numbers['date'], numbers['licence'], numbers['licence_address']),
                         ('10.15468/dl.other', '9 December 2026', 'CC0 1.0', 'http://creativecommons.org/publicdomain/zero/1.0/legalcode'))
        # a licence that is none of the three, and a DOI that is none
        for more, said in ((('--date', 'x', '--doi', '10.15468/dl.abc123', '--licence', 'CC BY-SA 4.0'),
                            '--licence takes the name of a licence the download can state (CC0 1.0, CC BY 4.0, CC BY-NC 4.0); it was given "CC BY-SA 4.0".'),
                           (('--date', 'x', '--doi', 'abc123', '--licence', 'CC0 1.0'), '--doi takes a DOI such as 10.15468/dl.abc123; it was given "abc123".')):
            out = os.path.join(scratch(), 'out')
            ran = run_the_command(a_download(), out, '--cards', '2', *more)
            self.assertEqual(ran.returncode, 2, ran.stderr)
            self.assertIn(said, ran.stderr)
            self.assertFalse(os.path.exists(out))

    def test_a_birds_record_keeps_what_its_map_rests_on(self):
        counts, record = a_gbif_download()
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(counts, out, '--cards', '2,435')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        by_card = {c['card']: c for c in sightings_read.read_keys(KEYS)[0]}
        for slug, card in (('acorn-woodpecker', 2), ('sri-lanka-frogmouth', 435)):
            with open(os.path.join(out, slug + '.json'), encoding='utf-8') as f:
                numbers = json.load(f)
            # the download by its DOI, its date and its licence; the file of counts by its SHA-256; the bird by the keys
            # the file gave for its lines, as text, and by the names they came under
            self.assertEqual((numbers['doi'], numbers['date'], numbers['licence'], numbers['licence_address']),
                             ('10.15468/dl.abc123', '08 December 2026', 'CC BY-NC 4.0', 'http://creativecommons.org/licenses/by-nc/4.0/legalcode'))
            self.assertEqual(numbers['file_sha256'], sightings_read.sha256_of(counts))
            self.assertEqual(numbers['keys'], [str(k) for k in by_card[card]['keys']])
            self.assertEqual(numbers['names'], [by_card[card]['scientific']])
            self.assertTrue(all(k not in numbers for k in ('also', 'lines_from', 'filed_under')))        # one file, and no name of a region
            self.assertIs(numbers['made_up'], False)
            self.assertIn('https://doi.org/%s' % numbers['doi'], numbers['words']['credit'])
            self.assertIn('Licence: %s (%s).' % (numbers['licence'], numbers['licence_address']), numbers['words']['credit'])
        # a map from made-up counts names no download
        with open(os.path.join(TheDownload.made_up_out(), 'acorn-woodpecker.json'), encoding='utf-8') as f:
            numbers = json.load(f)
        self.assertEqual((numbers['made_up'], numbers['doi'], numbers['date'], numbers['licence']), (True, None, None, None))

    def test_a_record_names_no_download_by_its_key_and_no_file_by_its_name(self):
        # a download as GBIF gives it out: the file of counts and the download's own record are named after its key
        counts, record = a_gbif_download()
        self.assertIn(KEY, os.path.basename(counts))
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(counts, out, '--cards', '2,435')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        # the report stays with whoever made the run, and says the key
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            self.assertIn('Key: `%s`' % KEY, f.read())
        # what a run hands to the way in does not: not a bird's record, not its picture, not its piece
        self.never_in(out, ('acorn-woodpecker', 'sri-lanka-frogmouth'), (KEY, os.path.basename(counts), os.path.basename(record), os.path.dirname(counts)))
        # nor where the lines came from two files read as one: neither download's key, neither file's name
        first, second = a_download_of(made('codes'), KEY, '10.15468/dl.abc123', META['license']), \
            a_download_of(made('follow-up'), '0005678-261209123456789', '10.15468/dl.xyz789', 'http://creativecommons.org/licenses/by/4.0/legalcode')
        out = os.path.join(scratch(), 'out')
        ran = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings.py'), first, second, '--keys', KEYS, '--map', MAP, '--out', out,
                              '--cards', '2,95,201'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        records = self.never_in(out, ('acorn-woodpecker', 'coopers-hawk', 'red-cockaded-woodpecker'),
                                (KEY, '0005678-261209123456789', os.path.basename(first), os.path.basename(second), os.path.dirname(first), os.path.dirname(second)))
        for numbers in records:
            self.assertEqual([sorted(further) for further in numbers['also']], [['date', 'doi', 'file_sha256', 'licence', 'licence_address']])

    def never_in(self, out, slugs, never):
        """The birds' records of a run, each held with its picture and its piece to holding none of these texts."""
        records = []
        for slug in slugs:
            for ext in ('.json', '.svg', '.html'):
                with open(os.path.join(out, slug + ext), encoding='utf-8') as f:
                    text = f.read()
                for words in never:
                    self.assertNotIn(words, text, '%s%s' % (slug, ext))
                if ext == '.json':
                    records.append(json.loads(text))
            self.assertFalse([field for field in records[-1] if 'key' in field and field != 'keys' or 'file' in field and field != 'file_sha256'], slug)
        return records

    @staticmethod
    def made_up_out():
        if 'made-up-out' not in _made:
            out = os.path.join(scratch(), 'out')
            ran = run_the_command(five(), out, '--cards', '2')
            assert ran.returncode == 0, ran.stderr
            _made['made-up-out'] = out
        return _made['made-up-out']


class TheViews(unittest.TestCase):
    def test_the_command_counts_which_views_the_birds_get(self):
        # an index of the site's pages with three of the five birds and one bird the file has no line for
        index = os.path.join(scratch(), 'index.json')
        with open(index, 'w', encoding='utf-8') as f:
            json.dump({'birds': {'Melanerpes formicivorus': 'acorn-woodpecker', 'Loxia curvirostra': 'red-crossbill',
                                 'Anarhynchus frontalis': 'wrybill', 'Recurvirostra americana': 'american-avocet'}}, f)
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(five(), out, '--cards', 'all', '--index', index)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        # two have the part and a map; two the part and no map (the Wrybill falls back, the Avocet has no line);
        # two a map and no part (the Frogmouth and the Hawk are not in this index); the other 741 neither
        self.assertIn('sightings: of 747 cards: both views, Sightings first: 2; Range only: 2; Sightings alone: 2; neither: 741\n', ran.stdout)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        self.assertIn('## The views on the site\n\nA bird that has the part "The bird" has a map filled by named lands there (the view "Range"); '
                      'a bird with a map of sightings has the view "Sightings". Of the 747 cards:\n\n'
                      '| What the page shows | Birds |\n|---|---|\n| both views, Sightings first | 2 |\n| Range only | 2 |\n'
                      '| Sightings alone | 2 |\n| neither | 741 |\n', report)
        # every card is in one of the four
        cards = sightings_read.read_keys(KEYS)[0]
        got, plans = plans_of_five()
        self.assertEqual(sum(k for _, k in sightings.views(cards, plans, {})), len(cards))
        self.assertEqual(sightings.views(cards, plans, {}), [('both views, Sightings first', 0), ('Range only', 0), ('Sightings alone', 4), ('neither', 743)])
        # without the index the report says that it did not count, and the command prints no such line
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(five(), out, '--cards', '2')
        self.assertNotIn('of 747 cards', ran.stdout)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            self.assertIn('## The views on the site\n\nNot counted: without `--index`', f.read())


# ---------------------------------------------------------------- the words

class TheWords(unittest.TestCase):
    def test_the_line_says_what_the_map_is_and_is_not(self):
        got, plans = plans_of_five()
        squares = got['rows'][2].squares()
        w = sightings_words.words(plans[2], LAND, squares, made_up=True)
        self.assertEqual(w['heading'], 'Recorded sightings since 2000 (made-up counts, not data)')
        self.assertEqual(w['line'], 'This map shows where the bird has been reported since 2000. It is not a range map: empty land can '
                                    'simply mean that nobody reported a sighting there. The darker a hexagon, the more records it holds.')
        self.assertEqual(w['legend'], ['1 to 9', '10 to 99', '100 to 999', '1,000 to 9,999', '10,000 or more'])
        self.assertEqual(w['legend_title'], 'Records in a hexagon')
        self.assertIn('A hexagon is drawn when one place in it has reports from at least two different years, or when it touches a hexagon '
                      'that is drawn. So a single report far from all others does not show.', w['rule'])
        self.assertNotIn('stray', w['rule'] + sightings_words.RULE_WITHOUT_YEARS)
        self.assertIn('Left out here: %d records in %d hexagons.' % (plans[2]['records_left_out'], len(plans[2]['left_out'])), w['rule'])
        # the request counts eBird's records: a map says nothing of eBird, but for a download that left them out
        self.assertNotIn('eBird', json.dumps(w, ensure_ascii=False))
        self.assertIn('eBird’s records are not counted.', sightings_words.words(plans[2], LAND, squares, ebird_included=False)['rule'])
        self.assertIn('GBIF.org (<date of the download>) GBIF Occurrence Download https://doi.org/<DOI>. Licence: <the licence the download states>.', w['credit'])
        real = sightings_words.words(plans[2], LAND, squares, download={
            'date': '08 December 2026', 'doi': '10.15468/dl.abc123', 'licence': 'CC BY-NC 4.0',
            'licence_address': 'http://creativecommons.org/licenses/by-nc/4.0/legalcode'})
        # the citation as GBIF asks for it, the licence as the download states it, and that the use is not commercial
        self.assertEqual(real['credit'], 'Sightings: GBIF.org (08 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123. '
                                         'Licence: CC BY-NC 4.0 (http://creativecommons.org/licenses/by-nc/4.0/legalcode). '
                                         'This site uses the counts for no commercial purpose. '
                                         'Counted by half-degree square. Coast: Natural Earth, public domain.')
        self.assertEqual(real['parts']['credit'][:2], [
            ('credit', 'Sightings: GBIF.org (08 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123. '
                       'Licence: CC BY-NC 4.0 (http://creativecommons.org/licenses/by-nc/4.0/legalcode).'),
            ('label', 'This site uses the counts for no commercial purpose.')])
        self.assertEqual((real['heading'], real['stamp']), ('Recorded sightings since 2000', None))
        for text in real.values():
            self.assertNotIn('ade-up', json.dumps(text))
        # each piece of text says what it is: the same under every map, or this map's own
        self.assertEqual([kind for kind, _ in w['parts']['rule']], ['label', 'left-out', 'hexagon'])
        self.assertEqual([kind for kind, _ in sightings_words.words(plans[2], LAND, squares, ebird_included=False)['parts']['rule']],
                         ['label', 'left-out', 'hexagon', 'label'])
        self.assertEqual([kind for kind, _ in w['parts']['heading']], ['label', 'made-up'])
        self.assertEqual([kind for kind, _ in real['parts']['credit']], ['credit', 'label', 'label', 'label'])
        for name in ('heading', 'line', 'rule', 'credit'):
            self.assertEqual(' '.join(text for _, text in w['parts'][name]), w[name])

    def test_the_text_for_a_screen_reader_names_where_the_records_are(self):
        # all records of a made bird lie in California but for a few in Nevada, some just off the coast, and a
        # single one in Utah that is not drawn
        squares = [(72 + i, -244 + j, 50, 3) for i in range(8) for j in range(4)]                 # 36 to 40 N, 122 to 120 W
        squares += [(78, -234, 5, 2), (78, -233, 5, 2)]                                           # 39 N, 117 W
        squares += [(74, -248, 60, 2)]                                                            # 37 N, 124 W: the Pacific
        squares += [(78, -224, 1, 1)]                                                             # 39 N, 112 W
        plan = sightings_rule.plan(squares, LAND)
        self.assertTrue(plan['map'])
        self.assertEqual((plan['records'], plan['records_left_out']), (1670, 1))
        where = sightings_words.where(plan, LAND, squares)
        self.assertEqual([name for name, n in where['countries']], ['United States of America'])
        self.assertEqual(where['states_of'], 'United States of America')
        self.assertEqual(where['states'], [('California', 1600), ('Nevada', 10)])
        self.assertEqual((where['sea'], where['records']), (60, 1670))
        alt = sightings_words.words(plan, LAND, squares)['alt']
        self.assertTrue(alt.startswith('Map of recorded sightings since 2000. %d hexagons hold 1,670 records. '
                                       'Most records lie in the United States of America (96%%). In the United States of America most lie in California and Nevada. '
                                       '4%% lie at sea or on small islands the map does not name. The darker a hexagon, the more records it holds. '
                                       'Not drawn: 1 record in 1 hexagon. The picture shows: ' % len(plan['drawn'])), alt)
        self.assertTrue(alt.endswith(sightings_words.frame_edges(plan['frame']) + '.'))
        # the sentence on the sea says what is known and no more: records in the middle of an ocean are not "off a coast"
        ocean = [(a, b, 9, 2) for a in range(-20, -8) for b in range(-280, -260)]                 # 10 to 4 S, 140 to 130 W
        far_out = sightings_rule.plan(ocean, LAND)
        self.assertTrue(far_out['map'])
        self.assertEqual(sightings_words.where_words(far_out, LAND, ocean), '100% lie at sea or on small islands the map does not name.')
        self.assertNotIn('coast', sightings_words.where_words(far_out, LAND, ocean) + sightings_words.where_words(plan, LAND, squares))
        # an area's name in the middle of a sentence
        for name, said in (('United States of America', 'the United States of America'), ('United Kingdom', 'the United Kingdom'),
                           ('Netherlands', 'the Netherlands'), ("People's Republic of China", "the People's Republic of China"),
                           ('The Bahamas', 'the Bahamas'), ('Solomon Islands', 'the Solomon Islands'), ('Canada', 'Canada'), ('Mexico', 'Mexico'),
                           ('Christmas Island', 'Christmas Island'), ('Rhode Island', 'Rhode Island'), ('California', 'California'),
                           ('South Georgia and the South Sandwich Islands', 'South Georgia and the South Sandwich Islands')):
            self.assertEqual(sightings_words.in_words(name), said)
        self.assertIn('United States of America', {a['name'] for a in LAND.areas.values()})
        # a square is counted where its own middle lies, not where its hexagon's does: with hexagons six degrees
        # wide over the border at 49 degrees north, each of the two countries gets its own records
        border = [(96 + i, -220 + j, 10, 2) for i in range(2) for j in range(12)]                 # 48 to 49 N, 110 to 104 W
        border += [(98 + i, -220 + j, 10, 2) for i in range(2) for j in range(12)]                # 49 to 50 N
        wide = {'width': 60, 'drawn': sightings_rule.hexagons(border, Grid(60), P), 'records': 480, 'left_out': {}, 'records_left_out': 0}
        both = {Grid(60).of_point(*P.square_middle(a, b)) for a, b, _, _ in border[:24]} & {Grid(60).of_point(*P.square_middle(a, b)) for a, b, _, _ in border[24:]}
        self.assertTrue(both, 'a hexagon holds squares on both sides of the border')
        self.assertEqual(dict(sightings_words.where(wide, LAND, border)['countries']), {'United States of America': 240, 'Canada': 240})
        # the table of squares says what the base says of each square's middle
        rng = random.Random(5)
        for _ in range(3000):
            a, b = int(rng.random() * 360) - 180, int(rng.random() * 720) - 360
            self.assertEqual(LAND.area_of_square(a, b), LAND.area_at(*P.square_middle(a, b)), (a, b))
        # the middle of a hexagon is asked of the base: a state where the base has states, the country elsewhere, None on the sea
        self.assertEqual(LAND.area_at(*P.square_middle(76, -244)), 'US-CA')
        self.assertEqual(LAND.area_at(*P.square_middle(14, 161)), 'LKA')
        self.assertEqual(LAND.area_at(*P.square_middle(97, 4)), 'su-FXX')
        self.assertIsNone(LAND.area_at(*P.square_middle(60, -80)))
        self.assertEqual((LAND.country_of('US-CA'), LAND.country_of('LKA')), ('USA', 'LKA'))

    def test_how_wide_a_hexagon_is_on_the_ground(self):
        got, plans = plans_of_five()
        self.assertEqual(sightings_words.hexagon_km(plans[435]), 110)        # one degree wide near the equator
        # two degrees wide in the middle of Sweden (62 N) and of Iceland (65 N): a degree of longitude is short there
        self.assertEqual(sightings_words.hexagon_km({'width': 20, 'frame': LAND.frames['SWE']}), 100)
        self.assertEqual(sightings_words.hexagon_km({'width': 20, 'frame': LAND.frames['ISL']}), 94)
        for card in (2, 194, 232):
            ll = plans[card]['frame']['lonlat']
            km = plans[card]['width'] / 10.0 * 111.32 * math.cos(math.radians((ll['north'] + ll['south']) / 2.0))
            self.assertLess(abs(sightings_words.hexagon_km(plans[card]) - km), km * 0.05)


# ---------------------------------------------------------------- the piece of a page

class ThePieceOfAPage(unittest.TestCase):
    def test_it_is_made_of_what_the_sites_pages_are_made_of(self):
        if not os.path.exists(os.path.join(CHECK, 'check.py')) or not os.path.exists(os.path.join(PAGES, 'acorn-woodpecker.json')):
            self.skipTest('check.py or the pages\' files are not at hand (BIRD_PAGE_CHECK, BIRD_PAGE_DATA)')
        sys.path.insert(0, CHECK)
        sys.path.insert(0, os.path.join(HERE, 'sample'))
        import check
        import page_copy
        got, plans = plans_of_five()
        download = {'date': '7 December 2026', 'doi': '10.15468/dl.abc123', 'licence': 'CC BY 4.0'}
        for card, slug in ((2, 'acorn-woodpecker'), (194, 'red-crossbill'), (435, 'sri-lanka-frogmouth'), (232, 'swainsons-hawk')):
            squares = got['rows'][card].squares()
            piece = sightings_draw.block(plans[card], LAND, slug, sightings_words.words(plans[card], LAND, squares, download=download))
            # by itself: nothing the site's gate refuses
            self.assertEqual(check.markup_problems(piece, ''), [], slug)
            # and inside the bird's own part, under its map: nothing more than the part has without it (no id twice)
            with open(os.path.join(PAGES, slug + '.json'), encoding='utf-8') as f:
                doc = json.load(f)
            at = page_copy.place_of_the_piece(doc['part'])
            self.assertEqual(doc['part'][at:at + 4], '<div')
            self.assertEqual(check.markup_problems(doc['part'][:at] + piece + doc['part'][at:], doc['boxes']),
                             check.markup_problems(doc['part'], doc['boxes']), slug)
            self.assertEqual((doc['part'][:at] + piece + doc['part'][at:]).count('<!--base--><!--/base-->'), 2)
            # a piece drawn from made-up counts does not pass: its band is of two elements no page is made of
            made = sightings_draw.block(plans[card], LAND, slug, sightings_words.words(plans[card], LAND, squares, made_up=True))
            refused = check.markup_problems(made, '')
            self.assertIn('an element the pages are not made of: <rect>', refused)
            self.assertIn('an element the pages are not made of: <text>', refused)


# ---------------------------------------------------------------- the names of a bird's files

# The pages of the site that are not named as slug_of names a bird's files. The build that makes the pages has a
# rule of its own for a page's name: it makes a hyphen of a letter with a mark, where slug_of leaves the letter
# without its mark. A page keeps the name the site gives it, and names_of lets that name win, so the bird's map
# is named as its page is. Each entry is the page's name and the name slug_of gives. An entry that the site's
# index no longer bears out fails, so that it goes on the day the two rules are one.
NAMED_BY_ITS_PAGE = {'Callaeas wilsoni': ('north-island-k-kako', 'north-island-kokako'),
                     'Mareca sibilatrix': ('chilo-wigeon', 'chiloe-wigeon')}


def named_by_the_pages_build(bird):
    """The name the pages' build gives a bird's page: an apostrophe goes, and a hyphen stands for every run of what
    is no plain small letter and no figure, a letter with a mark among them ("North Island Kōkako": north-island-k-kako)."""
    return re.sub(r'[^a-z0-9]+', '-', re.sub(r"[’']", '', bird.lower())).strip('-')


class TheNames(unittest.TestCase):
    def test_a_birds_files_are_named_as_the_sites_pages_are(self):
        for bird, name in (("Swainson's Hawk", 'swainsons-hawk'), ('Sprague’s Pipit', 'spragues-pipit'), ('Kākāpō', 'kakapo'), ('Tūī', 'tui'),
                           ('Chiloé Wigeon', 'chiloe-wigeon'), ('Ka\u0304ka\u0304po\u0304', 'kakapo'), ('Black-necked Stilt', 'black-necked-stilt')):
            self.assertEqual(sightings.slug_of(bird), name)
        cards = sightings_read.read_keys(KEYS)[0]
        names = sightings.names_of(cards)
        self.assertEqual(len(names), len(cards))
        self.assertEqual(len(set(names.values())), len(cards))                   # no two cards share a name
        for c in cards:
            self.assertRegex(names[c['card']], r'^[a-z0-9]+(-[a-z0-9]+)*$', c['name'])
            # no letter of the bird's name is lost: the name has as many letters and figures as the bird's name has
            self.assertEqual(sum(ch.isalnum() for ch in names[c['card']]), sum(ch.isalnum() for ch in c['name']), c['name'])
        index = os.path.join(PAGES, 'index.json')
        if not os.path.isfile(index):
            self.skipTest('the rule itself holds; the index of the site\'s pages is not at hand to compare (BIRD_PAGE_DATA)')
        site = sightings.names_of_the_site(index)
        self.assertGreaterEqual(len(site), 20)
        by_scientific = {c['scientific']: c for c in cards}
        with_the_site = sightings.names_of(cards, site)
        for scientific, name in site.items():                                   # every page the site has is named by the same rule,
            ruled = names[by_scientific[scientific]['card']]
            if scientific in NAMED_BY_ITS_PAGE:                                 # but for the pages named above, each still as it says
                self.assertEqual((name, ruled), NAMED_BY_ITS_PAGE[scientific], scientific)
            else:
                self.assertEqual(ruled, name, scientific)
            self.assertEqual(with_the_site[by_scientific[scientific]['card']], name, scientific)   # and the page's name is the map's
            self.assertTrue(os.path.isfile(os.path.join(PAGES, name + '.json')), name)
        self.assertEqual(sorted(set(NAMED_BY_ITS_PAGE) - set(site)), [])        # an entry is of a page the site has
        for scientific, (name, ruled) in NAMED_BY_ITS_PAGE.items():             # and of a name that the pages' rule gives and this one does not
            self.assertNotEqual(name, ruled, scientific)
            self.assertEqual(named_by_the_pages_build(by_scientific[scientific]['name']), name, scientific)

    def test_the_sites_own_name_for_a_page_wins_and_is_read_as_a_name_only(self):
        folder = scratch()
        made = []

        def index(what):
            path = os.path.join(folder, 'index-%d.json' % len(made))
            made.append(path)
            with open(path, 'w', encoding='utf-8') as f:
                f.write(what if isinstance(what, str) else json.dumps({'about': 'for a test', 'birds': what}))
            return path

        out = os.path.join(folder, 'out')
        ran = run_the_command(five(), out, '--cards', '2,232', '--index', index({'Melanerpes formicivorus': 'woodpecker-of-the-acorns'}))
        self.assertEqual(ran.returncode, 0, ran.stderr)
        self.assertEqual(sorted(n for n in os.listdir(out) if n.endswith('.svg')), ['swainsons-hawk.svg', 'woodpecker-of-the-acorns.svg'])
        with open(os.path.join(out, 'woodpecker-of-the-acorns.html'), encoding='utf-8') as f:
            piece = f.read()
        self.assertIn('id="seen-woodpecker-of-the-acorns"', piece)
        self.assertIn('href="#map-woodpecker-of-the-acorns-seen-b"', piece)
        self.assertNotIn('acorn-woodpecker', piece)
        with open(os.path.join(out, 'woodpecker-of-the-acorns.json'), encoding='utf-8') as f:
            self.assertEqual(json.load(f)['slug'], 'woodpecker-of-the-acorns')
        # what an index says is a name and nothing else: anything that is not one is refused, and nothing is written
        for k, bad in enumerate(('../acorn', 'a/b', 'Acorn Woodpecker', 'acorn woodpecker', '-acorn', '', 'x"><b>', 7, None, ['acorn'])):
            out = os.path.join(folder, 'bad-%d' % k)
            ran = run_the_command(five(), out, '--index', index({'Melanerpes formicivorus': bad}))
            self.assertEqual(ran.returncode, 2, repr(bad))
            self.assertIn('a name is small letters, figures and hyphens', ran.stderr)
            self.assertNotIn('Traceback', ran.stderr)
            self.assertFalse(os.path.exists(out), repr(bad))
        for k, (what, said) in enumerate(((index({'Melanerpes formicivorus': 'swainsons-hawk'}), 'Cards 2 and 232 would both have files named swainsons-hawk'),
                                          (index('[]'), 'is not a file with a field `birds`'), (index('{"birds": 3}'), 'is not a file with a field `birds`'),
                                          (index('not json'), 'is not a file with a field `birds`'),
                                          (os.path.join(folder, 'no-such-index.json'), 'is not a file with a field `birds`'))):
            out = os.path.join(folder, 'no-%d' % k)
            ran = run_the_command(five(), out, '--index', what)
            self.assertEqual(ran.returncode, 2, said)
            self.assertIn(said, ran.stderr)
            self.assertNotIn('Traceback', ran.stderr)
            self.assertFalse(os.path.exists(out), said)


# ---------------------------------------------------------------- the made-up counts

class TheMadeUpCounts(unittest.TestCase):
    def test_every_count_stands_in_a_land_the_birds_map_fills_or_is_one_of_the_two_kinds_beside(self):
        got, plans = plans_of_five()
        by_card = {c['card']: c for c in got['cards']}
        dry = LAND.squares_of('world')
        for card in (2, 194, 435, 232, 357):
            with open(os.path.join(MADE_UP_LISTS, by_card[card]['scientific'] + '.json'), encoding='utf-8') as f:
                bird_list = json.load(f)
            filled = set()
            for fill in bird_list['fills']:
                filled |= LAND.squares_of(fill['area'])
            for gone in bird_list.get('not_here', []):
                filled -= LAND.squares_of(gone['area'])
            self.assertEqual(filled, made_up.filled_squares(LAND, bird_list))
            r = got['rows'][card]
            inside = at_sea = far = 0
            for lat, lon, records, years in r.squares():
                if (lat, lon) in filled:
                    inside += 1
                elif records == 1 and years == 1:
                    far += 1                              # a single record far from all others
                else:
                    at_sea += 1                           # a square on the sea beside a counted square of the range
                    self.assertNotIn((lat, lon), dry, (card, lat, lon))
                    self.assertTrue(any(nb in filled for nb in made_up._neighbours((lat, lon))), (card, lat, lon))
            self.assertGreater(inside, 0)
            self.assertTrue(3 <= far <= 5, (card, far))
            if card != 357:
                self.assertTrue(1 <= at_sea <= 8, (card, at_sea))
            # the far ones are what the rule leaves out
            self.assertGreaterEqual(len(plans[card]['left_out']), 3, card)

    def test_the_file_says_what_it_is(self):
        with zipfile.ZipFile(five()) as z:
            self.assertEqual(z.namelist(), ['made-up-counts.tsv'])
            self.assertIn(b'Made-up counts, not data', z.comment)
            head = z.read('made-up-counts.tsv').split(b'\n', 1)[0]
        self.assertEqual(head, b'specieskey\tspecies\tlat_cell\tlon_cell\trecords\tyears\tdatasets')
        said = io.StringIO()
        with self.assertRaises(SystemExit), contextlib.redirect_stderr(said):
            made_up.main(['five', os.path.join(scratch(), 'counts.zip'), '--keys', KEYS, '--map', MAP, '--lists', MADE_UP_LISTS])
        self.assertIn('must hold "made-up"', said.getvalue())


# ---------------------------------------------------------------- the join by name, and the table of names

NAMES = sightings_read.names_beside(KEYS)
REGION = 'mainland Australia and Tasmania'
AMERICAS = 'the Americas'
AUSTRALIA_AND_NEW_ZEALAND = 'Australia, Tasmania and New Zealand'
SOUTH_EAST_ASIA_TO_AUSTRALIA = 'South-East Asia, New Guinea and Australia'
# The first ground of every card's own row, and the ground of a name that was settled by the card's printed name
# against the checklist: what was chosen and why stands between its fixed beginning and its fixed end.
OWN_NAME = 'keys.tsv, the card\'s scientific name'
SETTLED = re.compile(r"settled by the card's printed name against the checklist, as answered on 12 December 2026: (.+); "
                     r"the choice was made by a language model, and no person held it")
# The request the tool's first download was made from, as that download's own record holds it, with made-up
# numbers in the place of its keys: the tool's request is this text with two changes.
RUN_REQUEST = (
    'SELECT specieskey, species, FLOOR(decimallatitude * 2) AS lat_cell, FLOOR(decimallongitude * 2) AS lon_cell, COUNT(*) AS records, '
    'COUNT(DISTINCT "year") AS years, COUNT(DISTINCT datasetkey) AS datasets FROM occurrence WHERE occurrencestatus = \'PRESENT\' '
    'AND hascoordinate = TRUE AND hasgeospatialissues = FALSE AND basisofrecord IN (\'HUMAN_OBSERVATION\', \'MACHINE_OBSERVATION\', \'OBSERVATION\') '
    'AND license IN (\'CC0_1_0\', \'CC_BY_4_0\', \'CC_BY_NC_4_0\') AND "year" >= 2000 AND (coordinateuncertaintyinmeters IS NULL OR '
    'coordinateuncertaintyinmeters <= 30000) AND ( specieskey IN (1111111, 2222222, 3333333) OR species IN (\'Accipiter gentilis\', '
    '\'Astur gentilis\', \'Nannopterum brasilianum\', \'Nannopterum brasilianus\', \'Phalacrocorax brasilianus\', \'Phasianus versicolor\') ) '
    'GROUP BY specieskey, species, FLOOR(decimallatitude * 2), FLOOR(decimallongitude * 2)')


def made(what, *more):
    """A made-up file in one of a download's own shapes (made_up.py: codes, follow-up, probe, names-list), made once."""
    if (what,) + more not in _made:
        path = os.path.join(scratch(), 'made-up-%s.zip' % '-'.join((what,) + tuple(m.strip('-') for m in more)))
        with contextlib.redirect_stdout(io.StringIO()):
            made_up.main([what, path, '--keys', KEYS, '--map', MAP, '--lists', MADE_UP_LISTS] + list(more))
        _made[(what,) + more] = path
    return _made[(what,) + more]


def codes_read():
    if 'codes-read' not in _made:
        _made['codes-read'] = read(made('codes'), KEYS)
    return _made['codes-read']


def codes_run():
    """A run of the command on the made-up file with codes, for every card."""
    if 'codes-run' not in _made:
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(made('codes'), out, '--cards', 'all')
        assert ran.returncode == 0, ran.stderr
        _made['codes-run'] = out
    return _made['codes-run']


def names_rows():
    with open(NAMES, encoding='utf-8') as f:
        return [line.rstrip('\n').split('\t') for line in f]


def a_names_table(change):
    """A copy of the table of names whose rows (lists of cells, the header first) a function has changed; gives its path."""
    rows = names_rows()
    change(rows)
    path = os.path.join(scratch(), 'names.tsv')
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(''.join('\t'.join(row) + '\n' for row in rows))
    return path


# A source of a made-up name of an old book that Wikispecies alone ties to its card, as the table writes one.
A_BOOK_AND_WIKISPECIES = ('printed for the bird in A Book of Birds (Internet Archive, abookofbirds, leaf 12: "PICUS FORMICIVORUS. The Ant-eating '
                          'Woodpecker."); tied to the card\'s bird: Picus formicivorus is Melanerpes formicivorus by Wikispecies alone '
                          '(page Melanerpes formicivorus, revision 1: "Picus formicivorus (protonym)")')


def outside_quotes(text, mark='; '):
    """The parts of a text that `mark` parts, where the mark stands outside double quotes."""
    parts, start, quoted, i = [], 0, False, 0
    while i < len(text):
        if text[i] == '"':
            quoted = not quoted
        elif not quoted and text.startswith(mark, i):
            parts.append(text[start:i])
            start = i + len(mark)
            i = start
            continue
        i += 1
    return parts + [text[start:]]


def under(got, card, name):
    """What a card's lines under one name came to: {key: [lines, records, how]}."""
    return {key: v for (said, key), v in got['joined'].get(card, {}).items() if said == name}


class TheTableOfNames(unittest.TestCase):
    # The cards whose own name the repository's review of the species says is another bird's today, or names a species as
    # it was before a split. Where GBIF's list of names holds another name of the split, the card's own name waits for a
    # person's yes: its lines would draw another bird, or a part of the card's. Where the list holds no such name, the
    # name is still the card's whole bird there, and is joined all the same.
    OWN_NAME_WAITS = ('Setophaga petechia', 'Tyto alba')
    OWN_NAME_STAYS = ('Cinnyris jugularis',)
    # The cards of that review whose own name was settled by the card's printed name against the checklist: the card
    # names the species as it was before a split, so every name of the split is the card's bird, and the lines under
    # the card's own name are the card's. Each with the region the name is joined for, or None where it is joined whole.
    OWN_NAME_OF_A_SPLIT = {'Anthus novaeseelandiae': AUSTRALIA_AND_NEW_ZEALAND, 'Campylorhynchus rufinucha': None}
    # The cards whose own name is joined for one region alone, by a second ground of its row: the look at the first maps
    # found another card's bird among what GBIF files under the name. The review of the species says nothing of such a name.
    OWN_NAME_BY_THE_LOOK = {'Phoenicopterus ruber': AMERICAS}
    # The names that were settled by the card's printed name against the checklist: the cell says the day
    OWN_NAME_SETTLED = ('Phoenicopterus ruber',) + tuple(OWN_NAME_OF_A_SPLIT)
    # The cards whose own name holds two groups of the checklist's, of which the card's bird is one: the name never waited,
    # and is joined for the lands of the card's group alone.
    OWN_NAME_OF_ONE_GROUP = {'Mirafra javanica': SOUTH_EAST_ASIA_TO_AUSTRALIA}

    def test_it_gives_every_card_its_own_name_and_a_name_to_one_card(self):
        cards, _ = sightings_read.read_keys(KEYS)
        by_name = sightings_read.read_names(NAMES, cards)
        rows = names_rows()
        self.assertEqual(rows[0], ['card_id', 'scientific_name', 'name', 'kind', 'asked', 'joined', 'region', 'source'])
        self.assertEqual(len(by_name), len(rows) - 1)                      # no name twice, in any case of its letters
        waits = set(self.OWN_NAME_WAITS)                                   # (two tests below hold these to the species' review, and the regions to the look)
        for_a_region = dict(self.OWN_NAME_BY_THE_LOOK, **{name: region for name, region in self.OWN_NAME_OF_A_SPLIT.items() if region})
        for_a_region.update(self.OWN_NAME_OF_ONE_GROUP)
        for c in cards:
            own = [n for n in c['names'] if n['kind'] == 'card']
            self.assertEqual([(n['name'], n['request'], n['joined'], n['apart'], n['region']) for n in own],
                             [(c['scientific'], 'yes', c['scientific'] not in waits, 'to be confirmed' if c['scientific'] in waits else None,
                               for_a_region.get(c['scientific']))], c['card'])
        for row in rows[1:]:
            self.assertEqual(len(row), 8, row)
            self.assertIn(row[3], sightings_read.KINDS)
            self.assertTrue(row[7].strip(), row)                           # every row says where its name comes from
        # the full request asks every card's own name and the six names of the tool's first request beside them
        asked = sorted(row[2] for row in rows[1:] if row[4] == 'yes')
        beside = sorted(row[2] for row in rows[1:] if row[4] == 'yes' and row[3] != 'card')
        self.assertEqual(len(asked), len(cards) + 6)
        self.assertEqual(beside, ['Anser caerulescens', 'Astur gentilis', 'Nannopterum brasilianus', 'Phalacrocorax brasilianus',
                                  'Phasianus versicolor', 'Sternula nereis'])
        self.assertEqual(sorted(row[2] for row in rows[1:] if row[3] == 'earlier-request'),
                         ['Astur gentilis', 'Nannopterum brasilianus', 'Phalacrocorax brasilianus', 'Phasianus versicolor'])
        # a card whose name is a race's: the species is asked and never joined, and the species is never another card's name here
        for card, species in ((481, 'Anser caerulescens'), (530, 'Sternula nereis')):
            entry = by_name[species.lower()]
            self.assertEqual((entry['card'], entry['kind'], entry['request'], entry['joined'], entry['apart']), (card, 'species-of-race', 'yes', False, 'species'))
        # card 399's name of three words is asked by two, and the species it is a race of is another card's own name
        self.assertEqual((by_name['phasianus versicolor']['card'], by_name['phasianus versicolor']['request']), (399, 'yes'))
        self.assertEqual((by_name['phasianus colchicus']['card'], by_name['phasianus colchicus']['kind']), (503, 'card'))
        # a name of Wikidata's that GBIF's list holds is asked by a request that follows the full one, and joined
        entry = by_name['dryobates pubescens']
        self.assertEqual((entry['card'], entry['kind'], entry['request'], entry['joined'], entry['region']), (100, 'wikidata-taxon-name', 'follow-up', True, None))
        # a name tied by GBIF's list alone is joined by a person's yes; one is joined for a region alone
        for card, name in ((95, 'Astur cooperii'), (99, 'Nannopterum auritum'), (353, 'Icthyophaga leucogaster'), (414, 'Rhyacornis fuliginosa'),
                           (525, 'Megalurus punctatus'), (597, 'Pica nutallii'), (697, 'Cyanocompsa brissonii'), (272, 'Taeniopygia guttata')):
            entry = by_name[name.lower()]
            self.assertEqual((entry['card'], entry['kind'], entry['request'], entry['joined'], entry['region']),
                             (card, 'gbif-list', 'follow-up', True, REGION if card == 272 else None), name)
            row = next(row for row in rows if row[2] == name)
            self.assertEqual(row[5], 'confirmed on 2026-12-09')
            self.assertIn('the name GBIF\'s list files the bird under', row[7])
            self.assertIn('confirmed by a person on 9 Dec 2026', row[7])
        self.assertEqual(sorted(row[2] for row in rows[1:] if row[6]), sorted(['Taeniopygia guttata'] + list(for_a_region)))
        # a name that only eBird's taxonomy ties to its card waits for a person's yes
        entry = by_name['oressochen jubatus']
        self.assertEqual((entry['card'], entry['kind'], entry['request'], entry['joined'], entry['apart']), (657, 'ebird', 'no', False, 'to be confirmed'))
        # two such names have it: the name the species' review gives for the bird of today, of two cards whose own name waits.
        # Each is asked by a request that follows the full one, and joined
        for card, name in ((22, 'Tyto furcata'), (707, 'Setophaga aestiva')):
            entry = by_name[name.lower()]
            self.assertEqual((entry['card'], entry['kind'], entry['request'], entry['joined'], entry['apart'], entry['region']),
                             (card, 'ebird', 'follow-up', True, None, None), name)
            row = next(row for row in rows if row[2] == name)
            self.assertEqual(row[5], 'confirmed on 2026-12-10')
            self.assertIn('scripts/species/ebird-match.json', row[7])
            self.assertIn('confirmed by a person on 10 Dec 2026', row[7])
        for row in rows[1:]:
            if row[3] in sightings_read.BY_A_YES:
                self.assertTrue(row[5] == 'to be confirmed' or row[5].startswith('confirmed on '), row)
        # no row holds a count, a key or a DOI of a download
        for row in rows[1:]:
            self.assertIsNone(re.search(r'10\.\d{4,9}/|\b\d{7}-\d{15}\b|\brecords\b', row[7]), row)

    def test_a_table_that_breaks_its_rules_is_refused_in_one_sentence(self):
        def add(*cells):
            return lambda rows: rows.append(list(cells))

        def cell(name, column, value):
            def change(rows):
                row = next(row for row in rows if row[2] == name)
                row[rows[0].index(column)] = value
            return change

        def without(name):
            return lambda rows: rows.remove(next(row for row in rows if row[2] == name))

        cases = (
            # a name belongs to one card: a second card for a name is refused, and both cards are named
            (add('3', 'Recurvirostra americana', 'Melanerpes formicivorus', 'wikidata-alias', 'no', 'yes', '', 'made up for this test'),
             'the table of names gives the name Melanerpes formicivorus to two cards (2 and 3): a name belongs to one card'),
            (add('3', 'Recurvirostra americana', 'melanerpes Formicivorus', 'wikidata-alias', 'no', 'yes', '', 'made up for this test'),
             'is not two or three words of plain letters'),
            (add('2', 'Melanerpes formicivorus', 'Dryobates pubescens', 'wikidata-alias', 'no', 'yes', '', 'made up for this test'),
             'gives the name Dryobates pubescens to two cards (100 and 2)'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'wikidata-alias', 'no', 'yes', '', ''),
             'does not say where the name Picus formicivorus (card 2) comes from (`source`)'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'hearsay', 'no', 'yes', '', 'made up for this test'),
             'gives the name Picus formicivorus (card 2) the kind "hearsay"'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'wikidata-alias', 'maybe', 'yes', '', 'made up for this test'),
             'says "maybe" of whether the name Picus formicivorus is asked; it is yes, follow-up, no'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'wikidata-alias', 'no', 'perhaps', '', 'made up for this test'),
             'says "perhaps" of whether the name Picus formicivorus (card 2) is joined'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'gbif-list', 'follow-up', 'yes', '', 'made up for this test'),
             'a name of the kind gbif-list is joined by a person\'s yes alone'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'ebird', 'no', 'confirmed on 2026-02-30', '', 'made up for this test'),
             'a name of the kind ebird is joined by a person\'s yes alone'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'wikidata-alias', 'no', 'yes', 'the Moon', 'made up for this test'),
             'joins the name Picus formicivorus for the region "the Moon", which is none this tool knows'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'gbif-list', 'no', 'to be confirmed', REGION, 'made up for this test'),
             'names a region for the name Picus formicivorus, which is not joined'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'species-of-race', 'yes', 'no', '', 'made up for this test'),
             'says Picus formicivorus is the species of card 2, whose name Melanerpes formicivorus is not a race of it'),
            (add('9999', 'Avis ignota', 'Avis ignota', 'card', 'yes', 'yes', '', 'made up for this test'), 'names the card 9999, which is no card of the table of keys'),
            (add('2', 'Picus formicivorus', 'Picus formicivorus', 'wikidata-alias', 'no', 'yes', '', 'made up for this test'),
             'calls card 2 Picus formicivorus, and the table of keys calls it Melanerpes formicivorus'),
            (cell('Anser caerulescens', 'joined', 'yes'), 'a name of the kind species-of-race is the whole species of a race and is never joined'),
            (cell('Melanerpes formicivorus', 'asked', 'no'), 'the own name of card 2 is asked by the full request, and its cell `asked` says "no"'),
            # a card's own name is joined for one region alone only where its source says why
            (cell('Melanerpes formicivorus', 'region', REGION),
             'the own name of card 2 is joined for one region alone, and its source does not say why (a second ground, after " | ")'),
            (cell('Melanerpes formicivorus', 'joined', 'no'), 'is joined; the cell says "yes", "to be confirmed", or "confirmed on" and a day'),
            # a card's own name waits for a yes only where its source says why
            (cell('Melanerpes formicivorus', 'joined', 'to be confirmed'), 'the own name of card 2 waits for a person\'s yes, and its source does not say why'),
            (cell('Melanerpes formicivorus', 'joined', 'confirmed on 2026-12-10'), 'the own name of card 2 waits for a person\'s yes, and its source does not say why'),
            # a source that rests on an old book names the leaf and the words read there, whatever the row's kind
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'old-book', 'no', 'yes', '',
                 'printed for the bird in A Book of Birds (Internet Archive, abookofbirds); tied to the card\'s bird by a printed synonymy'),
             'the source of the name Picus formicivorus (card 2) names an old book and not the leaf and the words that were read there'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'wikidata-alias', 'no', 'yes', '',
                 'made up for this test | printed for the bird in A Book of Birds (Internet Archive, abookofbirds, leaf 12); the name on the card'),
             'the source of the name Picus formicivorus (card 2) names an old book and not the leaf and the words that were read there'),
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'old-book', 'no', 'yes', '', 'made up for this test'),
             'the name Picus formicivorus (card 2) is of the kind old-book, and its source names no book'),
            # and a name of an old book that Wikispecies alone ties to the card's bird is joined by a person's yes alone
            (add('2', 'Melanerpes formicivorus', 'Picus formicivorus', 'old-book', 'no', 'yes', '', A_BOOK_AND_WIKISPECIES),
             'the name Picus formicivorus (card 2) is tied to the card\'s bird by Wikispecies alone, in every ground of its source: '
             'it is joined by a person\'s yes ("to be confirmed", and then "confirmed on" and the day) and in no other way'),
            (without('Melanerpes formicivorus'), 'the table of names has no row of the kind card for card 2'),
            (lambda rows: rows.__setitem__(0, rows[0][:5] + rows[0][6:]), 'the table of names does not have the columns'),
        )
        for change, said in cases:
            with self.assertRaises(Broken) as caught:
                read(five(), KEYS, names_path=a_names_table(change))
            self.assertIn(said, str(caught.exception))
        with self.assertRaises(Broken) as caught:
            read(five(), KEYS, names_path=os.path.join(scratch(), 'names.tsv'))
        self.assertEqual(str(caught.exception), 'there is no table of names names.tsv')
        # and the command says the sentence, writes nothing, and ends with 2
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(five(), out, '--names', a_names_table(cases[0][0]))
        self.assertEqual((ran.returncode, ran.stderr.strip()), (2, 'sightings: the file was refused. ' + cases[0][1]))
        self.assertFalse(os.path.exists(out))

    def test_one_changed_cell_turns_a_name_to_be_confirmed_into_a_joined_one(self):
        got = codes_read()
        # as the table stands: the lines under the name are read, counted apart under the card it is proposed for, and give it no square
        code = next(key for (name, key) in got['apart'][657])
        self.assertEqual(got['apart'][657], {('Oressochen jubatus', code): [2, 13, 'to be confirmed']})
        self.assertNotIn(657, got['rows'])
        self.assertNotIn(657, got['joined'])

        def yes(rows):
            row = next(row for row in rows if row[2] == 'Oressochen jubatus')
            self.assertEqual(row[5], 'to be confirmed')
            row[5] = 'confirmed on 2026-12-10'

        changed = a_names_table(yes)
        with open(changed, encoding='utf-8') as f:
            after = [line.rstrip('\n').split('\t') for line in f]
        differ = [(a, b) for old, new in zip(names_rows(), after) for a, b in zip(old, new) if a != b]
        self.assertEqual(differ, [('to be confirmed', 'confirmed on 2026-12-10')])          # one cell, and no other
        now = read(made('codes'), KEYS, names_path=changed)
        self.assertEqual(sorted(now['rows'][657].squares()), [(60, -200, 9, 3), (61, -200, 4, 2)])
        self.assertEqual(now['joined'][657], {('Oressochen jubatus', code): [2, 13, 'name']})
        self.assertNotIn(657, now['apart'])
        # nothing else of the reading changed
        for what in ('lines', 'no_card', 'merged', 'key_forms'):
            self.assertEqual(now[what], got[what], what)
        self.assertEqual({card: rows.squares() for card, rows in now['rows'].items() if card != 657}, {card: rows.squares() for card, rows in got['rows'].items()})

    # The names of old books that Wikispecies alone ties to their card's bird: each waits for a person's yes.
    BY_WIKISPECIES_ALONE = ('Archibuteo ferrugineus', 'Ardea coerulea', 'Ardea novaehollandiae', 'Centropus phasianus', 'Chelidon urbica',
                            'Eupodotis edwardsi', 'Fuligula rubida', 'Hirundo urbica', 'Meliphaga novaehollandiae', 'Ocydromus australis',
                            'Ortygometra jamaicensis', 'Otis nigriceps', 'Pediocaetes columbianus')

    def test_a_name_of_an_old_book_names_its_leaf_and_the_words_and_every_step_of_its_tie(self):
        cards, _ = sightings_read.read_keys(KEYS)
        by_name = sightings_read.read_names(NAMES, cards)
        scientific = {c['card']: c['scientific'] for c in cards}
        rows = names_rows()[1:]
        old = sightings_read.OLD_BOOK
        place = r'\(Internet Archive, [A-Za-z0-9_.-]+, leaf \d+: "[^"]+"(?: and (?:leaf \d+: )?"[^"]+")*\)'
        name = r'[A-Z][a-z]+(?: [a-z]+){1,2}'
        wikidata = (r'Wikidata Q\d+ names Q\d+ as (?:original combination \(P1403\)|taxon synonym \(P1420\)), and this is that item\'s taxon name '
                    r'\(P225\); revision \d+, read on 2026-12-\d\d; Q\d+ at revision \d+, read on 2026-12-\d\d')
        first_ground = 'the statement of Wikidata that is this row\'s first ground'
        printed = re.compile(r'^printed for the bird in (?P<book>[^|]+?) %s; (?P<tie>.+)$' % place)
        steps = (('printed', re.compile(r'^(%s) is (%s) in [^|]+? %s$' % (name, name, place))),
                 ('wikispecies', re.compile(r'^(%s) is (%s) by Wikispecies alone \(page [^|()]+, revision \d+: "[^"]+"\)$' % (name, name))),
                 ('form', re.compile(r'^(%s) is (%s) by the form of the name: a three-word name is a race of the species its first two words name$' % (name, name))),
                 ('wikidata', re.compile(r'^(%s) is (the card\'s bird) by %s$' % (name, wikidata))))
        seen, kinds, waits = 0, set(), []
        for row in rows:
            card, said, kind, joined, source = int(row[0]), row[2], row[3], row[5], row[7]
            grounds = source.split(' | ')
            mine = [g for g in grounds if g.startswith(old)]
            self.assertEqual(bool(mine), old in source, row[:3])                 # an old book is named at the start of a ground, and nowhere else
            if kind == 'old-book':
                self.assertTrue(mine, row[:3])
            alone = []
            for ground in mine:
                seen += 1
                self.assertNotIn('a printed synonymy', ground)                   # (what such a ground said before it named its places)
                got = printed.match(ground)
                self.assertIsNotNone(got, (row[:3], ground[:160]))
                tie = got.group('tie')
                if tie.startswith('an old spelling of '):
                    spelt, tie = tie.split('; ', 1)
                    self.assertRegex(spelt, r'^an old spelling of %s$' % name)
                if tie == 'the name on the card':
                    self.fail('a name on the card is no name of the kind old-book: %r' % row[:3])
                if tie.startswith('tied to the card\'s bird by '):
                    self.assertRegex(tie[len('tied to the card\'s bird by '):], '^(?:%s|%s)$' % (wikidata, first_ground), row[:3])
                    if tie.endswith(first_ground):                               # and then the row's first ground is that statement
                        self.assertRegex(grounds[0], r'^Wikidata Q\d+', row[:3])
                    alone.append(False)
                    kinds.add('wikidata alone')
                    continue
                self.assertTrue(tie.startswith('tied to the card\'s bird: '), (row[:3], tie[:80]))
                chain, at, on_wikispecies = outside_quotes(tie[len('tied to the card\'s bird: '):]), said, False
                # a statement of Wikidata is written with its two revisions after "; ": they are parts of the last step
                while len(chain) > 1 and re.match(r'^(?:revision \d+, read on|Q\d+ at revision \d+, read on) ', chain[-1]):
                    chain[-2:] = [chain[-2] + '; ' + chain[-1]]
                for step in chain:
                    how, found = next(((how, shape.match(step)) for how, shape in steps if shape.match(step)), (None, None))
                    self.assertIsNotNone(found, (row[:3], step[:200]))
                    kinds.add(how)
                    self.assertEqual(found.group(1), at, (row[:3], step[:120]))  # each step begins at the name the step before ended at
                    at = found.group(2)
                    on_wikispecies = on_wikispecies or how == 'wikispecies'
                    if how == 'form':
                        self.assertEqual(found.group(1).split()[:2], at.split(), row[:3])
                # and the last step ends at the card's own name, or at a name that Wikidata's statement gives the card's bird
                self.assertIn(at, (scientific[card], 'the card\'s bird'), (row[:3], at))
                self.assertEqual(on_wikispecies, sightings_read.WIKISPECIES_ALONE in ground, row[:3])
                alone.append(on_wikispecies)
            if kind == 'old-book' and len(mine) == len(grounds) and all(alone):
                waits.append(said)
                self.assertTrue(joined == 'to be confirmed' or re.fullmatch(r'confirmed on \d{4}-\d{2}-\d{2}', joined), row[:6])
                entry = by_name[said.lower()]
                self.assertEqual((entry['joined'], entry['apart']), (False, 'to be confirmed') if joined == 'to be confirmed' else (True, None))
            elif kind == 'old-book':
                self.assertEqual(joined, 'yes', row[:6])
        self.assertEqual(sorted(waits), sorted(self.BY_WIKISPECIES_ALONE))
        self.assertEqual(kinds, {'printed', 'wikispecies', 'form', 'wikidata', 'wikidata alone'})     # every way a tie is written is in the table
        self.assertGreater(seen, len(waits))
        # no name of an old book is asked by a request: no line of a download carries one yet
        self.assertEqual(sorted({row[4] for row in rows if row[3] == 'old-book'}), ['no'])
        # one changed cell joins such a name, as it joins a name that one list alone ties to its card
        self.assertEqual(sightings_read.joined_of('old-book', 'to be confirmed'), (False, 'to be confirmed'))
        self.assertEqual(sightings_read.joined_of('old-book', 'confirmed on 2026-12-10'), (True, None))
        waiting = a_names_table(lambda t: t.append(['2', 'Melanerpes formicivorus', 'Picus formicivorus', 'old-book', 'no', 'to be confirmed', '', A_BOOK_AND_WIKISPECIES]))
        entry = sightings_read.read_names(waiting, sightings_read.read_keys(KEYS)[0])['picus formicivorus']
        self.assertEqual((entry['card'], entry['joined'], entry['apart']), (2, False, 'to be confirmed'))
        # and a second ground of another kind beside the book's is enough for a plain yes
        both = a_names_table(lambda t: t.append(['2', 'Melanerpes formicivorus', 'Picus formicivorus', 'old-book', 'no', 'yes', '',
                                                 'made up for this test | ' + A_BOOK_AND_WIKISPECIES]))
        entry = sightings_read.read_names(both, sightings_read.read_keys(KEYS)[0])['picus formicivorus']
        self.assertEqual((entry['joined'], entry['apart']), (True, None))

    def test_a_cards_own_name_waits_where_the_species_review_says_it_is_another_birds_or_a_part_of_the_bird(self):
        with open(SPECIES_REVIEW, encoding='utf-8') as f:
            review = {name: said for name, said in json.load(f).items() if isinstance(said, dict)}
        # the review's own marks: the printed name "is now" another species, or the review gives the card no species of
        # today's ("nothing on it picks one": no code)
        marked = sorted(name for name, said in review.items() if said['code'] is None or ('%s is now' % name) in said['reason'])
        self.assertEqual(marked, sorted(self.OWN_NAME_WAITS + self.OWN_NAME_STAYS + tuple(self.OWN_NAME_OF_A_SPLIT)))
        with open(EBIRD_MATCH, encoding='utf-8') as f:
            checklist = json.load(f)['_taxonomy']['file']
        rows = {row[2]: row for row in names_rows()[1:] if row[3] == 'card'}
        by_the_look = list(self.OWN_NAME_BY_THE_LOOK)                          # (the next test holds those)
        self.assertEqual(sorted(name for name, row in rows.items() if row[5] == 'to be confirmed'), sorted(self.OWN_NAME_WAITS))
        self.assertEqual(sorted(name for name, row in rows.items() if row[5] not in ('yes', 'to be confirmed')), sorted(self.OWN_NAME_SETTLED))
        self.assertEqual(sorted(name for name, row in rows.items() if row[7] != OWN_NAME), sorted(marked + by_the_look + list(self.OWN_NAME_OF_ONE_GROUP)))
        cards, _ = sightings_read.read_keys(KEYS)
        by_name = sightings_read.read_names(NAMES, cards)
        for name in marked:
            row = rows[name]
            self.assertEqual(row[4], 'yes', name)                              # asked as before: the request is the one that ran
            self.assertTrue(row[7].startswith('keys.tsv, the card\'s scientific name | '), row)
            self.assertIn('scripts/species/overrides.json says', row[7])
            self.assertIn('GBIF\'s list of names of 9 Dec 2026 holds', row[7])
            quoted = re.findall(r'"([^"]+)"', row[7])
            self.assertGreaterEqual(len(quoted), 2, row)
            for words in quoted:                                               # the review's own words, letter for letter
                self.assertIn(words, review[name]['reason'], name)
            entry = by_name[name.lower()]
            if name in self.OWN_NAME_WAITS:
                self.assertIn(' | waits for a person\'s yes: ', row[7])
                self.assertTrue(row[5] == 'to be confirmed' or re.fullmatch(r'confirmed on \d{4}-\d{2}-\d{2}', row[5]), row)
                self.assertEqual((entry['joined'], entry['apart']), (False, 'to be confirmed') if row[5] == 'to be confirmed' else (True, None))
            elif name in self.OWN_NAME_OF_A_SPLIT:
                # settled: the row no longer waits. Its second ground is the review's, as before; its third says how the
                # name was settled, names the checklist's file, gives the species of the split as the checklist has them
                # (a code, the category, the two names), and says who chose
                region = self.OWN_NAME_OF_A_SPLIT[name]
                grounds = row[7].split(' | ')
                self.assertEqual(len(grounds), 3, row)
                self.assertTrue(grounds[1].startswith('scripts/species/overrides.json says "'), row)
                self.assertNotIn('waits for a person\'s yes', row[7])
                settled = SETTLED.fullmatch(grounds[2])
                self.assertTrue(settled, row[7])
                self.assertIn('the card prints %s, the species as it was before eBird\'s taxonomy (%s, which scripts/species/ebird-match.json '
                              'names) parted it into ' % (review[name]['card'], checklist), settled.group(1))
                species = re.findall(r'\(([a-z0-9]+), species, ([A-Z][A-Za-z\' -]+), ([A-Z][a-z]+ [a-z]+)\)', settled.group(1))
                self.assertGreaterEqual(len(species), 2, row)
                self.assertIn(name, [sci for _, _, sci in species])                # the card's own name is one of the split's
                # the review names the split's species, each by one of its two names; one that it calls by another name
                # than the checklist's has a code of the same stem as the others (the checklist's sign of one split)
                by_the_review = [code for code, english, sci in species if sci in review[name]['reason'] or english in review[name]['reason']]
                self.assertGreaterEqual(len(by_the_review), 2, row)
                self.assertEqual(len({code[:6] for code, _, _ in species}), 1, species)
                self.assertIn('joined for %s alone' % region if region else 'joined whole', settled.group(1))
                self.assertEqual((row[5], row[6]), ('confirmed on 2026-12-12', region or ''), row)
                self.assertEqual((entry['joined'], entry['apart'], entry['region']), (True, None, region))
            else:
                self.assertIn(' | joined all the same: ', row[7])
                self.assertIn('holds neither of those two names', row[7])
                self.assertEqual((row[5], entry['joined'], entry['apart']), ('yes', True, None))
        # the name the review says is the card's bird today is a row of its own beside it, joined by a yes of its own: the
        # card's map is drawn from that name's lines, and the lines under the card's own name go on being counted apart
        for own, todays in (('Tyto alba', 'Tyto furcata'), ('Setophaga petechia', 'Setophaga aestiva')):
            self.assertIn('(%s)' % todays, rows[own][7])
            entry = by_name[todays.lower()]
            self.assertEqual((entry['card'], entry['kind'], entry['joined'], entry['apart']), (by_name[own.lower()]['card'], 'ebird', True, None))
            self.assertEqual((by_name[own.lower()]['joined'], by_name[own.lower()]['apart']), (False, 'to be confirmed'))
            self.assertEqual(rows[own][5], 'to be confirmed')

    def test_a_cards_own_name_under_which_the_look_found_another_cards_bird_is_joined_for_a_region_alone(self):
        cards, _ = sightings_read.read_keys(KEYS)
        by_name = sightings_read.read_names(NAMES, cards)
        of_name = {c['scientific']: c for c in cards}
        rows = {row[2]: row for row in names_rows()[1:] if row[3] == 'card'}
        with open(SPECIES_REVIEW, encoding='utf-8') as f:
            review = json.load(f)
        with open(EBIRD_MATCH, encoding='utf-8') as f:
            match = json.load(f)
        lines, others = [], []
        for at, (name, region) in enumerate(sorted(self.OWN_NAME_BY_THE_LOOK.items())):
            row = rows[name]
            self.assertNotIn(name, review)                                     # the review does not speak of the name: the look does
            self.assertEqual((row[4], row[5], row[6]), ('yes', 'confirmed on 2026-12-12', region), name)   # asked as before: the request is the one that ran
            grounds = row[7].split(' | ')
            self.assertEqual((grounds[0], len(grounds)), (OWN_NAME, 3), row)
            # the second ground says which look, where the hexagons lay, and whose bird the others are: a card of the table of keys
            said = re.fullmatch(r"the look at the maps of the downloads of \d{1,2} [A-Z][a-z]{2} \d{4} found hexagons of this "
                                r"name in [A-Z][A-Za-z ,]+ as well as in [A-Za-z ,]+; keys\.tsv has [a-z][A-Za-z ,]+ as another "
                                r"card's bird \(card (\d+), ([A-Z][a-z]+ [a-z]+)\), so the name is joined for ([A-Za-z ,-]+) alone, and its "
                                r"squares elsewhere are counted apart", grounds[1])
            self.assertTrue(said, row[7])
            other = of_name[said.group(2)]                                     # the other bird's name is a card's own, and the number is that card's
            self.assertEqual((other['card'], said.group(3)), (int(said.group(1)), region), row)
            self.assertNotEqual(other['card'], of_name[name]['card'])
            self.assertEqual((rows[other['scientific']][5], rows[other['scientific']][6]), ('yes', ''))   # the other card's own name is joined, everywhere
            # the third ground says how the name was settled: by the card's printed name against the checklist, which the
            # repository's match of the species names by its file; the species it gives are the match's own for the two cards
            settled = SETTLED.fullmatch(grounds[2])
            self.assertTrue(settled, row[7])
            self.assertIn('eBird\'s taxonomy (%s, which scripts/species/ebird-match.json names)' % match['_taxonomy']['file'], settled.group(1))
            for sci in (name, other['scientific']):
                m = match['cards'][sci]
                self.assertIn('(%s, species, %s, %s)' % (m['code'], m['ebirdName'], m['ebirdSci']), settled.group(1), sci)
            self.assertIn('the card prints %s' % match['cards'][name]['card'], settled.group(1))
            entry = by_name[name.lower()]
            self.assertEqual((entry['joined'], entry['apart'], entry['region']), (True, None, region))
            others.append((of_name[name]['card'], name, other['card'], other['scientific']))
        self.assertEqual(others, [(601, 'Phoenicopterus ruber', 138, 'Phoenicopterus roseus')])
        # Made-up lines under the one name on both sides of the Atlantic, and under the other card's name: the card gets
        # the squares inside the Americas alone, the other card its own name's squares alone (also the one that lies in
        # the Americas), and no square of the one name is added to the other card
        here = ((42, -147, 30), (24, -137, 12), (-2, -181, 7))                 # Great Inagua, Bonaire, the Galapagos Islands
        there = ((87, 9, 40), (-1, 72, 9), (25, 240, 3))                       # the Camargue, Lake Nakuru, a square in Asia
        theirs = ((87, 9, 50), (-1, 72, 11), (42, -147, 4))                    # two of those squares, and Great Inagua's
        lines = ['FL1A\tPhoenicopterus ruber\t%d\t%d\t%d\t3\t2' % sq for sq in here + there] + \
                ['FL2B\tPhoenicopterus roseus\t%d\t%d\t%d\t3\t2' % sq for sq in theirs]
        got = read(table(lines), KEYS)
        self.assertEqual(sorted(got['rows']), [138, 601])
        self.assertEqual(sorted(got['rows'][601].squares()), sorted(sq + (3,) for sq in here))
        self.assertEqual(sorted(got['rows'][138].squares()), sorted(sq + (3,) for sq in theirs))
        self.assertEqual(got['joined'], {601: {('Phoenicopterus ruber', 'FL1A'): [3, 49, 'name']}, 138: {('Phoenicopterus roseus', 'FL2B'): [3, 65, 'name']}})
        self.assertEqual(got['apart'], {601: {('Phoenicopterus ruber', 'FL1A'): [3, 52, 'outside the card\'s region']}})
        self.assertEqual(got['no_card'], {})
        # without the region in the row the name is the card's everywhere: the squares of the other card's bird come back
        whole = read(table(lines), KEYS, names_path=a_names_table(lambda rows: next(row for row in rows if row[2] == 'Phoenicopterus ruber').__setitem__(6, '')))
        self.assertEqual((len(whole['rows'][601]), whole['rows'][601].total(), whole['apart']), (6, 101, {}))

    def test_a_cards_own_name_that_holds_two_groups_of_the_checklist_is_joined_for_the_lands_of_the_cards_group_alone(self):
        cards, _ = sightings_read.read_keys(KEYS)
        by_name = sightings_read.read_names(NAMES, cards)
        rows = {row[2]: row for row in names_rows()[1:] if row[3] == 'card'}
        with open(SPECIES_REVIEW, encoding='utf-8') as f:
            review = json.load(f)
        with open(EBIRD_MATCH, encoding='utf-8') as f:
            match = json.load(f)
        sets = {'oceania': 'Oceania'}
        for name, region in sorted(self.OWN_NAME_OF_ONE_GROUP.items()):
            row, m = rows[name], match['cards'][name]
            self.assertNotIn(name, review)                                     # the review of the species says nothing of the name
            self.assertEqual((row[4], row[5], row[6]), ('yes', 'yes', region), name)   # it never waited: joined as before, and for the region alone
            grounds = row[7].split(' | ')
            self.assertEqual((grounds[0], len(grounds)), (OWN_NAME, 2), row)
            said = re.fullmatch(r"narrowed to the card's bird, as answered on 12 December 2026: the card prints (.+) and is of the ([A-Z][a-z]+) "
                                r"expansion; eBird's taxonomy \(([A-Za-z0-9_.-]+), which scripts/species/ebird-match\.json names\) has the card's "
                                r"scientific name as \(([a-z0-9]+), species, ([^(),]+), ([A-Z][a-z]+ [a-z]+)\) with two groups, "
                                r"\(([a-z0-9]+), issf, ([^,]+), ([^,]+)\) and \(([a-z0-9]+), issf, ([^,]+), ([^,]+)\), and GBIF files both under "
                                r"this name; the card's bird is the first, so the name is joined for (.+) alone, and its squares from "
                                r"[A-Z][A-Za-z ,-]+ are counted apart; the choice was made by a language model, and no person held it", grounds[1])
            self.assertTrue(said, row[7])
            # the card's printed name, its box and the checklist's species are the repository's match's own
            self.assertEqual((said.group(1), said.group(2), said.group(3)), (m['card'], sets[m['set']], match['_taxonomy']['file']))
            self.assertEqual((said.group(4), said.group(5), said.group(6)), (m['code'], m['ebirdName'], m['ebirdSci']))
            # each group is the species' own: its English name and its scientific name begin with the species'
            for code, english, sci in ((said.group(7), said.group(8), said.group(9)), (said.group(10), said.group(11), said.group(12))):
                self.assertTrue(re.fullmatch(re.escape(m['ebirdName']) + r' \([A-Z][a-z]+\)', english), english)
                self.assertTrue(re.fullmatch(re.escape(m['ebirdSci']) + r' \[[a-z]+ Group\]', sci), sci)
                self.assertNotEqual(code, m['code'])
            self.assertEqual(said.group(13), region)
            entry = by_name[name.lower()]
            self.assertEqual((entry['joined'], entry['apart'], entry['region']), (True, None, region))
        self.assertEqual(sorted(self.OWN_NAME_OF_ONE_GROUP), ['Mirafra javanica'])
        # Made-up lines under the name: in the lands of the card's group (Australia, Thailand, New Guinea) and in the
        # lands of the other (India, the west of Africa). The card gets the first alone.
        here = ((-68, 302, 20), (27, 201, 6), (-19, 294, 3))                   # Sydney, Bangkok, Port Moresby
        there = ((57, 154, 9), (29, -35, 4))                                   # Delhi, Dakar
        lines = ['BL1A\tMirafra javanica\t%d\t%d\t%d\t3\t2' % sq for sq in here + there]
        got = read(table(lines), KEYS)
        self.assertEqual(sorted(got['rows'][297].squares()), sorted(sq + (3,) for sq in here))
        self.assertEqual(got['joined'], {297: {('Mirafra javanica', 'BL1A'): [3, 29, 'name']}})
        self.assertEqual(got['apart'], {297: {('Mirafra javanica', 'BL1A'): [2, 13, 'outside the card\'s region']}})

    def test_a_cards_own_name_that_waits_gives_the_card_no_square_until_one_cell_says_yes(self):
        cards, _ = sightings_read.read_keys(KEYS)
        number = {c['scientific']: c['keys'][0] for c in cards if c['keys']}
        lines = ['%d\tTyto alba\t60\t-200\t9\t3\t2' % number['Tyto alba'],       # under the card's own number: the name decides
                 'AB1C\tTyto alba\t61\t-200\t4\t2\t1',
                 'AB2C\tSetophaga petechia\t62\t-200\t7\t2\t1',
                 'AB3C\tAnthus novaeseelandiae\t-80\t340\t5\t2\t1',
                 'AB4C\tCampylorhynchus rufinucha\t30\t-190\t6\t1\t1',
                 'AB5C\tCinnyris jugularis\t10\t220\t8\t2\t2',                    # the review speaks of it, and it is joined all the same
                 'AB6C\tMelanerpes formicivorus\t76\t-244\t12\t3\t2']
        got = read(table(lines), KEYS)
        self.assertEqual(sorted(got['rows']), [2, 264, 410, 672])
        self.assertEqual(got['joined'], {2: {('Melanerpes formicivorus', 'AB6C'): [1, 12, 'name']}, 410: {('Cinnyris jugularis', 'AB5C'): [1, 8, 'name']},
                                         264: {('Anthus novaeseelandiae', 'AB3C'): [1, 5, 'name']},     # settled, and the square lies in New Zealand
                                         672: {('Campylorhynchus rufinucha', 'AB4C'): [1, 6, 'name']}})  # settled, and joined whole
        self.assertEqual(got['apart'], {22: {('Tyto alba', str(number['Tyto alba'])): [1, 9, 'to be confirmed'], ('Tyto alba', 'AB1C'): [1, 4, 'to be confirmed']},
                                        707: {('Setophaga petechia', 'AB2C'): [1, 7, 'to be confirmed']}})
        self.assertEqual(got['no_card'], {})
        # the command: such a card gets no map, and the report and the tables say why
        many = ['AB1C\tTyto alba\t%d\t%d\t60\t3\t2' % (lat, lon) for lat, lon, _, _ in row_of_hexagons(12)]
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(table(many, name='made-up-own-name.tsv'), out, '--cards', '22')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        self.assertEqual(sorted(os.listdir(out)), ['REPORT.md', 'birds.tsv', 'joined.tsv', 'no-card.tsv', 'seen.css'])   # and no map
        with open(os.path.join(out, 'birds.tsv'), encoding='utf-8') as f:
            birds = [line.rstrip('\n').split('\t') for line in f]
        bird = dict(zip(birds[0], next(row for row in birds[1:] if row[0] == '22')))
        self.assertEqual((bird['squares'], bird['joined_by'], bird['outcome'], bird['why']),
                         ('12', 'name to be confirmed', 'no map', 'lines under a name that waits for a yes'))
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        self.assertIn('- Lines under a name that waits for a person\'s yes (`to be confirmed` in the table of names): Barn Owl (card 22, under '
                      'Tyto alba, 12 lines with 720 records). They are counted apart under the name\'s card and give it no square', report)
        # and the card's own line does not say that the file has no line for the bird: it has, and they are counted apart
        self.assertIn('- Card 22, Barn Owl: no map. Every line of this bird is counted apart (lines under a name that waits for a yes) and gives '
                      'it no square. The page keeps its map filled by named lands.\n', report)
        self.assertNotIn('The file has no line for this bird', report)

        # one changed cell, and the same lines are the card's: its squares, and a map
        def yes(rows):
            row = next(row for row in rows if row[2] == 'Tyto alba')
            self.assertEqual((row[3], row[5]), ('card', 'to be confirmed'))
            row[5] = 'confirmed on 2026-12-10'

        changed = a_names_table(yes)
        now = read(table(lines), KEYS, names_path=changed)
        self.assertEqual(sorted(now['rows'][22].squares()), [(60, -200, 9, 3), (61, -200, 4, 2)])
        self.assertEqual(sorted(now['apart']), [707])
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(table(many, name='made-up-own-name.tsv'), out, '--cards', '22', '--names', changed)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        self.assertEqual([name for name in sorted(os.listdir(out)) if name.endswith('.svg')], ['barn-owl.svg'])
        # a table without the column species has no name to wait for: its lines go by the key, as before the table of names
        only_keys = read(table(['%d\t60\t-200\t9\t3\t2' % number['Tyto alba']], header='specieskey\tlat_cell\tlon_cell\trecords\tyears\tdatasets'), KEYS)
        self.assertEqual((sorted(only_keys['rows']), only_keys['apart']), ([22], {}))


class TheJoinByName(unittest.TestCase):
    def test_a_file_whose_keys_are_codes_is_read_and_every_line_is_joined_by_its_name(self):
        got = codes_read()
        n_five = read(five(), KEYS)['lines']
        # every key is a code, and no key's form stopped the reading
        self.assertEqual(got['key_forms'], {'code': n_five + 637, 'number': 0, 'none': 0})
        self.assertEqual((got['lines'], got['form'], got['names'], got['without_name']), (n_five + 637, 'squares', 19, 0))
        with zipfile.ZipFile(made('codes')) as z:
            table_inside = z.read(made_up.TABLE_AS_A_DOWNLOADS).decode('utf-8').splitlines()
        self.assertEqual(table_inside[0], 'specieskey\tspecies\tlat_cell\tlon_cell\trecords\tyears\tdatasets')
        keys = {line.split('\t')[0] for line in table_inside[1:]}
        self.assertEqual(len(keys), 21)
        self.assertTrue(all(re.fullmatch(r'[0-9A-Z]{4,5}', key) and not key.isdigit() for key in keys), keys)
        # the five birds: square for square what the file with the numbers of the table of keys gives them
        numbers = read(five(), KEYS)
        for card in made_up.FIVE:
            self.assertEqual(sorted(got['rows'][card].squares()), sorted(numbers['rows'][card].squares()), card)
            (name, key), (lines, records, how) = next(iter(got['joined'][card].items()))
            self.assertEqual((len(got['joined'][card]), how, lines), (1, 'name', len(numbers['rows'][card])), card)
        # a card under another name of the table of names
        self.assertEqual(list(under(got, 100, 'Dryobates pubescens').values()), [[3, 15, 'name']])
        self.assertEqual(sorted(got['rows'][100].squares()), [(84, -180, 9, 3), (84, -179, 4, 2), (85, -180, 2, 1)])
        # a name under two keys: both are the card's, and the square both gave is one
        self.assertEqual(sorted(under(got, 227, 'Actitis macularius').values()), [[2, 7, 'name'], [2, 8, 'name']])
        self.assertEqual(sorted(got['rows'][227].squares()), [(80, -200, 12, 4), (81, -200, 2, 1), (82, -200, 1, 1)])
        # a card under two names in one square
        self.assertEqual((list(under(got, 178, 'Accipiter gentilis').values()), list(under(got, 178, 'Astur gentilis').values())),
                         ([[2, 10, 'name']], [[1, 3, 'name']]))
        self.assertEqual(sorted(got['rows'][178].squares()), [(100, 20, 7, 2), (100, 21, 6, 3)])
        self.assertEqual(got['merged'], {227: 1, 178: 1})
        # the species of a card that is one race of it: counted apart, and no square of the card's
        self.assertEqual([(card, sorted(v for v in got['apart'][card].values())) for card in (481, 530)],
                         [(481, [[3, 49, 'species']]), (530, [[2, 10, 'species']])])
        self.assertTrue(all(card not in got['rows'] and card not in got['joined'] for card in (481, 530)))
        # a card whose name of three words is asked by two; the species it is a race of is another card's, and stays that card's
        self.assertEqual(list(under(got, 399, 'Phasianus versicolor').values()), [[2, 16, 'name']])
        self.assertEqual(list(under(got, 503, 'Phasianus colchicus').values()), [[2, 20, 'name']])
        # a name in double quotes
        self.assertEqual(list(under(got, 91, 'Corvus corax').values()), [[2, 19, 'name']])
        # the names no card has: by key and name
        self.assertEqual(sorted((name, v) for (key, name), v in got['no_card'].items()),
                         [('Avis ignota', [2, 6]), ('Avis ignota', [3, 9]), ('Avis incognita', [1, 6])])
        self.assertEqual(sum(v[0] for card in got['joined'].values() for v in card.values()), n_five + 618)
        self.assertEqual(sum(v[0] for card in got['apart'].values() for v in card.values()), 13)
        self.assertEqual(got['key_of_another'], {})

    def test_a_line_whose_name_is_no_cards_goes_by_a_number_of_the_table_of_keys(self):
        # the name decides where the table of names has it; a number of the table of keys decides where it has not
        got = read(table(['2478133\tAvis ignota\t76\t-244\t12\t3\t2',              # no card's name, a number of card 2: by the key
                          'ZZ9Z\tAvis ignota\t77\t-244\t5\t1\t1',                  # no card's name, a code: no card
                          '2478133\tAnarhynchus frontalis\t-88\t340\t4\t2\t1',     # card 357's name, a number of card 2: the name decides
                          '12.0\tAvis ignota\t78\t-244\t1\t1\t1',                  # a number written with a point is the number
                          '\\N\t\t79\t-244\t1\t1\t1']), KEYS)                      # neither a key nor a name
        self.assertEqual(got['joined'], {2: {('Avis ignota', '2478133'): [1, 12, 'key']}, 357: {('Anarhynchus frontalis', '2478133'): [1, 4, 'name']}})
        self.assertEqual(got['key_of_another'], {('Anarhynchus frontalis', '2478133'): 1})
        self.assertEqual(got['no_card'], {('ZZ9Z', 'Avis ignota'): [1, 5], ('12', 'Avis ignota'): [1, 1], (None, ''): [1, 1]})
        self.assertEqual(got['key_forms'], {'code': 1, 'number': 3, 'none': 1})
        self.assertEqual((got['names'], got['without_name']), (2, 1))
        # a table without the column species: every line by its key, as before the table of names
        only_keys = read(table(['2478133\t76\t-244\t12\t3\t2', 'ZZ9Z\t77\t-244\t5\t1\t1'], header='specieskey\tlat_cell\tlon_cell\trecords\tyears\tdatasets'), KEYS)
        self.assertEqual((only_keys['joined'], only_keys['no_card'], only_keys['has_species']),
                         ({2: {('', '2478133'): [1, 12, 'key']}}, {('ZZ9Z', ''): [1, 5]}, False))

    def test_the_report_and_the_tables_say_how_every_line_found_its_card(self):
        out = codes_run()
        n = sightings_words.number
        n_five = read(five(), KEYS)['lines']
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        _, codes = made_up.codes_lines(argparse.Namespace(seed=made_up.SEED, map=MAP, keys=KEYS, lists=MADE_UP_LISTS))
        for said in (
                '- Table: `made-up-counts.csv`, %s lines after a header.' % n(n_five + 637),
                '- What stands in the column `specieskey`: a code on %s lines, a whole number on 0 lines, nothing on 0 lines.' % n(n_five + 637),
                '- Different names in the column `species`: 19. Lines without a name: 0.',
                '- Cards in the table of keys: 747. With lines in the file: 13. Without: 731. With no line but lines that are counted apart (below): 3.',
                '- Lines joined to a card by their name (`species`, through the table of names): %s. By their key alone (a number of the table '
                'of keys; the name is no card\'s, or the table has no column `species`): 0, for 0 cards.' % n(n_five + 618),
                '- Cards found under another name than their own: Downy Woodpecker (card 100, under Dryobates pubescens, 3 lines); Northern Goshawk '
                '(card 178, under Astur gentilis, 1 line); Australian Zebra Finch (card 272, under Taeniopygia guttata, 402 lines); Green Pheasant '
                '(card 399, under Phasianus versicolor, 2 lines).',
                '- Names that came under two keys: Actitis macularius (card 227: %s); Avis ignota (no card: %s).'
                % (', '.join(sorted(codes[(227, 'Actitis macularius')])), ', '.join(sorted(codes[(None, 'Avis ignota')]))),
                '- Cards whose lines came under two names: Northern Goshawk (card 178: Accipiter gentilis, Astur gentilis).',
                '- Lines of the whole species of a card that is one race of it: Greater Snow Goose (card 481, under Anser caerulescens, 3 lines with '
                '49 records); New Zealand Fairy Tern (card 530, under Sternula nereis, 2 lines with 10 records). They are counted apart',
                '- Lines under a name that waits for a person\'s yes (`to be confirmed` in the table of names): Orinoco Goose (card 657, under Oressochen jubatus, '
                '2 lines with 13 records). They are counted apart under the name\'s card and give it no square',
                '- Australian Zebra Finch (card 272) is joined to the name Taeniopygia guttata within the region "mainland Australia and Tasmania" '
                'alone. Inside the region: 402 squares with 2,013 records. Outside the card\'s region: 6 squares with 124 records; they are counted '
                'apart, and are never drawn or added to the card\'s numbers.',
                '- Squares that stood twice for one card (under two keys or two names of the card, or on a line of the world\'s last edge) were made '
                'one: Northern Goshawk (card 178, 1 squares), Spotted Sandpiper (card 227, 1 squares).',
                '- Lines that belong to no card (their name is no card\'s, and their key is no number of the table of keys): 6, under 3 pairs of a '
                'key and a name (`no-card.tsv`).'):
            self.assertIn(said, report)
        # birds.tsv: a card whose only lines are counted apart has no square of its own and no map
        with open(os.path.join(out, 'birds.tsv'), encoding='utf-8') as f:
            birds = {int(r[0]): r for r in (l.rstrip('\n').split('\t') for l in list(f)[1:])}
        self.assertEqual(birds[481][3:8], ['3', '49', 'species of its race', 'no map', 'lines of the whole species'])
        self.assertEqual(birds[657][3:8], ['2', '13', 'name to be confirmed', 'no map', 'lines under a name that waits for a yes'])
        self.assertEqual((birds[272][3:7], birds[100][3:7]), (['402', '2013', 'other name', 'map'], ['3', '15', 'other name', 'falls back']))
        self.assertEqual((birds[178][5], birds[2][5], birds[3][5]), ('name and other name', 'name', ''))
        # joined.tsv: every name and key a card's lines came under; no-card.tsv: the others
        with open(os.path.join(out, 'joined.tsv'), encoding='utf-8') as f:
            joined = [l.rstrip('\n').split('\t') for l in f]
        self.assertEqual(tuple(joined[0]), sightings.JOINED_COLUMNS)
        self.assertEqual([r[2:] for r in joined if r[0] in ('272', '481', '657', '399')], [
            ['Taeniopygia guttata', 'gbif-list', codes_of(272), 'name', '402', '2013', 'made-up counts, not data'],
            ['Taeniopygia guttata', 'gbif-list', codes_of(272), 'name, counted apart: outside the card\'s region', '6', '124', 'made-up counts, not data'],
            ['Phasianus versicolor', 'earlier-request', codes_of(399), 'name', '2', '16', 'made-up counts, not data'],
            ['Anser caerulescens', 'species-of-race', codes_of(481), 'name, counted apart: the whole species of a race', '3', '49', 'made-up counts, not data'],
            ['Oressochen jubatus', 'ebird', codes_of(657), 'name, counted apart: to be confirmed', '2', '13', 'made-up counts, not data']])
        with open(os.path.join(out, 'no-card.tsv'), encoding='utf-8') as f:
            no_card = [l.rstrip('\n').split('\t') for l in f]
        self.assertEqual(sorted(r[1:] for r in no_card[1:]), [['Avis ignota', '2', '6', 'made-up counts, not data'], ['Avis ignota', '3', '9', 'made-up counts, not data'],
                                                             ['Avis incognita', '1', '6', 'made-up counts, not data']])
        self.assertTrue(all(re.fullmatch(r'[0-9A-Z]{4,5}', r[0]) for r in no_card[1:]))
        # a bird's record keeps the keys the file gave for its lines, as text, and the names they came under
        with open(os.path.join(out, 'acorn-woodpecker.json'), encoding='utf-8') as f:
            record = json.load(f)
        self.assertEqual((record['keys'], record['names']), ([codes_of(2)], ['Melanerpes formicivorus']))

    def test_a_table_without_squares_is_read_for_its_names_and_draws_nothing(self):
        got = read(made('probe'), KEYS)
        lines = made_up.probe_lines(argparse.Namespace(seed=made_up.SEED))
        by_name = {name: [l for l in lines if l[1] == name] for _, name in made_up.PROBE_NAMES}
        self.assertEqual((got['form'], got['lines'], got['rows']), ('none', len(lines), {}))
        self.assertEqual(list(under(got, 2, 'Melanerpes formicivorus').values()),
                         [[len(by_name['Melanerpes formicivorus']), sum(l[-1] for l in by_name['Melanerpes formicivorus']), 'name']])
        self.assertEqual(list(under(got, 178, 'Astur gentilis').values()), [[len(by_name['Astur gentilis']), sum(l[-1] for l in by_name['Astur gentilis']), 'name']])
        self.assertEqual([v for v in got['no_card'].values()], [[len(by_name['Avis ignota']), sum(l[-1] for l in by_name['Avis ignota'])]])
        # the records by what stands in each column that says how a record was made
        for column, at in (('license', 2), ('basisofrecord', 3), ('occurrencestatus', 4), ('hascoordinate', 5), ('hasgeospatialissues', 6)):
            want = {}
            for l in lines:
                v = want.setdefault(l[at], [0, 0])
                v[0] += 1
                v[1] += l[-1]
            self.assertEqual(got['tallies'][column], want, column)
        # the command writes the report and the three tables, and no map
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(made('probe'), out, '--cards', 'all')
        self.assertEqual(ran.returncode, 0, ran.stderr)
        self.assertEqual(sorted(os.listdir(out)), ['REPORT.md', 'birds.tsv', 'joined.tsv', 'no-card.tsv'])
        self.assertIn('the table has no squares: the report and the tables were written, and no map can be drawn from such a table', ran.stdout)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        for said in ('- Form: a table without squares (no lat_cell and lon_cell, no cell): it is read for its names and counts.',
                     '## The records by licence and by kind', '### By status (`occurrencestatus`)',
                     '| `DETECTED` | %d | %s |' % (got['tallies']['occurrencestatus']['DETECTED'][0], sightings_words.number(got['tallies']['occurrencestatus']['DETECTED'][1])),
                     'None: the table has no squares, so nothing can be planned or drawn from it.'):
            self.assertIn(said, report)
        with open(os.path.join(out, 'birds.tsv'), encoding='utf-8') as f:
            birds = {int(r[0]): r for r in (l.rstrip('\n').split('\t') for l in list(f)[1:])}
        self.assertEqual((birds[2][5:7], birds[178][5:7], birds[3][6]), (['name', 'no squares'], ['other name', 'no squares'], 'no lines'))


def codes_of(card):
    """The one code the made-up file gives a card's lines (a card with one name and one code)."""
    got = codes_read()
    keys = {key for (_, key) in list(got['joined'].get(card, {})) + list(got['apart'].get(card, {}))}
    assert len(keys) == 1, (card, keys)
    return keys.pop()


class TwoFilesAsOne(unittest.TestCase):
    def test_the_file_of_a_request_that_follows_the_full_one_is_read_with_it(self):
        both = read([made('codes'), made('follow-up')], KEYS)
        first = codes_read()
        self.assertEqual(both['lines'], first['lines'] + 401)
        self.assertEqual([(f['file'], f['lines']) for f in both['files']], [('made-up-codes.zip', first['lines']), ('made-up-follow-up.zip', 401)])
        self.assertEqual((both['file'], both['sha256']), (first['file'], first['sha256']))
        # a card with lines in both files: its own name in the first, another in the second; the squares both gave are one, their records added
        self.assertEqual((list(under(both, 201, 'Picoides borealis').values()), list(under(both, 201, 'Leuconotopicus borealis').values())),
                         ([[200, 800, 'name']], [[200, 600, 'name']]))
        squares = {(lat, lon): records for lat, lon, records, _ in both['rows'][201].squares()}
        self.assertEqual((len(squares), sum(squares.values()), both['merged'][201]), (360, 1400, 40))
        self.assertEqual((squares[(60, -180)], squares[(68, -180)], squares[(69, -161)], squares[(77, -161)]), (4, 7, 7, 3))
        # a card whose lines lie in the second file alone, and the cards of the first
        self.assertEqual((both['from_files'][201], both['from_files'][95], both['from_files'][2], both['from_files'][272]), ([0, 1], [1], [0], [0]))
        self.assertEqual((len(both['rows'][95]), both['rows'][95].total()), (200, 1200))
        self.assertEqual(both['no_card'][(next(k for k, name in both['no_card'] if name == 'Avis secunda'), 'Avis secunda')], [1, 2])
        # every other card is what the first file alone gives it
        for card, rows in first['rows'].items():
            if card != 201:
                self.assertEqual(rows.squares(), both['rows'][card].squares(), card)
        # the same two files in the other order give the same squares
        other = read([made('follow-up'), made('codes')], KEYS)
        self.assertEqual({card: sorted(rows.squares()) for card, rows in other['rows'].items()}, {card: sorted(rows.squares()) for card, rows in both['rows'].items()})

    def test_a_name_with_lines_in_two_files_is_refused_and_named(self):
        with self.assertRaises(Broken) as caught:
            read([made('codes'), made('follow-up', '--clash')], KEYS)
        self.assertEqual(str(caught.exception), 'the name Dryobates pubescens has lines in two files (made-up-codes.zip and made-up-follow-up-clash.zip): '
                         'a square\'s records of one name would be counted twice. A name\'s lines are read from one file')
        # the same file twice, and two files of two shapes
        with self.assertRaises(Broken) as caught:
            read([made('follow-up'), made('follow-up')], KEYS)
        self.assertIn('has lines in two files (made-up-follow-up.zip and made-up-follow-up.zip), and so have 2 more names', str(caught.exception))
        with self.assertRaises(Broken) as caught:
            read([made('codes'), five('cell')], KEYS)
        self.assertIn('are not of one shape (the same columns for the square): they cannot be read as one', str(caught.exception))
        with self.assertRaises(Broken) as caught:
            read([made('codes'), table(['ZZ9Z\tAvis tertia\t1\t1\t1\t1\t1'])], KEYS)
        self.assertIn('are not of one shape (counts of a download in both, or made-up counts in both)', str(caught.exception))
        # a file given twice whose lines carry no name
        nameless = table(['2478133\t76\t-244\t12\t3\t2'], header='specieskey\tlat_cell\tlon_cell\trecords\tyears\tdatasets')
        with self.assertRaises(Broken) as caught:
            read([nameless, nameless], KEYS)
        self.assertEqual(str(caught.exception), 'the file counts.tsv was given twice')
        # two files whose lines carry no name and share a key: the key's lines lie in one file, as a name's do
        head = 'specieskey\tlat_cell\tlon_cell\trecords\tyears\tdatasets'
        one = table(['2478133\t76\t-244\t12\t3\t2', '9ZZ9\t70\t-244\t2\t1\t1'], name='made-up-one.tsv', header=head)
        with self.assertRaises(Broken) as caught:
            read([one, table(['2478133\t76\t-244\t12\t3\t2', '2478133\t77\t-244\t1\t1\t1', '9ZZ9\t71\t-244\t2\t1\t1'], name='made-up-two.tsv', header=head)], KEYS)
        self.assertEqual(str(caught.exception), 'the key 2478133 has lines without a name in two files (made-up-one.tsv and made-up-two.tsv), and so have '
                         '1 more keys: a square\'s records of one key would be counted twice. A key\'s lines are read from one file')
        # two such files that share no key are read as one, and no square's records are added up
        both = read([one, table(['ZZ9Z\t77\t-244\t1\t1\t1'], name='made-up-three.tsv', header=head)], KEYS)
        self.assertEqual((sorted(both['rows']), sorted(both['rows'][2].squares())), ([2], [(76, -244, 12, 3)]))
        # a slip in the second file is said with the file's name
        with self.assertRaises(Broken) as caught:
            read([made('codes'), table(['ZZ9Z\tAvis tertia\t1\t1\t0\t1\t1'], name='made-up-second.tsv')], KEYS)
        self.assertEqual(str(caught.exception), 'made-up-second.tsv: line 2: records is 0; a line stands for at least one record')
        # and the command refuses, writes nothing, and ends with 2
        out = os.path.join(scratch(), 'out')
        ran = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings.py'), made('codes'), made('follow-up', '--clash'), '--keys', KEYS,
                              '--map', MAP, '--out', out], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
        self.assertEqual(ran.returncode, 2)
        self.assertIn('sightings: the file was refused. the name Dryobates pubescens has lines in two files', ran.stderr)
        self.assertFalse(os.path.exists(out))

    def test_a_birds_record_and_credit_name_every_download_its_lines_came_from(self):
        # two downloads: the made-up tables under names that do not say so, each with its own record
        first, second = a_download_of(made('codes'), '0001234-261208123456789', '10.15468/dl.abc123', 'http://creativecommons.org/licenses/by-nc/4.0/legalcode'), \
            a_download_of(made('follow-up'), '0005678-261209123456789', '10.15468/dl.xyz789', 'http://creativecommons.org/licenses/by/4.0/legalcode',
                          created='2026-12-09T08:00:00.000+00:00')
        out = os.path.join(scratch(), 'out')
        ran = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings.py'), first, second, '--keys', KEYS, '--map', MAP, '--out', out,
                              '--cards', '2,95,201'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        one = 'Sightings: GBIF.org (08 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123. Licence: CC BY-NC 4.0 (http://creativecommons.org/licenses/by-nc/4.0/legalcode).'
        two = 'Sightings: GBIF.org (09 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.xyz789. Licence: CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/legalcode).'
        also = [{'file_sha256': sightings_read.sha256_of(second), 'doi': '10.15468/dl.xyz789', 'date': '09 December 2026', 'licence': 'CC BY 4.0',
                 'licence_address': 'http://creativecommons.org/licenses/by/4.0/legalcode'}]
        for slug, lines_from, credits in (('acorn-woodpecker', [0], [one]), ('coopers-hawk', [1], [two]), ('red-cockaded-woodpecker', [0, 1], [one, two])):
            with open(os.path.join(out, slug + '.json'), encoding='utf-8') as f:
                record = json.load(f)
            self.assertEqual((record['file_sha256'], record['doi']), (sightings_read.sha256_of(first), '10.15468/dl.abc123'))
            self.assertEqual((record['also'], record['lines_from']), (also, lines_from), slug)
            self.assertEqual([text for kind, text in record['words']['parts']['credit'] if kind == 'credit'], credits, slug)
            with open(os.path.join(out, slug + '.html'), encoding='utf-8') as f:
                piece = f.read()
            self.assertEqual(re.findall(r'<span data-seen="credit">([^<]*)</span>', piece), credits, slug)
            self.assertEqual(sightings.again(record, LAND)[1], piece)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        for said in ('2 files of one shape, read as one:', '## The download of file 1', '## The download of file 2',
                     '- Citation: GBIF.org (09 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.xyz789'):
            self.assertIn(said, report)
        # every file has its own record: one record for two files, and the three options beside two files, stop the command
        for more, said in ((['--meta', sightings_download.meta_beside(first)], 'Every file of counts has its own record of its download: 2 files were given and 1 records'),
                           (['--date', '9 December 2026', '--doi', '10.15468/dl.abc123', '--licence', 'CC0 1.0'], '--date, --doi and --licence state one download, and 2 files were given')):
            out = os.path.join(scratch(), 'out')
            ran = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings.py'), first if more[0] == '--meta' else a_download(),
                                  second if more[0] == '--meta' else table(['ZZ9Z\tAvis tertia\t1\t1\t1\t1\t1']), '--keys', KEYS, '--map', MAP, '--out', out] + more,
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
            self.assertEqual(ran.returncode, 2, ran.stderr)
            self.assertIn(said, ran.stderr)
            self.assertFalse(os.path.exists(out))


def a_download_of(made_up_zip, key, doi, licence, created='2026-12-08T10:15:30.123+00:00'):
    """A download's two files around the table of a made-up file, under names that do not say that it is made up:
    for the tests of what a map from a download is. (Still made up; nothing is drawn from it outside these tests.)"""
    d = scratch()
    counts = os.path.join(d, 'gbif-%s.zip' % key)
    with zipfile.ZipFile(made_up_zip) as z:
        text = z.read(z.namelist()[0])
    with zipfile.ZipFile(counts, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('%s.csv' % key, text)
    with open(os.path.join(d, 'gbif-%s.meta.json' % key), 'w', encoding='utf-8') as f:
        json.dump(dict(META, key=key, doi=doi, license=licence, created=created), f)
    return counts


class TheRegion(unittest.TestCase):
    # (the place, its latitude and longitude to a hundredth of a degree, and the area of the map base that the middle
    # of the place's square lies in, or None where that middle lies in the sea). The latitudes and longitudes are
    # written from memory; the base's answer for a square's middle is what ties each to its place.
    IN = (('the tip of Cape York', -10.69, 142.53, None), ('Darwin', -12.46, 130.84, None), ('Broome', -17.96, 122.24, 'AU-WA'),
          ('Perth', -31.95, 115.86, 'AU-WA'), ('Adelaide', -34.93, 138.60, 'AU-SA'), ('Melbourne', -37.81, 144.96, 'AU-VIC'),
          ('Sydney', -33.87, 151.21, 'AU-NSW'), ('Brisbane', -27.47, 153.03, None), ('Hobart', -42.88, 147.33, 'AU-TAS'),
          # an island close to the coast lies in the squares of the coast's own boxes
          ('Kangaroo Island', -35.80, 137.20, 'AU-SA'), ('Melville Island', -11.55, 130.90, 'AU-NT'), ('K\'gari', -25.25, 153.15, 'AU-QLD'))
    OUT = (('Kupang, on Timor', -10.18, 123.58, 'ID-NT'), ('Dili, on Timor', -8.56, 125.57, 'su-TLX'), ('Rote', -10.75, 123.10, 'ID-NT'),
           ('Sumba', -9.70, 120.00, 'ID-NT'), ('Merauke, on the south coast of New Guinea', -8.47, 140.33, 'ID-PA'),
           ('Lord Howe Island', -31.55, 159.08, None), ('Norfolk Island', -29.03, 167.95, None), ('Auckland', -36.85, 174.76, None),
           ('Lisbon, in Portugal', 38.72, -9.14, 'su-PRX'), ('San Juan, in Puerto Rico', 18.47, -66.11, 'PRI'),
           # the islands of the strait between the mainland and Tasmania lie between the two boxes' rows
           ('King Island', -39.87, 143.98, None), ('Flinders Island', -40.00, 148.05, None))

    @staticmethod
    def square(lat, lon):
        return int(math.floor(lat * 2)), int(math.floor(lon * 2))

    # The regions there are: the short word a legend says of each, how many boxes it has, and named places inside it and
    # outside it (written as IN and OUT above are)
    REGIONS = {
        REGION: ('Australia', 5, IN, OUT),
        AMERICAS: ('the Americas', 6,
                   (('Anchorage', 61.22, -149.90, 'US-AK'), ('Nome, in Alaska', 64.50, -165.41, 'US-AK'),
                    ('Gambell, on Saint Lawrence Island', 63.78, -171.74, None), ('Adak, in the Aleutian Islands', 51.88, -176.65, 'US-AK'),
                    ('Attu, the last of the Aleutian Islands, beyond the meridian of 180 degrees', 52.90, 173.15, None),
                    ('Qaanaaq, in the north of Greenland', 77.47, -69.23, None), ('Nuuk, in Greenland', 64.18, -51.72, None),
                    ('Ittoqqortoormiit, on the east coast of Greenland', 70.49, -21.97, None),
                    ('St John\'s, on Newfoundland', 47.56, -52.71, 'CA-NL'), ('Hamilton, on Bermuda', 32.29, -64.78, None),
                    ('Tijuana', 32.51, -117.04, None), ('Miami', 25.76, -80.19, 'US-FL'), ('Havana', 23.11, -82.37, None),
                    ('Merida, in Yucatan', 20.97, -89.62, 'MX-YUC'), ('Great Inagua, in the Bahamas', 21.05, -73.35, None),
                    ('Bridgetown, on Barbados', 13.10, -59.61, None), ('Bonaire', 12.20, -68.26, None),
                    ('Puerto Ayora, on the Galapagos Islands', -0.74, -90.31, None), ('Lima', -12.05, -77.04, None),
                    ('Recife', -8.05, -34.90, None), ('Stanley, on the Falkland Islands', -51.70, -57.85, None),
                    ('Ushuaia', -54.80, -68.30, 'ARG'), ('Grytviken, on South Georgia', -54.28, -36.51, 'su-SGG')),
                   (('Honolulu', 21.31, -157.86, None), ('Hilo, on Hawaii', 19.72, -155.09, 'US-HI'), ('Reykjavik', 64.15, -21.94, 'ISL'),
                    ('Isafjordur, in the north-west of Iceland', 66.07, -23.12, None), ('Jan Mayen', 70.98, -8.50, None),
                    ('Flores, the westmost of the Azores', 39.45, -31.19, None), ('Ponta Delgada, on the Azores', 37.74, -25.67, None),
                    ('Praia, on Cape Verde', 14.93, -23.51, None), ('Dakar', 14.69, -17.44, 'SEN'), ('Lisbon, in Portugal', 38.72, -9.14, 'su-PRX'),
                    ('the Camargue, in France', 43.50, 4.50, 'su-FXX'), ('Lake Nakuru, in Kenya', -0.37, 36.08, 'KEN'),
                    ('Georgetown, on Ascension', -7.93, -14.41, None), ('Signy, on the South Orkney Islands', -60.72, -45.60, None),
                    ('Hanga Roa, on Easter Island', -27.15, -109.43, None), ('Uelen, at the east end of Asia', 66.16, -169.81, None),
                    ('Provideniya, in Chukotka', 64.42, -173.23, None), ('Anadyr', 64.73, 177.51, 'RU-CHU'),
                    ('Nikolskoye, on the Commander Islands', 55.20, 165.98, None), ('Sydney', -33.87, 151.21, 'AU-NSW'))),
        AUSTRALIA_AND_NEW_ZEALAND: ('Australia and New Zealand', 8,
                                    IN + (('King Island', -39.87, 143.98, None), ('Flinders Island', -40.00, 148.05, None),
                                          ('Auckland', -36.85, 174.76, None), ('Cape Reinga, at the north end of New Zealand', -34.43, 172.68, None),
                                          ('Gisborne', -38.66, 178.02, None), ('Wellington', -41.29, 174.78, 'NZ-WGN'),
                                          ('Christchurch', -43.53, 172.64, 'NZ-CAN'), ('Invercargill', -46.41, 168.35, 'NZ-STL'),
                                          ('Oban, on Stewart Island', -46.90, 168.13, None), ('Port Ross, on the Auckland Islands', -50.55, 166.25, None),
                                          ('Campbell Island', -52.55, 169.15, None),
                                          ('Waitangi, on Chatham Island, beyond the meridian of 180 degrees', -43.95, -176.56, None)),
                                    tuple(place for place in OUT if place[0] not in ('Auckland', 'King Island', 'Flinders Island')) +
                                    (('Noumea, on New Caledonia', -22.27, 166.45, None), ('Macquarie Island', -54.62, 158.86, None),
                                     ('Raoul Island, in the Kermadec Islands', -29.27, -177.92, None), ('Suva, on Fiji', -18.14, 178.44, None),
                                     ('Port Moresby', -9.44, 147.18, 'su-PNX'), ('Manila', 14.60, 120.98, None), ('London', 51.51, -0.13, 'su-ENG'))),
        SOUTH_EAST_ASIA_TO_AUSTRALIA: ('South-East Asia to Australia', 11,
                                       IN + (('Yangon', 16.84, 96.17, None), ('Myitkyina, in the north of Myanmar', 25.38, 97.40, 'MMR'),
                                             ('Sittwe, on the west coast of Myanmar', 20.15, 92.90, None), ('Bangkok', 13.76, 100.50, 'THA'),
                                             ('Hanoi', 21.03, 105.85, 'VNM'), ('Quang Ngai, in Vietnam', 15.12, 108.80, 'VNM'),
                                             ('Phnom Penh', 11.56, 104.92, 'KHM'), ('Singapore', 1.35, 103.82, None),
                                             ('Medan, on Sumatra', 3.59, 98.67, 'ID-SU'), ('Jakarta', -6.21, 106.85, 'ID-JK'),
                                             ('Denpasar, on Bali', -8.65, 115.22, 'ID-BA'), ('Kuching, on Borneo', 1.55, 110.34, None),
                                             ('Puerto Princesa, on Palawan', 9.74, 118.74, 'PHL'), ('Manila', 14.60, 120.98, None),
                                             ('Basco, on the northmost islands of the Philippines', 20.45, 121.97, None), ('Davao', 7.07, 125.61, None),
                                             ('Makassar', -5.15, 119.43, None), ('Kupang, on Timor', -10.18, 123.58, 'ID-NT'),
                                             ('Dili, on Timor', -8.56, 125.57, 'su-TLX'), ('Ambon', -3.70, 128.18, None),
                                             ('Jayapura', -2.53, 140.72, 'ID-PA'), ('Merauke, on the south coast of New Guinea', -8.47, 140.33, 'ID-PA'),
                                             ('Port Moresby', -9.44, 147.18, 'su-PNX'), ('Lae', -6.73, 147.00, None),
                                             ('Rabaul, on New Britain', -4.20, 152.17, None), ('Alotau', -10.31, 150.46, 'su-PNX'),
                                             ('Port Blair, on the Andaman Islands', 11.67, 92.74, 'IN-AN'), ('Christmas Island', -10.49, 105.63, None),
                                             # a box cannot follow a border over land: a strip of India lies in the box of Myanmar's north
                                             ('Imphal, in the east of India', 24.82, 93.94, 'su-INX')),
                                       tuple(place for place in OUT if place[0] in ('Lord Howe Island', 'Norfolk Island', 'Auckland', 'Lisbon, in Portugal',
                                                                                     'San Juan, in Puerto Rico', 'King Island', 'Flinders Island')) +
                                       (('Kolkata', 22.57, 88.36, 'su-INX'), ('Delhi', 28.61, 77.21, 'su-INX'), ('Colombo', 6.93, 79.86, None),
                                        ('Dhaka', 23.81, 90.41, 'BGD'), ('Chittagong', 22.36, 91.78, None), ('Guwahati, in Assam', 26.14, 91.74, 'su-INX'),
                                        ('Aizawl, in the east of India', 23.73, 92.72, 'su-INX'), ('Kunming', 25.04, 102.71, 'CN-YN'),
                                        ('Nanning', 22.82, 108.32, 'CN-GX'), ('Sanya, on Hainan', 18.25, 109.51, None), ('Haikou, on Hainan', 20.04, 110.34, None),
                                        ('Hong Kong', 22.32, 114.17, None), ('Hengchun, at the south end of Taiwan', 22.00, 120.75, 'TWN'),
                                        ('Koror, on Palau', 7.34, 134.48, None), ('Buka, by Bougainville', -5.43, 154.67, None),
                                        ('Arawa, on Bougainville', -6.23, 155.57, None), ('Honiara', -9.43, 159.95, None),
                                        ('West Island, of the Cocos Islands', -12.19, 96.83, None), ('Dakar', 14.69, -17.44, 'SEN'))),
    }

    def test_the_named_places_are_in_and_out(self):
        import sightings_region
        self.assertEqual(sorted(sightings_region.REGIONS), sorted(self.REGIONS))
        for region, (short, boxes, inside, outside) in sorted(self.REGIONS.items()):
            self.assertEqual((sightings_region.short_of(region), len(sightings_region.boxes_of(region))), (short, boxes), region)
            for places, where in ((inside, True), (outside, False)):
                for name, lat, lon, area in places:
                    sq = self.square(lat, lon)
                    self.assertIs(sightings_region.inside(region, *sq), where, '%s: %s' % (region, name))
                    self.assertEqual(LAND.area_of_square(*sq), area, name)
        # the squares on the two sides of an edge: the last row inside the north edge at 11.0 south, and the first beyond it
        self.assertEqual([sightings_region.inside(REGION, lat, 262) for lat in (-23, -22)], [True, False])
        self.assertEqual([sightings_region.inside(REGION, -60, lon) for lon in (224, 225, 307, 308)], [False, True, True, False])
        self.assertEqual([sightings_region.inside(REGION, lat, 290) for lat in (-89, -88, -82, -81, -80, -79)], [False, True, True, False, False, True])

    # The meridians and the parallels that states end on, by the lands a region's boxes lie over: no edge of a box
    # lies on one. (Australia: the borders of its states. The Americas: Alaska's border with Canada and the meridians
    # between Canada's provinces and between states of the United States that an edge could have met; the parallels of
    # the border between Canada and the United States, of Canada's territories and of states of the United States.)
    STATE_LINES = {REGION: ((129.0, 138.0, 141.0), (-26.0, -29.0)),
                   AUSTRALIA_AND_NEW_ZEALAND: ((129.0, 138.0, 141.0), (-26.0, -29.0)),
                   SOUTH_EAST_ASIA_TO_AUSTRALIA: ((129.0, 138.0, 141.0), (-26.0, -29.0)),   # (and the border across New Guinea lies on 141 east)
                   AMERICAS: ((-141.0, -120.0, -114.0, -111.0, -110.0, -109.0, -104.0, -103.0, -102.0, -100.0),
                              (60.0, 49.0, 46.0, 45.0, 43.0, 42.0, 41.0, 40.0, 37.0, 36.5, 36.0, 35.0, 33.0, 32.0, 31.0))}

    def test_the_boxes_stand_on_whole_and_half_degrees_and_on_no_border_of_a_state(self):
        import sightings_region
        for region in sorted(self.REGIONS):
            short, boxes = sightings_region.REGIONS[region]
            self.assertEqual(len(boxes), self.REGIONS[region][1])
            meridians, parallels = self.STATE_LINES[region]
            for south, north, west, east, what, why in boxes:
                for edge in (south, north, west, east):
                    self.assertEqual(edge * 2, int(edge * 2), what)
                self.assertTrue(-90.0 <= south < north <= 90.0 and -180.0 <= west < east <= 180.0, what)   # and no box lies across the meridian of 180 degrees
                self.assertEqual(sorted(why), ['east', 'north', 'south', 'west'], what)          # every edge has its reason
                self.assertTrue(all(reason.strip() for reason in why.values()), what)
                self.assertFalse({west, east} & set(meridians), what)
                self.assertFalse({south, north} & set(parallels), what)
            self.assertEqual(len(sightings_region.squares_of(region)),
                             sum((n - s) * (e - w) for s, n, w, e in sightings_region.boxes_of(region)), region)   # no two boxes share a square
        # nothing of a region is drawn: no program that draws reads it
        for name in ('sightings_draw.py', 'sightings_rule.py', 'sightings_grid.py', 'sightings_land.py'):
            with open(os.path.join(HERE, name), encoding='utf-8') as f:
                self.assertNotIn('sightings_region', f.read(), name)

    def test_the_boxes_hold_what_the_map_base_draws_of_the_mainland_and_tasmania_and_no_other_land(self):
        import sightings_region
        squares = sightings_region.squares_of(REGION)
        # every square whose middle the base gives Australia lies in a box, and no square of a box has its middle in another country
        self.assertEqual(LAND.squares_of('AUS') - squares, set())
        others = {LAND.country_of(LAND.area_of_square(*sq)) for sq in squares if LAND.area_of_square(*sq)}
        self.assertEqual(others, {'AUS'})
        # the outline's own numbers, which the reasons of the edges state: the two largest rings of Australia's coast
        rings = sorted((ring for ring, _ in LAND.paths['a-AUS'][1]), key=len, reverse=True)[:2]
        points = [[(P.lat(y), x / P.units + P.central) for x, y in ring] for ring in rings]
        mainland, tasmania = points

        def north(west, east):
            return max(lat for lat, lon in mainland if west <= lon < east)

        got = (min(lon for _, lon in mainland), max(lon for _, lon in mainland), min(lat for lat, _ in mainland),
               north(112.5, 127.5), north(127.5, 142.0), north(142.0, 144.0), north(144.0, 154.0),
               min(lon for _, lon in tasmania), max(lon for _, lon in tasmania), min(lat for lat, _ in tasmania), max(lat for lat, _ in tasmania))
        want = (113.18, 153.60, -39.14, -13.74, -11.18, -10.71, -14.24, 144.65, 148.34, -43.61, -40.67)
        for a, b in zip(got, want):
            self.assertAlmostEqual(a, b, delta=0.006)
        said = ' '.join(reason for box in sightings_region.REGIONS[REGION][1] for reason in box[5].values())
        for number in ('113.18', '153.60', '39.14', '13.74', '11.18', '10.71', '14.24', '144.65', '148.34', '43.61', '40.67'):
            self.assertIn(number, said)

    @staticmethod
    def outline(areas, south=-90.0, north=90.0, west=-180.0, east=180.0):
        """(southmost, northmost, westmost, eastmost) of the points that the outlines of some areas of the map base have
        inside a window, in degrees; a longitude runs from -180 to 180. An area is a country, a part of one or a state."""
        points = []
        for area in areas.split():
            for path in (['a-' + area] if 'a-' + area in LAND.paths else LAND.areas[area]['leaves']):
                for ring, _ in LAND.paths[path][1]:
                    for x, y in ring:
                        lat, lon = P.lat(y), x / P.units + P.central
                        lon = lon - 360.0 if lon >= 180.0 else lon
                        if south <= lat <= north and west <= lon <= east:
                            points.append((lat, lon))
        return (min(p[0] for p in points), max(p[0] for p in points), min(p[1] for p in points), max(p[1] for p in points))

    def said_of(self, region, numbers):
        """The numbers of the outline that the reasons of a region's edges state: each is the outline's, and each is said."""
        import sightings_region
        said = ' '.join(reason for box in sightings_region.REGIONS[region][1] for reason in box[5].values())
        for got, want in numbers:
            self.assertAlmostEqual(abs(got), float(want), delta=0.006, msg=want)
            self.assertIn(want, said)

    def test_the_boxes_of_the_americas_hold_what_the_map_base_draws_of_them_and_no_other_land(self):
        import sightings_region
        squares = sightings_region.squares_of(AMERICAS)
        # every square whose middle the base gives a land of the Americas lies in a box, and no square of a box has its
        # middle in a land that is none of theirs
        theirs = {path[2:] for path in LAND.areas['un-americas']['leaves']}
        table = {}
        for path in LAND.order:
            for sq in LAND.squares_of_path(path):
                table.setdefault(sq, path[2:])
        of_the_americas = {sq for sq, area in table.items() if area in theirs or LAND.country_of(area) in theirs}
        self.assertGreater(len(of_the_americas), 20000)
        self.assertEqual(of_the_americas - squares, set())
        self.assertEqual({area for sq, area in table.items() if sq in squares and sq not in of_the_americas}, set())
        # Hawaii and Easter Island are no land of the Americas in the base, and no box holds a square of theirs
        self.assertFalse({'US-HI', 'su-CHP'} & theirs)
        o = self.outline
        self.said_of(AMERICAS, (
            (o('GRL')[1], '83.60'), (o('GRL')[3], '11.43'), (o('GRL', north=67.5)[3], '33.29'), (o('GRL', north=64.0)[3], '40.55'),
            (o('ISL')[1], '66.53'), (o('ISL')[2], '24.48'), (o('su-NJM')[2], '9.10'),
            (o('US-AK', south=64.0)[2], '168.09'), (o('US-AK', north=64.0, east=0.0)[2], '178.17'),
            (o('RUS', east=0.0)[3], '169.73'), (o('RUS', east=0.0)[0], '64.28'), (o('RUS', north=64.0, west=0.0)[3], '179.57'),
            (o('USA', west=0.0)[0], '51.38'), (o('USA', west=0.0)[1], '53.01'), (o('USA', west=0.0)[2], '172.49'),
            (o('RUS', south=53.0, north=56.5, west=164.0, east=172.0)[3], '168.08'),
            (o('CAN', south=40.0, north=60.0, west=-60.0)[3], '52.65'), (o('su-PAZ')[2], '31.28'), (o('CPV')[2], '25.34'), (o('CPV')[0], '14.83'),
            (o('US-HI')[0], '18.96'), (o('US-HI')[1], '22.22'), (o('US-HI')[3], '154.80'), (o('MEX')[2], '118.40'),
            (o('su-ECG')[2], '91.65'), (o('su-CHP')[2], '109.43'), (o('su-CHL')[0], '55.89'), (o('su-SGX')[0], '58.49'), (o('su-SGX')[3], '26.26'),
            (o('su-ATS')[1], '60.52'), (o('su-BAC')[2], '14.41')))

    def test_the_boxes_of_australia_and_new_zealand_hold_what_the_map_base_draws_of_them_and_no_other_land(self):
        import sightings_region
        squares = sightings_region.squares_of(AUSTRALIA_AND_NEW_ZEALAND)
        # the boxes of the mainland and Tasmania are the first region's own; then the box of the strait between them, whose
        # islands the first region leaves out, and the two of New Zealand
        self.assertEqual(sightings_region.boxes_of(AUSTRALIA_AND_NEW_ZEALAND)[:5], sightings_region.boxes_of(REGION))
        self.assertEqual(sightings_region.boxes_of(AUSTRALIA_AND_NEW_ZEALAND)[5:], [(-81, -79, 287, 297), (-106, -68, 331, 360), (-89, -87, -354, -351)])
        # every square whose middle the base gives Australia or New Zealand lies in a box, and no square of a box has its
        # middle in another country
        self.assertGreater(len(LAND.squares_of('NZL')), 100)
        self.assertEqual((LAND.squares_of('AUS') | LAND.squares_of('NZL')) - squares, set())
        self.assertEqual({LAND.country_of(LAND.area_of_square(*sq)) for sq in squares if LAND.area_of_square(*sq)}, {'AUS', 'NZL'})
        o = self.outline
        self.said_of(AUSTRALIA_AND_NEW_ZEALAND, (
            (o('NZL', north=-30.0, west=0.0)[0], '52.57'), (o('NZL', north=-30.0, west=0.0)[1], '34.43'),
            (o('NZL', north=-30.0, west=0.0)[2], '165.89'), (o('NZL', north=-30.0, west=0.0)[3], '178.54'),
            (o('NZL', south=-47.5, north=-34.0, west=0.0)[2], '166.49'),
            (o('NZL', north=-40.0, east=0.0)[0], '44.33'), (o('NZL', north=-40.0, east=0.0)[1], '43.72'),
            (o('NZL', north=-40.0, east=0.0)[2], '176.85'), (o('NZL', north=-40.0, east=0.0)[3], '176.12'),
            (o('NFK')[0], '29.09'), (o('su-AUM')[1], '54.47'), (o('su-AUM')[3], '158.96'),
            (o('AUS', south=-40.5, north=-39.5, west=143.0, east=149.0)[2], '143.84'), (o('AUS', south=-40.5, north=-39.5, west=143.0, east=149.0)[3], '148.47')))
        # the squares on the two sides of the meridian of 180 degrees: New Zealand's box ends at it, and the Chatham
        # Islands' lies beyond it, with one column more than the base draws of them
        self.assertEqual([sightings_region.inside(AUSTRALIA_AND_NEW_ZEALAND, -88, lon) for lon in (359, -360, -355, -354, -353, -352, -351)],
                         [True, False, False, True, True, True, False])
        # the strait's two rows, between the mainland's boxes and Tasmania's
        self.assertEqual([sightings_region.inside(AUSTRALIA_AND_NEW_ZEALAND, lat, 290) for lat in (-89, -88, -82, -81, -80, -79)], [False] + [True] * 5)
        self.assertEqual([sightings_region.inside(AUSTRALIA_AND_NEW_ZEALAND, -80, lon) for lon in (286, 287, 296, 297)], [False, True, True, False])

    def test_the_boxes_from_south_east_asia_to_australia_hold_what_the_map_base_draws_of_those_lands(self):
        import sightings_region
        squares = sightings_region.squares_of(SOUTH_EAST_ASIA_TO_AUSTRALIA)
        # the six boxes of South-East Asia and New Guinea, and after them the first region's own
        self.assertEqual(sightings_region.boxes_of(SOUTH_EAST_ASIA_TO_AUSTRALIA)[6:], sightings_region.boxes_of(REGION))
        # The lands: the base's area of South-Eastern Asia, the main part of Papua New Guinea, and Australia
        theirs = {path[2:] for path in LAND.areas['sub-south-eastern-asia']['leaves']} | {'su-PNX', 'AUS'}
        table = {}
        for path in LAND.order:
            for sq in LAND.squares_of_path(path):
                table.setdefault(sq, path[2:])
        of_the_region = {sq for sq, area in table.items() if area in theirs or LAND.country_of(area) in theirs}
        self.assertGreater(len(of_the_region), 4000)
        self.assertEqual(of_the_region - squares, set())                       # every square of those lands lies in a box
        self.assertEqual({area for sq, area in table.items() if sq in squares and area == 'su-PNB'}, set())   # and none of Bougainville's
        # A box cannot follow a border over land. What the boxes hold of other lands is a strip of India, of Bangladesh
        # and of China, all of it north of 21 north and west of 108 east, where the first two boxes lie
        strip = {sq: area for sq, area in table.items() if sq in squares and sq not in of_the_region}
        self.assertEqual({LAND.country_of(area) for area in strip.values()}, {'IND', 'BGD', 'CHN', 'B00'})
        self.assertTrue(all(lat >= 42 and 184 <= lon < 216 for lat, lon in strip), sorted(strip)[:5])
        self.assertLess(len(strip), 130)
        o = self.outline
        self.said_of(SOUTH_EAST_ASIA_TO_AUSTRALIA, (
            (o('MMR')[1], '28.52'), (o('MMR', south=23.5)[2], '93.31'), (o('MMR', south=23.5)[3], '98.84'), (o('MMR')[2], '92.18'),
            (o('IDN')[0], '10.91'), (o('VNM')[1], '23.35'), (o('VNM', south=18.0)[3], '107.97'), (o('VNM', west=108.0)[1], '16.33'),
            (o('CHN', north=21.0)[0], '18.22'), (o('CHN', north=21.0)[3], '111.01'),
            (o('PHL')[1], '20.84'), (o('PHL')[3], '126.58'), (o('TWN')[0], '21.93'),
            (o('su-PNX', east=144.0)[0], '9.32'), (o('IDN', west=127.0)[1], '2.60'), (o('PLW')[0], '3.03'),
            (o('su-PNX')[0], '11.63'), (o('su-PNX')[3], '154.28'), (o('su-PNB')[2], '154.54')))
        # the edge that parts the two birds lies on no border and in the gap its reason states: 92.0 east, between 86.0 and 98.5
        west = min(box[2] for box in sightings_region.REGIONS[SOUTH_EAST_ASIA_TO_AUSTRALIA][1])
        self.assertEqual(west, 92.0)
        said = sightings_region.REGIONS[SOUTH_EAST_ASIA_TO_AUSTRALIA][1][1][5]['west']
        gap = re.search(r'end at ([\d.]+) east on the side of India and begin again at ([\d.]+) east, a gap ([\d.]+) degrees wide', said)
        self.assertTrue(gap and float(gap.group(1)) < west < float(gap.group(2)), said)
        self.assertEqual(float(gap.group(2)) - float(gap.group(1)), float(gap.group(3)))

    def test_the_australasian_pipits_own_name_is_joined_for_australia_and_new_zealand_alone(self):
        # Made-up lines under the card's own name: in Australia, on both sides of the meridian in New Zealand, and in
        # other lands (England, the Philippines, New Guinea). The card gets the first alone.
        here = ((-68, 302, 9), (-83, 349, 6), (-88, -354, 4))                   # Sydney, Wellington, the Chatham Islands
        there = ((103, -1, 8), (29, 241, 5), (-19, 294, 3))                     # London, Manila, Port Moresby
        lines = ['PIP1\tAnthus novaeseelandiae\t%d\t%d\t%d\t3\t2' % sq for sq in here + there]
        got = read(table(lines), KEYS)
        self.assertEqual(sorted(got['rows'][264].squares()), sorted(sq + (3,) for sq in here))
        self.assertEqual(got['joined'], {264: {('Anthus novaeseelandiae', 'PIP1'): [3, 19, 'name']}})
        self.assertEqual(got['apart'], {264: {('Anthus novaeseelandiae', 'PIP1'): [3, 16, 'outside the card\'s region']}})
        self.assertEqual(sightings_words.filed_under_line('Anthus novaeseelandiae', AUSTRALIA_AND_NEW_ZEALAND),
                         'records filed under A. novaeseelandiae, Australia and New Zealand only')

    def test_a_region_over_the_meridian_of_180_degrees_has_a_box_on_each_side_of_it(self):
        import sightings_region
        # the squares on the two sides of the meridian, in the row of the Aleutian Islands: the last square before it
        # (lon_cell 359, which ends at 180 east) and the first after it (lon_cell -360, which begins at 180 west)
        self.assertEqual([sightings_region.inside(AMERICAS, 104, lon) for lon in (343, 344, 359, -360, -359)], [False, True, True, True, True])
        # south of that row's box the far side of the meridian is out, and the near side is in
        self.assertEqual([sightings_region.inside(AMERICAS, 100, lon) for lon in (359, -360)], [False, True])
        boxes = sightings_region.boxes_of(AMERICAS)
        self.assertEqual(sorted(box for box in boxes if box[3] == 360 or box[2] == -360), [(60, 128, -360, -63), (102, 107, 344, 360)])
        # a box across the meridian is refused: its west edge would lie east of its east edge, or an edge outside the world
        whole = sightings_region.REGIONS[AMERICAS]
        try:
            for west, east in ((172.0, -168.5), (172.0, 191.5), (-191.5, -168.5)):
                sightings_region.REGIONS[AMERICAS] = (whole[0], ((51.0, 53.5, west, east, 'a box across the meridian', {}),))
                with self.assertRaises(ValueError) as caught:
                    sightings_region.boxes_of(AMERICAS)
                self.assertIn('no box lies across the meridian of 180 degrees', str(caught.exception))
        finally:
            sightings_region.REGIONS[AMERICAS] = whole
        # a record at 180 degrees exactly is read as the square that begins at 180 west: a line of the card's own name
        # there, in the row of the Aleutian Islands, is the card's, and the same line a row further south is not
        lines = ['FL1A\tPhoenicopterus ruber\t104\t360\t5\t2\t1', 'FL1A\tPhoenicopterus ruber\t104\t359\t4\t2\t1',
                 'FL1A\tPhoenicopterus ruber\t100\t359\t3\t2\t1']
        got = read(table(lines), KEYS)
        self.assertEqual(sorted(got['rows'][601].squares()), [(104, -360, 5, 2), (104, 359, 4, 2)])
        self.assertEqual(got['apart'], {601: {('Phoenicopterus ruber', 'FL1A'): [1, 3, 'outside the card\'s region']}})

    def test_a_name_joined_for_a_region_gives_the_card_its_squares_inside_and_counts_the_others_apart(self):
        got = codes_read()
        code = codes_of(272)
        inside = set((lat, lon, records, years) for lat, lon, records, years in made_up.REGION_INSIDE + made_up.REGION_EDGE_IN)
        self.assertEqual(set(got['rows'][272].squares()), inside)
        self.assertEqual((len(inside), sum(s[2] for s in inside)), (402, 2013))
        self.assertEqual(got['joined'][272], {('Taeniopygia guttata', code): [402, 2013, 'name']})
        outside = made_up.REGION_EDGE_OUT + made_up.REGION_OUT
        self.assertEqual(got['apart'][272], {('Taeniopygia guttata', code): [len(outside), sum(s[2] for s in outside), 'outside the card\'s region']})
        self.assertEqual((len(outside), sum(s[2] for s in outside)), (6, 124))
        # without the region in the table the name is joined everywhere: the eight squares more are the card's
        everywhere = read(made('codes'), KEYS, names_path=a_names_table(lambda rows: next(row for row in rows if row[2] == 'Taeniopygia guttata').__setitem__(6, '')))
        self.assertEqual((len(everywhere['rows'][272]), everywhere['rows'][272].total(), 272 in everywhere['apart']), (408, 2137, False))
        # a table without squares cannot say where a line lies: the lines of such a name are counted apart
        probe = read(table(['ZZ9Z\tTaeniopygia guttata\tCC0_1_0\t7'], header='specieskey\tspecies\tlicense\trecords'), KEYS)
        self.assertEqual((probe['apart'], probe['joined']),
                         ({272: {('Taeniopygia guttata', 'ZZ9Z'): [1, 7, 'no square to say whether it lies in the card\'s region']}}, {}))

    def test_a_cards_own_name_can_be_joined_for_a_region_alone_and_its_row_says_why(self):
        name = 'Melanerpes formicivorus'                                    # card 2: its own name, joined everywhere as the table stands
        said = 'keys.tsv, the card\'s scientific name | made up for this test: the name holds a second bird outside the region'

        def for_the_region(source):
            def change(rows):
                row = next(row for row in rows if row[2] == name)
                self.assertEqual((row[3], row[5], row[6]), ('card', 'yes', ''))
                row[6], row[7] = REGION, source
            return change

        # the squares of the made-up finch, inside the region and outside it, under the card's own name
        inside = made_up.REGION_INSIDE + made_up.REGION_EDGE_IN
        outside = made_up.REGION_EDGE_OUT + made_up.REGION_OUT
        counts = table(['OWN1\t%s\t%d\t%d\t%d\t%d\t1' % ((name,) + sq) for sq in inside + outside], name='made-up-own-name.tsv')
        got = read(counts, KEYS)
        self.assertEqual((len(got['rows'][2]), got['rows'][2].total(), got['apart']), (408, 2137, {}))      # the card's everywhere
        now = read(counts, KEYS, names_path=a_names_table(for_the_region(said)))
        self.assertEqual(set(now['rows'][2].squares()), set(inside))
        self.assertEqual(now['joined'], {2: {(name, 'OWN1'): [402, 2013, 'name']}})
        self.assertEqual(now['apart'], {2: {(name, 'OWN1'): [6, 124, 'outside the card\'s region']}})
        # the row says why: without a second ground in its source a card's own name is joined for no region
        with self.assertRaises(Broken) as caught:
            read(counts, KEYS, names_path=a_names_table(for_the_region('keys.tsv, the card\'s scientific name')))
        self.assertIn('the own name of card 2 is joined for one region alone, and its source does not say why (a second ground, after " | ")',
                      str(caught.exception))
        # the command: the card's map holds the squares inside, its record says the name and the region, and its legend has the line
        out = os.path.join(scratch(), 'out')
        ran = run_the_command(counts, out, '--cards', '2', '--names', a_names_table(for_the_region(said)))
        self.assertEqual(ran.returncode, 0, ran.stderr)
        with open(os.path.join(out, 'acorn-woodpecker.json'), encoding='utf-8') as f:
            record = json.load(f)
        line = 'records filed under M. formicivorus, Australia only'
        self.assertEqual((record['filed_under'], record['words']['filed_under'], record['names'], record['records']),
                         ([{'name': name, 'region': REGION}], [line], [name], 2013))
        with open(os.path.join(out, 'acorn-woodpecker.html'), encoding='utf-8') as f:
            self.assertEqual(f.read().count(line), 1)
        with open(os.path.join(out, 'REPORT.md'), encoding='utf-8') as f:
            report = f.read()
        self.assertIn('- Acorn Woodpecker (card 2) is joined to the name Melanerpes formicivorus within the region "%s" alone. Inside the region: '
                      '402 squares with 2,013 records. Outside the card\'s region: 6 squares with 124 records; they are counted apart' % REGION, report)

    def test_the_legend_of_such_a_map_says_under_which_name_the_records_are_filed(self):
        out = codes_run()
        line = 'records filed under T. guttata, Australia only'
        self.assertEqual(sightings_words.filed_under_line('Taeniopygia guttata', REGION), line)
        with open(os.path.join(out, 'australian-zebra-finch.json'), encoding='utf-8') as f:
            record = json.load(f)
        self.assertEqual((record['filed_under'], record['words']['filed_under'], record['names']),
                         ([{'name': 'Taeniopygia guttata', 'region': REGION}], [line], ['Taeniopygia guttata']))
        self.assertEqual((record['hexagons'] > 8, record['records']), (True, 2013))
        with open(os.path.join(out, 'australian-zebra-finch.html'), encoding='utf-8') as f:
            piece = f.read()
        # one more line of the legend, under its title and before its steps
        self.assertIn('data-label>Records in a hexagon</p><p class="seen-key-title" data-label>%s</p><ul class="seen-key"' % line, piece)
        self.assertEqual(piece.count(line), 1)
        self.assertEqual(sightings.again(record, LAND)[1], piece)
        # the hexagons hold the squares inside the region and no record from outside it
        self.assertEqual(sum(h[2] for h in record['drawn']) + record['records_left_out'] + record['records_beyond'], 2013)
        # no other bird's piece or record has such a line
        for name in sorted(os.listdir(out)):
            if name.endswith(('.html', '.json')) and not name.startswith('australian-zebra-finch'):
                with open(os.path.join(out, name), encoding='utf-8') as f:
                    self.assertNotIn('filed', f.read(), name)
        # the line is a fixed word of the approved list, and the list has such a line for exactly the names the table joins for a region
        with open(os.path.join(HERE, 'labels-approved.txt'), encoding='utf-8') as f:
            approved = f.read().split('\n')
        want = sorted(sightings_words.filed_under_line(row[2], row[6]) for row in names_rows()[1:] if row[6])
        self.assertEqual(sorted(l for l in approved if l.startswith('records filed under ')), want)
        self.assertEqual(want, sorted(self.LINES))
        # and they are the list's last lines, each added at the list's end when its name was joined
        self.assertEqual(approved[-len(want) - 1:], list(self.LINES) + [''])

    # The legend's line of every name the table joins for a region alone, in the order they were added to the list
    LINES = ('records filed under T. guttata, Australia only', 'records filed under P. ruber, the Americas only',
             'records filed under A. novaeseelandiae, Australia and New Zealand only',
             'records filed under M. javanica, South-East Asia to Australia only')


class TheRequest(unittest.TestCase):
    def run_it(self, *args):
        return subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings_request.py')] + list(args),
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)

    def test_the_full_request_is_the_first_downloads_with_two_changes(self):
        import sightings_request
        ran = self.run_it()
        self.assertEqual(ran.returncode, 0, ran.stderr)
        sql = ran.stdout
        self.assertTrue(sql.endswith('\n') and '\n' not in sql[:-1])
        names = sorted(row[2] for row in names_rows()[1:] if row[4] == 'yes')
        # the first download's request, word for word, with exactly two changes: the status, and the birds by name alone
        want = RUN_REQUEST.replace("occurrencestatus = 'PRESENT'", "occurrencestatus = 'DETECTED'")
        bracket = re.search(r"\( specieskey IN \([^()]*\) OR species IN \([^()]*\) \)", want)
        want = want[:bracket.start()] + 'species IN (%s)' % ', '.join("'%s'" % name for name in names) + want[bracket.end():]
        self.assertEqual(sql[:-1], want)
        self.assertEqual((len(names), len(set(names)), sql.count("'PRESENT'"), sql.count('specieskey IN')), (753, 753, 0, 0))
        self.assertEqual(re.findall(r"species IN \(('.*?')\)", sql)[0].split(', '), ["'%s'" % name for name in names])
        # what the maps say rests on it: it counts from 2000 on and leaves eBird in
        self.assertEqual(sightings_download.held_to(sql, True)[:2], ['The request does not leave eBird\'s dataset out: eBird\'s records are counted, and no map says otherwise.',
                                                                    'The request counts from the year 2000 on, as the maps\' heading says.'])
        self.assertEqual(sightings_request.sql_of(names), sql[:-1])
        # never a species that a card is one race of where that species is another card's bird
        self.assertIn("'Phasianus versicolor'", sql)
        self.assertEqual(sql.count("'Phasianus colchicus'"), 1)                          # card 503's own name, once
        # the file a person sends
        sent = json.loads(self.run_it('--json').stdout)
        self.assertEqual((list(sent), sent['sql'], sent['format'], sent['sendNotification'], sent['notificationAddresses']),
                         (['sendNotification', 'notificationAddresses', 'format', 'sql'], sql[:-1], 'SQL_TSV_ZIP', True, ['<the e-mail address of the GBIF account>']))

    def test_a_request_that_follows_it_names_only_the_given_cards_and_no_name_the_full_one_asks(self):
        rows = names_rows()[1:]
        full = {row[2] for row in rows if row[4] == 'yes'}
        later = {row[2] for row in rows if row[4] == 'follow-up'}
        self.assertFalse(full & later)

        def names_in(sql):
            return re.findall(r"species IN \(('.*?')\)", sql)[0].replace("'", '').split(', ')

        # the given cards alone, with the names a follow-up asks: card 95 and card 100 have one each
        ran = self.run_it('--cards', '95,100', '--other-names')
        self.assertEqual((ran.returncode, names_in(ran.stdout)), (0, ['Astur cooperii', 'Dryobates pubescens']))
        # without the flag: the same cards' names of the full request
        ran = self.run_it('--cards', '95,100,178')
        self.assertEqual(names_in(ran.stdout), ['Accipiter cooperii', 'Accipiter gentilis', 'Astur gentilis', 'Picoides pubescens'])
        # every further name, for every card
        ran = self.run_it('--other-names')
        self.assertEqual(names_in(ran.stdout), sorted(later))
        self.assertTrue(set(names_in(ran.stdout)).isdisjoint(full))
        # around the names the text is the full request's
        whole = self.run_it().stdout
        cut = lambda sql: re.sub(r"species IN \('.*?'\)", 'species IN ()', sql)
        self.assertEqual(cut(ran.stdout), cut(whole))
        # a card with no further name, a card that is none, and a word that is no number: one sentence, and nothing printed
        for args, said in ((('--cards', '2', '--other-names'), 'the table of names has no name that a request that follows the full one asks for these cards.'),
                           (('--cards', '2,9999'), 'there is no card 9999 in the table of keys.'),
                           (('--cards', 'two'), '--cards takes the numbers of cards divided by commas; it was given "two".')):
            ran = self.run_it(*args)
            self.assertEqual((ran.returncode, ran.stdout, ran.stderr.strip()), (2, '', 'sightings_request: nothing was written. ' + said))


class TheNamesOfGbifsList(unittest.TestCase):
    def test_it_proposes_names_for_the_cards_without_a_line_and_joins_nothing(self):
        with open(NAMES, 'rb') as f:
            before = f.read()
        out = os.path.join(scratch(), 'proposal.tsv')
        ran = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings_names.py'), made('names-list'), '--run', codes_run(), '--out', out],
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
        self.assertEqual(ran.returncode, 0, ran.stderr)
        listed = {name: (code, family, records) for code, name, _, family, records in made_up.names_lines(argparse.Namespace(seed=made_up.SEED))}
        with open(out, encoding='utf-8') as f:
            rows = [l.rstrip('\n').split('\t') for l in f]
        import sightings_names
        self.assertEqual(tuple(rows[0]), sightings_names.COLUMNS)
        by_card = {}
        for row in rows[1:]:
            by_card.setdefault(int(row[0]), []).append(row[3:])

        def line(what, name, kind='', asked='', joined=''):
            code, family, records = listed[name]
            return [what, name, code, family, str(records), kind, asked, joined]

        # a card without a line whose own name the list holds, and a name of no card in its genus
        self.assertEqual(by_card[3], [['no lines'] + line('a name of the card\'s own', 'Recurvirostra americana', 'card', 'yes', 'yes'),
                                      ['no lines'] + line('a name in the card\'s genus', 'Recurvirostra ficta')])
        # a card whose only lines wait for a yes: the name that no request asks for, with what the table says of it
        self.assertEqual(by_card[657], [['no map'] + line('a name of the card\'s own', 'Oressochen jubatus', 'ebird', 'no', 'no (to be confirmed)')])
        # a card the list has a name for that a request following the full one asks, and that is joined
        self.assertEqual(by_card[95], [['no lines'] + line('a name of the card\'s own', 'Astur cooperii', 'gbif-list', 'follow-up', 'yes')])
        # a card the list holds nothing for
        self.assertEqual(by_card[4], [['no lines', 'nothing in the list', '', '', '', '', '', '', '']])
        # a card with lines of its own is not in the table, though the list holds its name and a name in its genus
        self.assertNotIn(2, by_card)
        self.assertNotIn('Melanerpes formicivorus', {row[5] for row in rows[1:]})
        # a name of no card's genus is proposed for no card
        self.assertNotIn('Avis ignota', {row[5] for row in rows[1:]})
        self.assertIn('the list holds 10 lines and 10 names (0 lines without a name; 0 names under two keys)', ran.stdout)
        self.assertIn('A proposal: nothing is joined by it.', ran.stdout)
        # nothing was joined: the table of names is what it was
        with open(NAMES, 'rb') as f:
            self.assertEqual(f.read(), before)
        # a folder that is no run, and a file that is no list
        for args, said in (((made('names-list'), '--run', scratch(), '--out', out), 'holds no birds.tsv'),
                           ((made('probe'), '--run', codes_run(), '--out', os.path.join(scratch(), 'p.tsv')), None)):
            ran = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'sightings_names.py')] + list(args),
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
            if said:
                self.assertEqual(ran.returncode, 2)
                self.assertIn(said, ran.stderr)
            self.assertNotIn('Traceback', ran.stderr)


# ---------------------------------------------------------------- the files themselves

class TheFiles(unittest.TestCase):
    def test_no_file_names_a_place_on_a_machine_or_how_the_work_was_shared_out(self):
        never = re.compile('|'.join(('/ho' + 'me/', '/fa' + 'st/', '/lo' + 'cal/', '/t' + 'mp/', 'fun-' + 'orch', r'\borch' + r'estrator\b', r'\bhand' + r'book\b',
                                     r'\bla' + r'nes?\b', r'\bcoord' + r'inator\b', r'\bbri' + r'ef\b', r'\bbuil' + r'der\b')), re.I)
        seen = 0
        for folder, _, names in os.walk(HERE):
            if '__pycache__' in folder:
                continue
            for name in names:
                if name.endswith(('.pyc', '.png', '.zip')) or name == 'TEST-RED.txt':
                    continue
                with open(os.path.join(folder, name), encoding='utf-8') as f:
                    text = f.read()
                seen += 1
                found = never.search(text)
                self.assertIsNone(found, '%s: %r' % (name, found.group(0) if found else ''))
        self.assertGreater(seen, 8)


if __name__ == '__main__':
    try:
        unittest.main(verbosity=2)
    finally:
        for folder in _scratch:
            shutil.rmtree(folder, ignore_errors=True)
