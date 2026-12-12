#!/usr/bin/env python3
"""map_build.py: one base world map, a fixed set of named areas and a fixed list of frames.

    NATURAL_EARTH_DIR=<folder> python3 -I map_build.py
                                       writes ../../out/map/base.svg, areas.json, frames.json
                                       (or into the folder named by BIRD_MAP_DIR)

Everything is derived from four Natural Earth files (public domain): the countries, the map subunits and
the states of nine countries at 1:50m, and the states of Mexico and New Zealand at 1:10m. They are read
from the folder named by NATURAL_EARTH_DIR (or ../natural-earth beside this folder), under the name the
fetch tool gave them or under their own name. No request is made. Standard library only.

Where a state disputes Natural Earth's drawing of a border, borders.json says which way the base goes, and
map_borders.py changes the tables before anything is made from them. For that a fifth file is read, Natural
Earth's own 1:50m layer of disputed and breakaway areas.

Projection: Miller cylindrical, central meridian 11 degrees east. One unit is a tenth of a degree of
longitude; the base repeats itself every 3600 units, so a frame may cross the cut at 169 degrees west.

The base holds three groups. `coast`: the land, which is what is always drawn, in one colour and with the
coast as its only line. Its first path is the coast of every country that touches another, written once;
its other paths are the countries that touch no other, each its own coast. `land`: one path per country
that touches another. `over`: one path per map subunit (for a country of several) and per state (for
eleven countries). The paths of `land` and `over` are not drawn until a bird fills one. No line is drawn
between two areas: an edge that two countries have is in no path of `coast`.
An area id resolves to a list of path ids (`leaves` in areas.json).
"""
import collections
import gzip
import hashlib
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import map_borders  # noqa: E402
import map_fit  # noqa: E402
CACHE = os.environ.get('NATURAL_EARTH_DIR') or os.path.join(HERE, '..', 'natural-earth')   # the folder that holds the four files
REPO = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/'
FILES = {
    'countries': ('nvkelso_natural-earth-vector_master_geojson_ne_50m_admin_0_countries-8e891a43b5.geojson',
                  'geojson/ne_50m_admin_0_countries.geojson'),
    'subunits': ('nvkelso_natural-earth-vector_master_geojson_ne_50m_admin_0_map_subunits-736bb1f511.geojson',
                 'geojson/ne_50m_admin_0_map_subunits.geojson'),
    'states50': ('nvkelso_natural-earth-vector_master_geojson_ne_50m_admin_1_states_provinces-fba3d11c78.geojson',
                 'geojson/ne_50m_admin_1_states_provinces.geojson'),
    'states10': ('nvkelso_natural-earth-vector_master_geojson_ne_10m_admin_1_states_provinces-1a5d3643b3.geojson',
                 'geojson/ne_10m_admin_1_states_provinces.geojson'),
}
STATES10_COUNTRIES = ('MEX', 'NZL')        # the states of these two come from the 1:10m file
DISPUTED = ('nvkelso_natural-earth-vector_master_geojson_ne_50m_admin_0_breakaway_disputed_areas-d22d1cfc10.geojson',
            'geojson/ne_50m_admin_0_breakaway_disputed_areas.geojson')    # read for borders.json only

LON0 = 11.0            # central meridian
UNIT = 10.0            # units per degree of longitude
PERIOD = 3600.0        # the base repeats after this many units
YK = 1800.0 / math.pi * 1.25
EPS50 = float(os.environ.get('MAP_EPS50', '3.0'))   # simplification, in tenths of a unit (3.0 is 0.03 degree), for the 1:50m files
EPS10 = float(os.environ.get('MAP_EPS10', '3.5'))   # the same for the 1:10m states, which brings them to about the 1:50m detail
SMALL = 0.02           # a polygon under this share of its area's largest polygon does not widen the extent
PAD = 0.06             # a frame is its members' extent, and this much more on every side
MIN_W = 140.0          # a frame is at least 14 degrees of longitude wide
WORLD_N, WORLD_S = 84.0, -58.0


def out_dir():
    return os.environ.get('BIRD_MAP_DIR') or os.path.normpath(os.path.join(HERE, '..', '..', 'out', 'map'))


# ---------------------------------------------------------------- projection

def y_of(lat):
    lat = max(-89.999, min(89.999, lat))
    return -YK * math.log(math.tan(math.pi / 4 + 0.4 * math.radians(lat)))


def lat_of(y):
    return math.degrees((math.atan(math.exp(-y / YK)) - math.pi / 4) / 0.4)


def x_of(lon):
    """Longitude to units, in [-1800, 1800)."""
    return ((lon - LON0 + 180.0) % 360.0 - 180.0) * UNIT


def lon_of(x):
    return (x / UNIT + LON0 + 180.0) % 360.0 - 180.0


def project(lon, lat):
    return x_of(lon), y_of(lat)


# ---------------------------------------------------------------- geometry in degrees

