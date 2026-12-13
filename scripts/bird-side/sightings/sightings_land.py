#!/usr/bin/env python3
"""sightings_land.py: the map's files, and which named area a point of the map lies in.

    from sightings_land import Land

    land = Land(folder)            the folder with base.svg, areas.json and frames.json
    land.area_at(x, y)             the id of the finest area of the base that holds the point, or None on the sea
    land.area_of_square(a, b)      the same for the middle of the square (lat_cell a, lon_cell b), from a table
    land.squares_of(area_id)       the half-degree squares whose middle lies in the area

The base draws each area as one path of straight lines (M, l, z, in tenths of a unit). A point lies in an area
when it lies inside an odd number of the path's rings. States and the parts of a country lie over their country:
they are asked first, so a point in California is California and not the United States.

Standard library only. No request. Nothing is written.
"""
import json
import os
import re

from sightings_grid import LAT_CELLS, LON_CELLS, Projection

BASE_FROM, BASE_TO = '<!--base-->', '<!--/base-->'
_GROUP = re.compile(r'<g class="(coast|land|over)" transform="scale\(\.1\)">(.*?)</g>', re.S)
_PATH = re.compile(r'<path id="([^"]+)" d="([^"]*)"/>')
_RING = re.compile(r'M([-\d ]+)l([-\d ]*)z')
_NUMBER = re.compile(r'-?\d+')


def map_dir(named=None):
    """The folder of the map's files: the one named, or BIRD_MAP_DIR, or ../map and ../../map beside this file."""
    here = os.path.dirname(os.path.abspath(__file__))
    for d in (named, os.environ.get('BIRD_MAP_DIR'), os.path.join(here, '..', 'map'), os.path.join(here, '..', '..', 'map')):
        if d and os.path.exists(os.path.join(d, 'areas.json')):
            return os.path.normpath(d)
    raise SystemExit('the map\'s files (base.svg, areas.json, frames.json) were not found: name their folder with --map or BIRD_MAP_DIR')


def rings_of(d):
    """The rings of a path of the base, in units of the map."""
    rings = []
    for m in _RING.finditer(d):
        start = _NUMBER.findall(m.group(1))
        if len(start) != 2:
            raise ValueError('a ring of the base that does not begin at one point')
        x, y = int(start[0]), int(start[1])
        ring = [(x / 10.0, y / 10.0)]
        steps = _NUMBER.findall(m.group(2))
        if len(steps) % 2:
            raise ValueError('a ring of the base with half a step')
        for i in range(0, len(steps) - 1, 2):
            x += int(steps[i])
            y += int(steps[i + 1])
            ring.append((x / 10.0, y / 10.0))
        rings.append(ring)
    if _RING.sub('', d).strip():
        raise ValueError('a path of the base that is not rings of straight lines')
    return rings


class Land:
    def __init__(self, folder=None):
        self.folder = map_dir(folder)
        with open(os.path.join(self.folder, 'areas.json'), encoding='utf-8') as f:
            meta = json.load(f)
        with open(os.path.join(self.folder, 'frames.json'), encoding='utf-8') as f:
            self.frames = json.load(f)['frames']
        with open(os.path.join(self.folder, 'base.svg'), encoding='utf-8') as f:
            svg = f.read()
        if svg.count(BASE_FROM) != 1 or svg.count(BASE_TO) != 1:
            raise ValueError('the map base does not have its two marks once each')
        self.base = svg[svg.index(BASE_FROM):svg.index(BASE_TO) + len(BASE_TO)]
        self.areas = meta['areas']
        # The filled maps' rule gives some frames to one small part of a country alone, a group of islands that stands
        # apart from it in the sea: such a frame names the part (`for_a_part_alone`), and the rule asks whether a box
        # lies in that part. So the frame carries the part's box here, for sightings_rule.frame_for.
        for frame in self.frames.values():
            if frame.get('for_a_part_alone'):
                frame['the_part_alone'] = list(self.areas[frame['for_a_part_alone']]['extent'])
        self.leaf_country = meta['leaf_country']
        self.projection = Projection(meta['projection'])
        self.projection_words = meta['projection']
        self.period = self.projection.period
        self.paths = {}                               # id -> (group, rings, box)
        self.order = []                               # the ids as a point is asked: states and parts, lands, islands
        groups = {name: _PATH.findall(body) for name, body in _GROUP.findall(self.base)}
        if sorted(groups) != ['coast', 'land', 'over']:
            raise ValueError('the map base does not have its three groups')
        for name in ('over', 'land', 'coast'):
            for pid, d in groups[name]:
                rings = [(ring, _box(ring)) for ring in rings_of(d)]
                box = (min(b[0] for _, b in rings), min(b[1] for _, b in rings), max(b[2] for _, b in rings), max(b[3] for _, b in rings))
                self.paths[pid] = (name, rings, box)
                if pid != 'a-coast':
                    self.order.append(pid)
        self._squares = {}
        self._of_square = None

    # ---- a point ----

    def _inside(self, pid, x, y):
        name, rings, box = self.paths[pid]
        for k in (0.0, self.period, -self.period):    # a shape that sticks out over the cut is met on the other side too
            px = x + k
            if not (box[0] <= px <= box[2] and box[1] <= y <= box[3]):
                continue
            odd = False
            for ring, rb in rings:
                if rb[0] <= px <= rb[2] and rb[1] <= y <= rb[3] and _in_ring(ring, px, y):
                    odd = not odd
            if odd:
                return True
        return False

    def area_at(self, x, y):
        """The id of the finest area of the base that holds the point: a state or a part of a country where the
        base has them, else the country. None on the sea (and on the few islands that belong to no state)."""
        for pid in self.order:
            if self._inside(pid, x, y):
                return pid[2:]
        return None

    def on_land(self, x, y):
        return self._inside('a-coast', x, y) or self.area_at(x, y) is not None

    def country_of(self, area_id):
        """The country a state or a part belongs to, by the base's own table; the area itself where it has none."""
        return self.leaf_country.get('a-' + area_id, area_id)

    def name(self, area_id):
        return self.areas[area_id]['name']

    # ---- the squares of an area ----

    def squares_of_path(self, pid):
        """The squares (lat_cell, lon_cell) whose middle lies in a path of the base."""
        if pid not in self._squares:
            name, rings, box = self.paths[pid]
            p, found = self.projection, set()
            for lat_cell in range(LAT_CELLS[0], LAT_CELLS[1] + 1):
                y = p.y(lat_cell / 2.0 + 0.25)
                if not box[1] <= y <= box[3]:
                    continue
                cuts = []
                for ring, rb in rings:
                    if rb[1] <= y <= rb[3]:
                        cuts += _cuts(ring, y)
                cuts.sort()
                for i in range(0, len(cuts) - 1, 2):
                    # the middles of the squares stand at x = 5 * lon_cell - 107.5, and again a turn of the map on
                    first = int(-(-(cuts[i] + 107.5) // 5.0))
                    last = int((cuts[i + 1] + 107.5) // 5.0)
                    for n in range(first, last + 1):
                        found.add((lat_cell, (n - LON_CELLS[0]) % 720 + LON_CELLS[0]))
            self._squares[pid] = found
        return self._squares[pid]

    def area_of_square(self, lat_cell, lon_cell):
        """area_at for the middle of a square, from a table of all squares that is made once."""
        if self._of_square is None:
            table = {}
            for pid in self.order:
                for sq in self.squares_of_path(pid):
                    table.setdefault(sq, pid[2:])
            self._of_square = table
        return self._of_square.get((lat_cell, lon_cell))

    def squares_of(self, area_id):
        """The squares whose middle lies in a named area (in any of the paths it fills)."""
        found = set()
        for leaf in self.areas[area_id]['leaves']:
            found |= self.squares_of_path(leaf)
        return found


def _box(ring):
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    return min(xs), min(ys), max(xs), max(ys)


def _in_ring(ring, x, y):
    odd = False
    x0, y0 = ring[-1]
    for x1, y1 in ring:
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            odd = not odd
        x0, y0 = x1, y1
    return odd


def _cuts(ring, y):
    """Where a level line crosses a ring."""
    out = []
    x0, y0 = ring[-1]
    for x1, y1 in ring:
        if (y0 > y) != (y1 > y):
            out.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
        x0, y0 = x1, y1
    return out