def polygons(geometry):
    return [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']


def km2(ring):
    """Area of a ring on the sphere, in square kilometres (Chamberlain and Duquette)."""
    r = 6371.0
    s = 0.0
    n = len(ring)
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        s += math.radians(b[0] - a[0]) * (2 + math.sin(math.radians(a[1])) + math.sin(math.radians(b[1])))
    return abs(s) * r * r / 2.0


def inside(pt, ring):
    x, y = pt
    c = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def inside_polys(pt, polys):
    for p in polys:
        if inside(pt, p[0]) and not any(inside(pt, h) for h in p[1:]):
            return True
    return False


def interior_point(poly):
    """A point that lies inside the polygon: the middle of the widest stretch of a line across it."""
    ring = poly[0]
    ys = [p[1] for p in ring]
    best = None
    for frac in (0.5, 0.35, 0.65, 0.2, 0.8):
        y = min(ys) + (max(ys) - min(ys)) * frac
        xs = []
        for r in poly:
            n = len(r)
            for i in range(n):
                a, b = r[i], r[(i + 1) % n]
                if (a[1] > y) != (b[1] > y):
                    xs.append(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            w = xs[i + 1] - xs[i]
            if best is None or w > best[0]:
                best = (w, ((xs[i] + xs[i + 1]) / 2.0, y))
        if best:
            break
    return best[1] if best else (ring[0][0], ring[0][1])


# ---------------------------------------------------------------- the 180th meridian

def snap(polys):
    """Open rings (the closing point dropped), with points that all but touch the 180th meridian set on it."""
    out = []
    for p in polys:
        rings = []
        for r in p:
            r = [(180.0 if pt[0] > 179.9995 else -180.0 if pt[0] < -179.9995 else float(pt[0]), float(pt[1])) for pt in r]
            if len(r) > 1 and r[0] == r[-1]:
                r = r[:-1]
            rings.append(r)
        out.append(rings)
    return out


def recut_cap(ring):
    """Antarctica's ring runs along the map's lower edge from 180 W to 180 E. Cut it at the new edge instead."""
    n = len(ring)
    keep = [i for i in range(n) if ring[i][1] > -89.9]
    drop = [i for i in range(n) if ring[i][1] <= -89.9]
    # the coast, from the point after the lower edge round to the point before it
    start = (max(drop) + 1) % n if (max(drop) + 1) % n not in drop else (min(drop) - 1) % n
    coast = []
    i = start
    while len(coast) < len(keep):
        if ring[i][1] > -89.9:
            coast.append(ring[i])
        i = (i + 1) % n
    if coast[0][0] > coast[-1][0]:
        coast.reverse()                      # now it runs from 180 W eastwards to 180 E
    cut = LON0 - 180.0                       # 169 W
    k = next(i for i in range(len(coast) - 1) if coast[i][0] <= cut <= coast[i + 1][0])
    a, b = coast[k], coast[k + 1]
    lat = a[1] + (b[1] - a[1]) * (cut - a[0]) / (b[0] - a[0]) if b[0] != a[0] else a[1]
    east = [(cut, lat)] + coast[k + 1:]
    west = [(lo + 360.0, la) for lo, la in coast[1:k + 1]] + [(cut + 360.0, lat)]
    line = east + west
    return line + [(cut + 360.0, -89.999), (cut, -89.999)]


def stitch(polys, notes, who):
    """Put back together what Natural Earth cut at the 180th meridian. Returns polygons of open rings whose
    longitudes may run past 180."""
    polys = snap(polys)
    out, seam_w, seam_e = [], [], []
    for p in polys:
        lons = [pt[0] for pt in p[0]]
        if max(lons) - min(lons) >= 359.0 and min(pt[1] for pt in p[0]) < -89.0:
            out.append([recut_cap(p[0])] + p[1:])
            notes.append('%s: the ring that runs along the lower edge was cut again at 169 W' % who)
        elif any(lo == -180.0 for lo in lons):
            seam_e.append([[(lo + 360.0, la) for lo, la in r] for r in p])   # east of the line: moved one turn
        elif any(lo == 180.0 for lo in lons):
            seam_w.append(p)
        else:
            out.append(p)
    if not seam_w and not seam_e:
        return out
    # open paths between seam edges
    paths, whole, holes = [], [], []
    for p in seam_w + seam_e:
        r = p[0]
        n = len(r)
        edges = [i for i in range(n) if r[i][0] == 180.0 and r[(i + 1) % n][0] == 180.0]
        if not edges:
            whole.append(p)
            continue
        holes.extend(p[1:])
        es = set(edges)
        for i in edges:
            j = (i + 1) % n                 # a path starts where a seam edge ends
            if j in es:
                continue
            path = [r[j]]
            while j not in es:
                j = (j + 1) % n
                path.append(r[j])
            paths.append(path)
    used = [False] * len(paths)
    merged = []
    joined = 0
    for s in range(len(paths)):
        if used[s]:
            continue
        used[s] = True
        ring = list(paths[s])
        parts = 1
        while True:
            end = ring[-1][1]
            if abs(ring[0][1] - end) < 2e-3 and parts > 1:
                ring.pop()
                break
            nxt = next((t for t in range(len(paths)) if not used[t] and abs(paths[t][0][1] - end) < 2e-3), None)
            if nxt is None:
                break                        # no other half: the ring closes on the line as it was
            used[nxt] = True
            ring.extend(paths[nxt][1:])
            parts += 1
        if parts > 1:
            joined += 1
        merged.append(ring)
    if joined:
        notes.append('%s: %d ring(s) joined across the 180th meridian' % (who, joined))
    left = len(merged) - joined
    if left or whole:
        notes.append('%s: %d ring(s) touch the 180th meridian and were left as they are' % (who, left + len(whole)))
    out.extend(whole)
    new = [[ring] for ring in merged]
    for h in holes:
        home = next((q for q in new if inside(h[0], q[0])), new[0])
        home.append(h)
    out.extend(new)
    return out


# ---------------------------------------------------------------- to units, placed on the periodic axis

def place(polys):
    """Each polygon as rings of whole numbers (tenths of a unit), moved by whole turns so that the middle
    of its box lies in [-1800, 1800). Also the polygon's area in km2 and its box in units."""
    placed = []
    for p in polys:
        area = km2(p[0]) - sum(km2(h) for h in p[1:])
        xs = [(pt[0] - LON0) * UNIT for pt in p[0]]
        mid = (min(xs) + max(xs)) / 2.0
        shift = -PERIOD * math.floor((mid + PERIOD / 2) / PERIOD)
        rings = []
        for r in p:
            q = []
            for lo, la in r:
                pt = (int(round(((lo - LON0) * UNIT + shift) * 10)), int(round(y_of(la) * 10)))
                if not q or q[-1] != pt:
                    q.append(pt)
            if len(q) > 1 and q[0] == q[-1]:
                q.pop()
            if len(q) >= 3:
                rings.append(q)
        if not rings or len(rings[0]) < 3:
            continue
        bx = [pt[0] for pt in rings[0]]
        by = [pt[1] for pt in rings[0]]
        placed.append({'rings': rings, 'km2': area,
                       'box': (min(bx) / 10.0, min(by) / 10.0, max(bx) / 10.0, max(by) / 10.0)})
    return placed


# ---------------------------------------------------------------- simplification that keeps shared borders

def junctions(all_rings):
    """Points at which the lines that pass through them do not all have the same two neighbours."""
    seen, junction = {}, set()
    for ring in all_rings:
        n = len(ring)
        for i in range(n):
            p = ring[i]
            nb = frozenset((ring[i - 1], ring[(i + 1) % n]))
            old = seen.get(p)
            if old is None:
                seen[p] = nb
            elif old != nb:
                junction.add(p)
    return junction


def dp(points, eps):
    """Douglas and Peucker on an open line; the end points stay."""
    n = len(points)
    if n < 3:
        return list(points)
    keep = [False] * n
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    e2 = eps * eps
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        ax, ay = points[a]
        bx, by = points[b]
        dx, dy = bx - ax, by - ay
        d2 = dx * dx + dy * dy
        worst, at = -1.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            if d2 == 0:
                d = (px - ax) ** 2 + (py - ay) ** 2
            else:
                t = ((px - ax) * dx + (py - ay) * dy) / d2
                t = 0.0 if t < 0 else 1.0 if t > 1 else t
                d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2
            if d > worst:
                worst, at = d, i
        if worst > e2:
            keep[at] = True
            stack.append((a, at))
            stack.append((at, b))
    return [p for p, k in zip(points, keep) if k]


class Simplifier:
    def __init__(self, junction):
        self.junction = junction
        self.cache = {}
        self.before = self.after = 0

    def arc(self, pts, eps):
        key = (tuple(pts), eps)
        rev = (tuple(reversed(pts)), eps)
        if key in self.cache:
            return self.cache[key]
        if rev in self.cache:
            return list(reversed(self.cache[rev]))
        res = dp(pts, eps)
        self.cache[key] = res
        return res

    def closed(self, ring, eps):
        """A ring with no junction on it: start it at its least point, in the direction of the lesser
        neighbour, so that two copies of the same ring come out the same."""
        n = len(ring)
        k = min(range(n), key=lambda i: ring[i])
        r = ring[k:] + ring[:k]
        if r[1] > r[-1]:
            r = [r[0]] + r[:0:-1]
        far = max(range(n), key=lambda i: (r[i][0] - r[0][0]) ** 2 + (r[i][1] - r[0][1]) ** 2)
        a = self.arc(r[:far + 1], eps)
        b = self.arc(r[far:] + [r[0]], eps)
        res = a[:-1] + b[:-1]
        if len(res) < 3:                      # keep a small island a shape, not a line
            res = [r[0], r[n // 3], r[(2 * n) // 3]]
        return res

    def ring(self, ring, eps):
        self.before += len(ring)
        n = len(ring)
        cuts = [i for i in range(n) if ring[i] in self.junction]
        if not cuts:
            res = self.closed(ring, eps)
        else:
            res = []
            for a, b in zip(cuts, cuts[1:] + [cuts[0] + n]):
                pts = [ring[i % n] for i in range(a, b + 1)]
                res.extend(self.arc(pts, eps)[:-1])
            if len(res) < 3:
                res = ring
        self.after += len(res)
        return res


def path_d(rings):
    """Whole-number path data: an absolute start, then steps."""
    out = []
    for r in rings:
        x, y = r[0]
        s = ['M%d' % x, ('%d' % y) if y < 0 else (' %d' % y), 'l']
        first = True
        for px, py in r[1:]:
            dx, dy = px - x, py - y
            x, y = px, py
            s.append(('%d' % dx) if (dx < 0 or first) else (' %d' % dx))
            s.append(('%d' % dy) if dy < 0 else (' %d' % dy))
            first = False
        s.append('z')
        out.append(''.join(s))
    return ''.join(out)


# ---------------------------------------------------------------- the coast

COAST_ID = 'a-coast'    # the path that is the coast of every land path that touches another


def coast_of(land_rings):
    """(path data of the coast, ids of the land paths that touch no other).

    land_rings: land path id -> its rings. An edge is two neighbouring points of a ring. The rings of a path
    are first turned one way (map_fit.one_way), so that two paths that lie side by side have their common
    edge in opposite directions. Such a pair is a border between two areas and is left out. What is left is
    joined, each edge in its direction, into closed rings: the outline of the land, in which a sea inside
    the land (the Caspian) stays a hole."""
    paths_of = collections.defaultdict(set)
    for lid, rings in land_rings.items():
        for ring in rings:
            n = len(ring)
            for i in range(n):
                a, b = ring[i], ring[(i + 1) % n]
                if a != b:
                    paths_of[(a, b) if a < b else (b, a)].add(lid)
    touching = set()
    for key, ids in paths_of.items():
        if len(ids) > 1:
            touching |= ids
    alone = set(land_rings) - touching
    directed = collections.Counter()
    for lid in sorted(touching):
        for ring in map_fit.one_way(land_rings[lid]):
            n = len(ring)
            for i in range(n):
                a, b = ring[i], ring[(i + 1) % n]
                if a != b:
                    directed[(a, b)] += 1
    return path_d(map_fit.chain(directed, 'the coast')), alone


# ---------------------------------------------------------------- boxes on the periodic axis

def norm_x(x):
    return (x + PERIOD / 2) % PERIOD - PERIOD / 2


LAND_FRAME_SHARE = 0.05     # a part of a country that is at most this share of the country's land, and
LAND_FRAME_SPAN = 300.0     # stands at most so far off that the two together are no wider or higher than this (30 degrees)


def union(boxes):
    """The smallest box that holds them all. X is periodic: of the ways to lay the boxes out, the one with
    the smallest width. A box is (x0, y0, x1, y1) with x0 in [-1800, 1800); x1 may pass 1800."""
    boxes = [b for b in boxes if b]
    if not boxes:
        return None
    y0 = min(b[1] for b in boxes)
    y1 = max(b[3] for b in boxes)
    iv = [(norm_x(b[0]), b[2] - b[0]) for b in boxes]
    if any(w >= PERIOD - 1e-6 for _, w in iv):
        return (-PERIOD / 2, y0, PERIOD / 2, y1)
    best = None
    for s in sorted({a for a, _ in iv}):
        width = max(((a - s) % PERIOD) + w for a, w in iv)
        if best is None or width < best[1] - 1e-9:
            best = (s, width)
    s, width = best
    if width >= PERIOD:
        return (-PERIOD / 2, y0, PERIOD / 2, y1)
    return (s, y0, s + width, y1)


def extent_of(parts):
    """The box of the polygons that are at least 2% of the largest one."""
    if not parts:
        return None
    top = max(p['km2'] for p in parts)
    return union([p['box'] for p in parts if p['km2'] >= SMALL * top])


def biggest(parts):
    """Width and height, in units, of the largest polygon: what decides whether an area can be seen."""
    if not parts:
        return None
    b = max(parts, key=lambda p: p['km2'])['box']
    return [round(b[2] - b[0], 1), round(b[3] - b[1], 1)]


def touches(a, b, slack=10.0):
    """Do two boxes meet, give or take a degree, on the periodic axis?"""
    if a[3] + slack < b[1] or b[3] + slack < a[1]:
        return False
    for k in (-1, 0, 1):
        if a[0] - slack <= b[2] + k * PERIOD and b[0] + k * PERIOD <= a[2] + slack:
            return True
    return False


def crosses(box, ring, scale=10.0):
    """Does a ring of the base pass through a frame's box [x, y, width, height]? The ring is in tenths of a unit, as
    the base is written; X is periodic. A ring passes through where one of its steps has a point in the box."""
    x0, y0, x1, y1 = box[0] * scale, box[1] * scale, (box[0] + box[2]) * scale, (box[1] + box[3]) * scale
    n = len(ring)
    for k in (-1, 0, 1):
        s = k * PERIOD * scale
        for i in range(n):
            (ax, ay), (bx, by) = ring[i], ring[(i + 1) % n]
            ax, bx = ax + s, bx + s
            if max(ax, bx) < x0 or min(ax, bx) > x1 or max(ay, by) < y0 or min(ay, by) > y1:
                continue
            t0, t1, dx, dy = 0.0, 1.0, bx - ax, by - ay
            for p, q in ((-dx, ax - x0), (dx, x1 - ax), (-dy, ay - y0), (dy, y1 - ay)):     # the step cut to the box
                if p == 0:
                    if q < 0:
                        t0, t1 = 1.0, 0.0
                elif p < 0:
                    t0 = max(t0, q / p)
                else:
                    t1 = min(t1, q / p)
            if t0 <= t1:
                return True
    return False


def other_land(box, own, land_rings, scale=10.0, slack=1.0):
    """The ids of the land paths of which a ring passes through a frame's box and is not one of the part's own
    polygons. `own` are the boxes of the part's polygons, the smallest too; a ring is one of them when its box is
    the polygon's, give or take a tenth of a degree (the same island, written once for the country and once for
    the part) and whole turns of the periodic axis."""
    def is_own(ring):
        xs, ys = [p[0] for p in ring], [p[1] for p in ring]
        b = (min(xs) / scale, min(ys) / scale, max(xs) / scale, max(ys) / scale)
        return any(abs(b[1] - o[1]) <= slack and abs(b[3] - o[3]) <= slack and
                   any(abs(b[0] + k * PERIOD - o[0]) <= slack and abs(b[2] + k * PERIOD - o[2]) <= slack for k in (-1, 0, 1)) for o in own)
    return sorted(lid for lid, rings in land_rings.items() if any(crosses(box, ring, scale) and not is_own(ring) for ring in rings))


def frame_box(ext):
    x0, y0, x1, y1 = ext
    w, h = x1 - x0, y1 - y0
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    w, h = w * (1 + 2 * PAD), h * (1 + 2 * PAD)
    w = max(w, MIN_W)
    if w > 2 * h:
        h = w / 2.0
    if w < h:
        w = h
    w = min(w, PERIOD)
    top, bottom = y_of(89.999), y_of(-89.999)
    h = min(h, bottom - top)
    ya = cy - h / 2.0
    ya = max(top, min(ya, bottom - h))
    xa = cx - w / 2.0
    if w >= PERIOD:
        xa = -PERIOD / 2
    return [round(xa, 1), round(ya, 1), round(w, 1), round(h, 1)]


def lonlat_of_box(box):
    x, y, w, h = box
    return {'west': round(lon_of(x), 2), 'east': round(lon_of(x + w) if w < PERIOD else lon_of(x) + 360, 2),
            'north': round(lat_of(y), 2), 'south': round(lat_of(y + h), 2)}


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def safe_id(s):
    return re.sub(r'[^A-Za-z0-9-]', '', s)


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


# ---------------------------------------------------------------- the build

def build():
    notes = []
    data, sources = {}, []
    for key, (name, where) in FILES.items():
        path = os.path.join(CACHE, name)
        if not os.path.exists(path):
            path = os.path.join(CACHE, os.path.basename(where))
        if not os.path.exists(path):
            raise SystemExit('map_build: %s not found; set NATURAL_EARTH_DIR to the folder that holds it' % os.path.basename(where))
        with open(path, encoding='utf-8') as fh:
            data[key] = json.load(fh)
        sources.append({'what': key, 'file': where, 'address': REPO + where, 'sha256': sha256(path),
                        'bytes': os.path.getsize(path), 'features': len(data[key]['features'])})

    # ---- the borders: borders.json says which way the base goes where a state disputes Natural Earth's drawing
    borders_doc, borders_path = map_borders.load()
    path = os.path.join(CACHE, DISPUTED[0])
    if not os.path.exists(path):
        path = os.path.join(CACHE, os.path.basename(DISPUTED[1]))
    if not os.path.exists(path):
        raise SystemExit('map_build: %s not found; set NATURAL_EARTH_DIR to the folder that holds it' % os.path.basename(DISPUTED[1]))
    with open(path, encoding='utf-8') as fh:
        disputed = json.load(fh)
    borders = {'file': 'borders.json', 'sha256': sha256(borders_path),
               'disputed_areas': {'file': DISPUTED[1], 'address': REPO + DISPUTED[1], 'sha256': sha256(path),
                                  'bytes': os.path.getsize(path), 'features': len(disputed['features'])},
               'cases': map_borders.apply(data, borders_doc, disputed),
               'groups': map_borders.apply_groups(data, borders_doc)}

    # ---- countries (the land layer)
    countries = {}
    for f in data['countries']['features']:
        q = f['properties']
        code = q['ADM0_A3']
        geo = stitch(polygons(f['geometry']), notes, 'country ' + code)
        countries[code] = {'name': q.get('NAME_EN') or q['ADMIN'], 'continent': q['CONTINENT'], 'subregion': q['SUBREGION'],
                           'un': q['REGION_UN'], 'geo': geo, 'parts': place(geo),
                           'from': q.get('BORDERS_FROM') or 'ADM0_A3 of ne_50m_admin_0_countries',
                           'cut_out': bool(q.get('CUT_OUT'))}       # an area that borders.json cut out of a country

    # ---- map subunits
    subunits = collections.defaultdict(list)
    for f in data['subunits']['features']:
        q = f['properties']
        geo = stitch(polygons(f['geometry']), notes, 'subunit ' + q['SU_A3'])
        subunits[q['ADM0_A3']].append({'code': q['SU_A3'], 'name': q['SUBUNIT'], 'continent': q['CONTINENT'],
                                       'subregion': q['SUBREGION'], 'un': q['REGION_UN'], 'geo': geo, 'parts': place(geo),
                                       'id': q.get('AREA_ID') or 'su-' + q['SU_A3'],   # a part that was a country keeps that id
                                       'own_shape': bool(q.get('OWN_SHAPE')),           # its states no longer make it up
                                       'joined': bool(q.get('JOINED'))})                # borders.json joined it to this country
    su_id = {su['code']: su['id'] for lst in subunits.values() for su in lst}

    # ---- states
    states = collections.defaultdict(list)
    left_out = []
    for key in ('states50', 'states10'):
        for f in data[key]['features']:
            q = f['properties']
            c = q['adm0_a3']
            if (key == 'states10') != (c in STATES10_COUNTRIES):
                continue
            if c not in countries:
                continue
            if not q.get('name') or not q.get('iso_3166_2'):
                left_out.append('%s %s (no name)' % (c, q.get('iso_3166_2')))
                continue
            geo = stitch(polygons(f['geometry']), notes, 'state ' + q['iso_3166_2'])
            if key == 'states10':
                # a unit that the 1:50m country does not show at all would be an island with no land under it
                on_land = any(inside_polys(interior_point(p), countries[c]['geo']) for p in geo)
                if not on_land:
                    left_out.append('%s %s %s (not on the 1:50m map)' % (c, q['iso_3166_2'], q['name']))
                    continue
            states[c].append({'code': safe_id(q['iso_3166_2']), 'name': q['name'], 'region': q.get('region'),
                              'group_was': q.get('GROUP_WAS'),      # (country, group of states) it was in before borders.json
                              'type': q.get('type_en'), 'geo': geo, 'parts': place(geo), 'eps': EPS10 if key == 'states10' else EPS50})
    state_countries = sorted(states)

    # ---- the states and their country, brought to the same points where they are the same place: a state's
    # island a whole turn of the base away from the country's island is moved to it; and a corner of two states
    # on an edge of the country becomes a corner of the country, in every ring that has that edge
    fit_before = {}
    corner_plan = {}
    for c in state_countries:
        own = [r for p in countries[c]['parts'] for r in p['rings']]
        moved = map_fit.same_turn(own, [p['rings'] for st in states[c] for p in st['parts']], int(PERIOD * 10))
        plan = map_fit.corners_on_edges(own, [[r for p in st['parts'] for r in p['rings']] for st in states[c]])
        for edge, pts in plan.items():
            corner_plan.setdefault(edge, [])
            corner_plan[edge] = sorted(set(corner_plan[edge]) | set(pts),
                                       key=lambda q: (q[0] - edge[0][0]) ** 2 + (q[1] - edge[0][1]) ** 2)
        fit_before[c] = {'polygons_moved_a_whole_turn': moved, 'corners_of_two_states_put_into_the_country_edge': sum(len(v) for v in plan.values())}
    everything = [r for c in countries.values() for p in c['parts'] for r in p['rings']]
    everything += [r for lst in subunits.values() for su in lst for p in su['parts'] for r in p['rings']]
    everything += [r for lst in states.values() for st in lst for p in st['parts'] for r in p['rings']]
    map_fit.put_in(everything, corner_plan)

    # ---- which subunit a state lies in
    for c in state_countries:
        for st in states[c]:
            big = max(st['geo'], key=lambda p: km2(p[0]))
            pt = interior_point(big)
            st['subunit'] = None
            for su in subunits[c]:
                if inside_polys(pt, su['geo']) or inside_polys((pt[0] + 360.0, pt[1]), su['geo']):
                    st['subunit'] = su['code']
                    break

    # ---- simplification, all rings together
    all_rings = []
    for c in countries.values():
        all_rings += [r for p in c['parts'] for r in p['rings']]
    for lst in subunits.values():
        for su in lst:
            all_rings += [r for p in su['parts'] for r in p['rings']]
    for lst in states.values():
        for st in lst:
            all_rings += [r for p in st['parts'] for r in p['rings']]
    simp = Simplifier(junctions(all_rings))

    land_rings = {}     # land path id -> its rings as written, for the coast
    fit_numbers = {}    # country -> what map_fit did to its states

    def paths(parts, eps, land_id=None):
        rings = [simp.ring(r, eps) for p in parts for r in p['rings']]
        if land_id:
            land_rings[land_id] = rings
        return path_d(rings)

    # ---- the base
    land, over, over_first = [], [], []
    areas = {}
    leaf_country = {}

    def add(aid, name, level, parents, leaves, extent, km, origin, **more):
        if aid in areas:
            raise SystemExit('area id twice: ' + aid)
        a = {'name': name, 'level': level, 'parents': parents, 'leaves': leaves,
             'extent': [round(v, 1) for v in extent] if extent else None, 'km2': int(round(km)), 'from': origin}
        a.update(more)
        areas[aid] = a

    def canon(ring):
        k = min(range(len(ring)), key=lambda i: ring[i])
        r = ring[k:] + ring[:k]
        if r[1] > r[-1]:
            r = [r[0]] + r[:0:-1]
        return tuple(r)

    # ---- the states are cut out of their country's own shape, so that their outer edge is the country's edge
    # point for point: no line is drawn on the map that would hide a strip of land between the two. A state
    # that borders.json moved to an area of its own keeps the land that its shape has in the country it was
    # moved out of: there it is cut out of that country's shape.
    as_read = {}
    for code in state_countries:
        for st in states[code]:
            as_read['a-' + st['code']] = [simp.ring(r, st['eps']) for p in st['parts'] for r in p['rings']]
    fitted = collections.defaultdict(list)
    for code in state_countries:
        count = (simp.before, simp.after)
        shape = [simp.ring(r, EPS50) for p in countries[code]['parts'] for r in p['rings']]
        simp.before, simp.after = count                    # counted when the country's own path is written
        ids = ['a-' + st['code'] for st in states[code]]
        guests = sorted('a-' + st['code'] for other in state_countries if other != code for st in states[other]
                        if st['group_was'] and st['group_was'][0] == code)
        rings, fit_numbers[code] = map_fit.fit(shape, {lid: as_read[lid] for lid in ids + guests})
        fit_numbers[code].update(fit_before[code])
        fit_numbers[code]['states_of_another_area_with_land_here'] = [g for g in guests if rings[g]]
        for lid in ids + guests:
            fitted[lid] += rings[lid]
    for code in state_countries:
        fit_numbers[code]['states_kept_as_read'] = sorted(lid for lid in ('a-' + st['code'] for st in states[code]) if not fitted[lid])
        for lid in fit_numbers[code]['states_kept_as_read']:
            fitted[lid] = as_read[lid]                     # no land of it in the country's shape: as the file has it

    su_leaves = {}      # subunit code -> leaf ids
    su_extent = {}
    for code in sorted(countries):
        c = countries[code]
        sus = subunits.get(code, [])
        over_ids = []
        c['land'] = ['a-' + code]
        if len(sus) > 1 and code not in states:
            whole = {canon(r) for p in c['parts'] for r in p['rings']}
            pieces = [canon(r) for su in sus for p in su['parts'] for r in p['rings']]
            if len(pieces) == len(set(pieces)) and set(pieces) == whole:
                # the subunits are the country's own polygons, shared out: they are the land, drawn once
                c['land'] = []
                for su in sus:
                    lid = 'a-' + su['id']
                    land.append((lid, paths(su['parts'], EPS50, lid)))
                    su_leaves[su['code']] = [lid]
                    c['land'].append(lid)
                c['over'] = []
                continue
        land.append(('a-' + code, paths(c['parts'], EPS50, 'a-' + code)))
        if code in states:
            for st in sorted(states[code], key=lambda s: s['code']):
                lid = 'a-' + st['code']
                over.append('<path id="%s" d="%s"/>' % (lid, path_d(fitted[lid])))
                over_ids.append(lid)
                leaf_country[lid] = code
        if len(sus) > 1:
            for su in sus:
                if code in states and not su['own_shape']:
                    ids = ['a-' + st['code'] for st in states[code] if st['subunit'] == su['code']]
                    if ids:
                        su_leaves[su['code']] = sorted(ids)
                        continue
                lid = 'a-' + su['id']
                # a part drawn by its own shape although it has states lies under every state, so that a state
                # filled for itself shows on it
                (over_first if su['own_shape'] else over).append('<path id="%s" d="%s"/>' % (lid, paths(su['parts'], EPS50)))
                over_ids.append(lid)
                leaf_country[lid] = code
                su_leaves[su['code']] = [lid]
        c['over'] = over_ids

    # ---- the coast: the one line of the map. An edge that two land paths have lies between two areas and is
    # not drawn; an edge that one land path only has is coast. The coast of all the land paths that touch
    # another is written once, as one path that is the land itself; a land path that touches no other is its
    # own coast and is drawn as it is.
    coast_d, alone = coast_of(land_rings)
    coast_group = [(COAST_ID, coast_d)]
    seams_taken_out = []
    for lid, d in land:
        if lid in alone:
            # a line inside one area is no coast either: where Natural Earth cut an island at the 180th meridian,
            # the two halves are joined
            joined = map_fit.without_seams(land_rings[lid])
            if joined:
                seams_taken_out.append(lid)
            coast_group.append((lid, path_d(joined) if joined else d))
    land = [(lid, d) for lid, d in land if lid not in alone]

    # ---- extents
    def country_extent(code):
        c = countries[code]
        sus = subunits.get(code, [])
        if len(sus) < 2:
            return extent_of(c['parts'])
        top = max(p['km2'] for su in sus for p in su['parts'])
        boxes = {su['code']: union([p['box'] for p in su['parts'] if p['km2'] >= SMALL * top]) for su in sus}
        home = [su['code'] for su in sus if su['subregion'] == c['subregion'] and boxes[su['code']]]
        if not home:
            home = [max(sus, key=lambda su: sum(p['km2'] for p in su['parts']))['code']]
        box = union([boxes[k] for k in home])
        grew = True
        while grew:
            grew = False
            for su in sus:
                k = su['code']
                if k not in home and boxes[k] and touches(box, boxes[k]):
                    home.append(k)
                    box = union([boxes[h] for h in home])
                    grew = True
        c['home'] = sorted(home)
        return box

    # members of the groups: a country whose subunits all lie in one continent (sub-region) is a member as a
    # whole; otherwise each subunit is a member by itself. A part that borders.json joined to the country goes
    # where the country goes: the country stays filed as it was.
    # A sub-region lies in one continent. Where the source files every part of a country under one sub-region
    # and the continents divide them (Spain and Portugal under "Southern Europe", with the Canary Islands and
    # Madeira in Africa and the Azores in no continent), the country is a member of the sub-region by its parts
    # in the country's own continent, each by itself, and the far parts are members of no sub-region: a fill of
    # "Southern Europe" does not colour islands off Africa (the fourth build of the tools, 8 Dec 2026).
    def group_members(field):
        groups = collections.defaultdict(list)
        for code in sorted(countries):
            sus = subunits.get(code, [])
            values = {su[field] for su in sus if not su['joined']} or {countries[code][field]}
            divided = field == 'subregion' and len(values) == 1 and len({su['continent'] for su in sus if not su['joined']}) > 1
            if len(values) == 1 and not divided:
                groups[values.pop()].append(('country', code))
            else:
                for su in sus:
                    if divided and su['continent'] != countries[code]['continent']:
                        continue
                    groups[su[field]].append(('subunit', su['code'], code))
        groups.pop(None, None)          # a part that borders.json files under no sub-region
        return groups

    for code in sorted(countries):
        c = countries[code]
        ext = country_extent(code)
        c['extent'] = ext
        sus = subunits.get(code, [])
        add(code, c['name'], 'country', [], sorted(c['land']), ext, sum(p['km2'] for p in c['parts']),
            c['from'], overlays=c['over'],
            # (the rule rings an area too small to see, also inside a filled sub-region. An area cut out by
            # borders.json gets no size to go by, so no ring ever points at it: it is coloured, and that is all)
            biggest=None if c['cut_out'] else biggest(c['parts']),
            **({'extent_counts': c['home']} if len(sus) > 1 else {}))
    for code in sorted(countries):
        sus = subunits.get(code, [])
        if len(sus) < 2:
            continue
        names = collections.Counter(su['name'] for su in sus)
        for su in sus:
            name = su['name']
            if names[name] > 1:
                name = '%s (in %s)' % (name, su['continent'])
            elif name == countries[code]['name'] or countries[code]['name'].startswith(name):
                name = name + ' (main part)'
            ext = extent_of(su['parts'])
            su_extent[su['code']] = ext
            add(su['id'], name, 'subunit', [code], su_leaves[su['code']], ext, sum(p['km2'] for p in su['parts']),
                'SU_A3 of ne_50m_admin_0_map_subunits', continent=su['continent'], subregion=su['subregion'],
                biggest=biggest(su['parts']))
    for code in state_countries:
        regions = collections.defaultdict(list)
        own_prefix = collections.Counter(s['code'].split('-')[0] for s in states[code]).most_common(1)[0][0]
        for st in sorted(states[code], key=lambda s: s['code']):
            parents = [code] + ([su_id[st['subunit']]] if st['subunit'] and len(subunits.get(code, [])) > 1 else [])
            ext = extent_of(st['parts'])
            st['extent'] = ext
            if st['region'] and st['code'].split('-')[0] == own_prefix:     # a unit under another country's code joins no group
                rid = '%s-region-%s' % (own_prefix, slug(st['region']))
                regions[(rid, st['region'])].append(st)
                parents.append(rid)
            add(st['code'], st['name'], 'state', parents, ['a-' + st['code']], ext, sum(p['km2'] for p in st['parts']),
                'iso_3166_2 of ' + ('ne_10m_admin_1_states_provinces' if code in STATES10_COUNTRIES else 'ne_50m_admin_1_states_provinces'),
                kind=st['type'], biggest=biggest(st['parts']))
        for (rid, rname), sts in sorted(regions.items()):
            add(rid, '%s (%s)' % (rname, countries[code]['name']), 'region', [code], sorted('a-' + s['code'] for s in sts),
                union([s['extent'] for s in sts]), sum(p['km2'] for s in sts for p in s['parts']),
                'region of the states file, for the states of ' + countries[code]['name'])

    def add_groups(field, prefix, level, origin, only=None):
        for value, members in sorted(group_members(field).items()):
            aid = prefix + slug(value)
            if only and aid not in only:
                continue
            leaves, boxes, km, ids = [], [], 0.0, []
            for m in members:
                if m[0] == 'country':
                    leaves += countries[m[1]]['land']
                    boxes.append(countries[m[1]]['extent'])
                    km += areas[m[1]]['km2']
                    ids.append(m[1])
                else:
                    leaves += su_leaves[m[1]]
                    boxes.append(su_extent[m[1]])
                    km += areas[su_id[m[1]]]['km2']
                    ids.append(su_id[m[1]])
            add(aid, value, level, ['world'], sorted(leaves), union(boxes), km, origin, members=ids)
            for i in ids:
                areas[i]['parents'].append(aid)

    add_groups('continent', 'con-', 'continent', 'CONTINENT of ne_50m_admin_0_map_subunits')
    add_groups('subregion', 'sub-', 'subregion', 'SUBREGION of ne_50m_admin_0_map_subunits')
    add_groups('un', 'un-', 'un-region', 'REGION_UN of ne_50m_admin_0_map_subunits', only={'un-americas'})
    add('world', 'The whole world', 'world', [], sorted(lid for lid, _ in coast_group),
        (-PERIOD / 2, y_of(WORLD_N), PERIOD / 2, y_of(WORLD_S)), sum(areas[c]['km2'] for c in countries),
        'every country of ne_50m_admin_0_countries')

    # ---- frames: one per area, and three of the world
    yn, ys = y_of(WORLD_N), y_of(WORLD_S)
    ext1 = lambda e: [round(v, 1) for v in e]
    frames = {
        'world': {'name': 'The world', 'box': [-1800.0, round(yn, 1), 3600.0, round(ys - yn, 1)], 'of': 'world',
                  'cut_for': ext1(areas['world']['extent'])},
        'world-pacific': {'name': 'The world, the Pacific in the middle', 'box': [0.0, round(yn, 1), 3600.0, round(ys - yn, 1)], 'of': None},
        'world-antarctica': {'name': 'The world with Antarctica', 'box': [-1800.0, round(yn, 1), 3600.0, round(y_of(-89.999) - yn, 1)], 'of': None},
    }
    for aid in sorted(areas):
        a = areas[aid]
        if aid == 'world' or not a['extent']:
            continue
        if a['name'].startswith('Seven seas') or a['extent'][2] - a['extent'][0] >= PERIOD - 1e-6:
            # No frame is cut for Natural Earth's "continent" and "sub-region" of scattered ocean islands (an
            # area that can be filled, but a box from the Azores to Kerguelen is no picture of anything), nor
            # for an area that goes all the way round (Antarctica): that one is shown in "The world with Antarctica".
            continue
        frames[aid] = {'name': a['name'], 'box': frame_box(a['extent']), 'of': aid, 'cut_for': ext1(a['extent'])}
    # ---- and one per two neighbours: members of the continents (a country, or a subunit of a split country)
    # that share a border
    unit_parts = {}
    for value, members in group_members('continent').items():
        for m in members:
            if m[0] == 'country':
                unit_parts[m[1]] = (countries[m[1]]['parts'], countries[m[1]]['extent'])
            else:
                su = next(u for u in subunits[m[2]] if u['code'] == m[1])
                unit_parts[su_id[m[1]]] = (su['parts'], su_extent[m[1]])
    own_country = {}
    for code, sus in subunits.items():      # a part that borders.json joined to a country keeps the frames with its
        for su in sus:                      # neighbours (with its own country, the country's frame is the frame)
            if su['joined'] and su['id'] not in unit_parts and su['code'] in su_extent:
                unit_parts[su['id']] = (su['parts'], su_extent[su['code']])
                own_country[su['id']] = code
    at = collections.defaultdict(set)
    for uid, (parts, _) in unit_parts.items():
        for p in parts:
            for pt in p['rings'][0]:
                at[pt].add(uid)
    shared = collections.Counter()
    for us in at.values():
        if len(us) > 1:
            us = sorted(us)
            for i in range(len(us)):
                for j in range(i + 1, len(us)):
                    shared[(us[i], us[j])] += 1
    pairs = 0
    for (a, b), n in sorted(shared.items()):
        ea, eb = unit_parts[a][1], unit_parts[b][1]
        if n < 2 or not ea or not eb or own_country.get(a) == b or own_country.get(b) == a:
            continue
        frames['pair-%s-%s' % (a, b)] = {'name': '%s and %s' % (areas[a]['name'], areas[b]['name']),
                                         'box': frame_box(union([ea, eb])), 'of': [a, b], 'cut_for': ext1(union([ea, eb]))}
        pairs += 1
    # ---- and one per two sub-regions, and per two continents, whose extents meet: the steps between a
    # continent and the world (Spain with Morocco is "Southern Europe and Northern Africa", not the world)
    wide = 0
    for level in ('subregion', 'continent'):
        ids = sorted(i for i, a in areas.items() if a['level'] == level and i in frames)
        for i in range(len(ids)):
            for j in range(i + 1, len(ids)):
                ea, eb = areas[ids[i]]['extent'], areas[ids[j]]['extent']
                if areas[ids[i]]['name'] == areas[ids[j]]['name'] or not touches(ea, eb):
                    continue
                u = union([ea, eb])
                box = frame_box(u)
                if box[2] > PERIOD / 2.0:          # wider than half the way round is a map of the world: the world frames serve
                    continue
                frames['pair-%s-%s' % (ids[i], ids[j])] = {'name': '%s and %s' % (areas[ids[i]]['name'], areas[ids[j]]['name']),
                                                         'box': box, 'of': [ids[i], ids[j]], 'cut_for': ext1(u)}
                wide += 1
    # ---- and one per area that borders.json made of a state's land, with the group that state was in: a list
    # that names the state and its old neighbours keeps a frame as close as the group's was
    moved = 0
    for c in state_countries:
        for st in states[c]:
            if not st['group_was']:
                continue
            was, region = st['group_was']
            rid = '%s-region-%s' % (st['code'].split('-')[0], slug(region))
            fid = 'pair-%s-%s' % (c, rid)
            if rid not in areas or fid in frames or not areas[c]['extent'] or not areas[rid]['extent']:
                continue
            u = union([areas[c]['extent'], areas[rid]['extent'], st['extent']])
            frames[fid] = {'name': '%s and %s' % (areas[c]['name'], areas[rid]['name']), 'box': frame_box(u), 'of': [c, rid], 'cut_for': ext1(u)}
            moved += 1
    # ---- and one per small part of a country that stands apart from the country's own extent (a group of islands), with
    # that country: a map that fills nothing but such a part is drawn in this frame, so that a reader can place the
    # islands (map_rule.pick_frame, rule 0). Small: at most LAND_FRAME_SHARE of the country's land. Near: the two together
    # are at most LAND_FRAME_SPAN wide and high (30 degrees). Alone in the sea: the frame cut for the part itself shows no
    # other land (where it does, as Corsica's shows the coasts of France and Italy, a reader can place the part there, and
    # that frame is kept). No other list is given such a frame (`for_a_part_alone`).
    with_their_land = 0
    for sid in sorted(areas):
        a = areas[sid]
        lands = [p for p in a['parents'] if areas[p]['level'] == 'country'] if a['level'] == 'subunit' else []
        if not lands or not a['extent'] or not areas[lands[0]]['extent']:
            continue
        e, ce = a['extent'], areas[lands[0]]['extent']
        if not (e[2] < ce[0] or ce[2] < e[0] or e[3] < ce[1] or ce[3] < e[1]):
            continue                    # it lies in or at the country's own extent: the country's frame shows it
        u = union([ce, e])
        if a['km2'] > LAND_FRAME_SHARE * areas[lands[0]]['km2'] or max(u[2] - u[0], u[3] - u[1]) > LAND_FRAME_SPAN:
            continue
        own = [p['box'] for sus in subunits.values() for su in sus if su['id'] == sid for p in su['parts']]
        if sid not in frames or not own or other_land(frames[sid]['box'], own, land_rings):
            continue                    # its own frame shows other land
        frames['land-' + sid] = {'name': '%s and %s' % (areas[lands[0]]['name'], a['name']), 'box': frame_box(u), 'of': [lands[0], sid],
                                 'cut_for': ext1(u), 'for_a_part_alone': sid}
        with_their_land += 1
    for fid, fr in frames.items():
        fr['lonlat'] = lonlat_of_box(fr['box'])
        fr['width_to_height'] = round(fr['box'][2] / fr['box'][3], 3)
        fr['crosses_the_cut'] = bool(fr['box'][0] < -1800.05 or fr['box'][0] + fr['box'][2] > 1800.05)

    # ---- write
    top, bottom = y_of(89.999), y_of(-89.999)
    tag = lambda lid, d: '<path id="%s" d="%s"/>' % (lid, d)
    block = ('<g class="coast" transform="scale(.1)">\n' + '\n'.join(tag(*p) for p in coast_group) + '\n</g>\n'
             '<g class="land" transform="scale(.1)">\n' + '\n'.join(tag(*p) for p in land) + '\n</g>\n'
             '<g class="over" transform="scale(.1)">\n' + '\n'.join(over_first + over) + '\n</g>')
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1800 %.1f 3600 %.1f">\n'
           '<!-- Natural Earth, public domain. Miller cylindrical, central meridian 11 E; one unit is a tenth of a degree of longitude; '
           'the map repeats every 3600 units. The coast is the only line: no line is drawn between two areas. '
           'The style comes from the page. -->\n'
           '<style>.coast path{fill:var(--map-land,#e4dfd2);stroke:var(--map-line,#c7c1b3);stroke-width:.7px;stroke-linejoin:round;'
           'vector-effect:non-scaling-stroke}.land path,.over path{fill:none;stroke:none}</style>\n'
           '<!--base-->\n%s\n<!--/base-->\n</svg>\n') % (top, bottom - top, block)
    od = out_dir()
    os.makedirs(od, exist_ok=True)
    with open(os.path.join(od, 'base.svg'), 'w', encoding='utf-8') as f:
        f.write(svg)
    meta = {
        'what': 'The fixed set of named areas of the range maps. An area id resolves to the ids of the paths in base.svg that it fills.',
        'projection': {'name': 'Miller cylindrical', 'central_meridian': LON0, 'units_per_degree_of_longitude': UNIT,
                       'period': PERIOD, 'x': '(lon - 11, wrapped to [-180, 180)) * 10',
                       'y': '-(1800 / pi) * 1.25 * ln(tan(pi / 4 + 0.4 * lat))'},
        'levels': {'world': 0, 'un-region': 1, 'continent': 1, 'subregion': 2, 'country': 3, 'region': 4, 'subunit': 4, 'state': 5},
        'extent_rule': 'The box of the polygons that are at least 2% of the area\'s largest polygon. For a country of several map '
                       'subunits: the subunits of the country\'s own sub-region, and any other subunit whose box meets theirs '
                       '(within one degree). A group is the union of its members. X is periodic: the union takes the narrowest layout.',
        'sources': sources,
        'borders': borders,
        'states_left_out': left_out,
        'stitched': notes,
        'leaf_country': leaf_country,
        'areas': areas,
    }
    with open(os.path.join(od, 'areas.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    fmeta = {
        'what': 'The fixed list of frames. A frame is a box in the units of base.svg: [x, y, width, height].',
        'rule': 'Where everything filled lies in one small part of a country that stands apart from it (for_a_part_alone), a map '
                'takes the frame cut for that part with its country; such a frame is given to no other map. Else a map takes the '
                'frame of this list that was cut for exactly the union of the extents of the filled areas '
                '(cut_for), if there is one; else the smallest frame that holds that union and whose own extent (cut_for) holds '
                'the middle of it; of frames of one size the one whose middle is nearest the middle of the union; then the '
                'lesser id. A frame is picked from the extent alone; its name is printed only when the areas it was cut for '
                'hold everything filled. '
                'Nothing else enters: not how many areas are filled, not their kind, not the bird.',
        'made': 'One frame per area, and one per two neighbours (countries, or the parts of a country that lies in two continents, '
                'that share a border): the extent, 6% more on every side, at least 14 degrees of longitude wide, and grown to a '
                'width to height between 1 and 2. Also one per two sub-regions and per two continents whose extents meet, unless it would be wider than half the way round. '
                'Also one per area that borders.json made of the land of a state, with the group of states that state was in. '
                'Also one per part of a country that stands apart from the country\'s own extent, is at most 5% of its land, with it '
                'is at most 30 degrees wide and high, and shows no other land in the frame cut for it alone (a group of islands '
                'alone in the sea): that part with its country. Three frames '
                'of the world are fixed. No frame is cut for the two areas "Seven seas (open ocean)" nor for an area that goes '
                'all the way round (Antarctica). cut_for is the extent a frame was cut for.',
        'frames': frames,
    }
    with open(os.path.join(od, 'frames.json'), 'w', encoding='utf-8') as f:
        json.dump(fmeta, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')

    def size(name):
        raw = open(os.path.join(od, name), 'rb').read()
        return len(raw), len(gzip.compress(raw, 9))

    levels = collections.Counter(a['level'] for a in areas.values())
    report = {
        'points_before': simp.before, 'points_after': simp.after,
        'coast_paths': len(coast_group), 'land_paths': len(land), 'over_paths': len(over_first) + len(over),
        'coast': {'what': 'the first path of the coast group is the coast of all the land paths that touch another; '
                          'the others are the land paths that touch no other, each its own coast',
                  'bytes_of_the_first_path': len(coast_d), 'land_paths_that_are_their_own_coast': len(alone),
                  'of_those_with_two_halves_joined_at_the_180th_meridian': seams_taken_out},
        'areas': dict(levels), 'frames': len(frames), 'frames_of_two_neighbours': pairs,
        'frames_of_two_sub_regions_or_continents_that_meet': wide,
        'frames_of_an_area_of_borders_json_and_the_group_its_state_was_in': moved,
        'frames_of_a_small_part_of_a_country_with_that_country': with_their_land,
        'frames_that_cross_the_cut': sorted(k for k, f in frames.items() if f['crosses_the_cut']),
        'bytes': {n: dict(zip(('raw', 'gzip'), size(n))) for n in ('base.svg', 'areas.json', 'frames.json')},
        'states_left_out': left_out, 'stitched': notes,
        'states_cut_out_of_their_country': {
            'what': 'map_fit.py: the states of a country are cut out of the country\'s own shape. Per country: cells of the '
                    'drawing of lines; how each was given to a state; strips of land between a state\'s edge as read and the '
                    'country\'s edge, given to the state beside them; cells left to the country alone (where, area in square '
                    'units); and for each state its area as read and as written, in square units',
            'countries': fit_numbers},
        'borders': {'sha256': borders['sha256'], 'cases': {c['case']: c['choice'] for c in borders['cases']},
                    'groups': {g['group']: g['choice'] for g in borders['groups']}},
    }
    with open(os.path.join(od, 'build-numbers.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return report


if __name__ == '__main__':
    print(json.dumps(build(), ensure_ascii=False, indent=1))
