#!/usr/bin/env python3
"""map_borders.py: the places where the base takes a side, stated in one file and built from it.

    from map_borders import load, apply          (map_build.py calls these)
    python3 -I map_borders.py                    lists the cases of borders.json and the way each is built

Natural Earth draws a border where one state administers the land and another begins. borders.json holds
one entry per place where a state disputes that drawing, and says which way the base goes there:

    "as Natural Earth"   nothing is changed
    "with <code>"        the pieces are land of that country: coloured with it, no line between them
    "own area"           the pieces are one area of their own: coloured when a bird's list names it (or the
                         world, its continent or the sub-region that the way states), never with a neighbour.
                         A way that makes a new area states the sub-region it is filed under ("subregion": a
                         name as Natural Earth writes it, or null for none): the file decides it, not this tool

A piece is a shape of Natural Earth's own: a country ({"country": "CYN"}), a map subunit ({"subunit": "RUC",
"of": "RUS"}) or an area of its 1:50m layer of disputed and breakaway areas ({"disputed": "B05", "of":
"IND"}). Nothing is drawn by hand: a shape is cut out of one country and joined to another along the points
that the two already share.

`apply` changes the tables that map_build.py has read (countries, map subunits, states) before anything is
made from them, so the rest of the build runs as it did. Standard library only. No request is made.
"""
import copy
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOL = 0.002            # degrees: two points nearer than this are one point (the layers are kept to 0.001 and to 0.000001)
WAYS = ('as Natural Earth', 'own area')      # and "with <code>"


def borders_file():
    for p in (os.environ.get('BIRD_MAP_BORDERS'), os.path.join(HERE, 'borders.json'), os.path.join(HERE, '..', 'borders.json'),
              os.path.join(HERE, '..', '..', 'out', 'borders.json'), os.path.join(HERE, '..', 'map', 'borders.json'),
              os.path.join(HERE, '..', '..', 'borders.json')):      # beside build/, where the pages' folder keeps it
        if p and os.path.exists(p):
            return os.path.normpath(p)
    raise SystemExit('map_borders: borders.json not found; set BIRD_MAP_BORDERS')


def load(path=None):
    path = path or borders_file()
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
    seen = set()
    for c in doc['cases']:
        if c['case'] in seen:
            raise SystemExit('borders.json: the case %r stands twice' % c['case'])
        seen.add(c['case'])
        way = c['choice']
        if way not in WAYS and not way.startswith('with '):
            raise SystemExit('borders.json: %s: the choice must be "as Natural Earth", "own area" or "with <code>", not %r' % (c['case'], way))
        if way not in c['ways']:
            raise SystemExit('borders.json: %s: the choice %r is not one of its ways (%s)' % (c['case'], way, ', '.join(sorted(c['ways']))))
    for g in doc.get('groups', []):
        if g['group'] in seen:
            raise SystemExit('borders.json: the name %r stands twice' % g['group'])
        seen.add(g['group'])
        if g['choice'] not in g['ways']:
            raise SystemExit('borders.json: %s: the choice %r is not one of its ways (%s)' % (g['group'], g['choice'], ', '.join(sorted(g['ways']))))
    return doc, path


# ---------------------------------------------------------------- rings

def _open(ring):
    r = [(float(p[0]), float(p[1])) for p in ring]
    if len(r) > 1 and r[0] == r[-1]:
        r = r[:-1]
    out = []
    for p in r:
        if not out or out[-1] != p:
            out.append(p)
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    return out


def _area2(ring):
    """Twice the signed area: positive when the ring runs anticlockwise."""
    s = 0.0
    n = len(ring)
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        s += a[0] * b[1] - b[0] * a[1]
    return s


def rings_of(geometry):
    """Every ring of a geometry, open, the outer ones anticlockwise and the holes clockwise."""
    polys = [geometry['coordinates']] if geometry['type'] == 'Polygon' else geometry['coordinates']
    out = []
    for p in polys:
        for k, ring in enumerate(p):
            r = _open(ring)
            if len(r) < 3:
                continue
            if (_area2(r) > 0) != (k == 0):
                r.reverse()
            out.append(r)
    return out


def _inside(pt, ring):
    x, y = pt
    c = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def _inner_point(ring):
    """A point inside a ring: the middle of the widest stretch of a level line across it."""
    ys = [p[1] for p in ring]
    best = None
    for frac in (0.5, 0.37, 0.63, 0.25, 0.75):
        y = min(ys) + (max(ys) - min(ys)) * frac
        xs = []
        n = len(ring)
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            if (a[1] > y) != (b[1] > y):
                xs.append(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            w = xs[i + 1] - xs[i]
            if best is None or w > best[0]:
                best = (w, ((xs[i] + xs[i + 1]) / 2.0, y))
    return best[1]


def geometry_of(rings):
    """A MultiPolygon from loose rings: each clockwise ring is a hole of the smallest anticlockwise ring round it."""
    outers = [r for r in rings if _area2(r) > 0]
    holes = [r for r in rings if _area2(r) <= 0]
    outers.sort(key=lambda r: -abs(_area2(r)))
    polys = [[r] for r in outers]
    for h in holes:
        pt = _inner_point(h)
        home = None
        for p in polys:
            if _inside(pt, p[0]):
                home = p                       # the list runs from large to small: the last hit is the smallest
        if home is None:
            raise ValueError('a hole lies in no ring')
        home.append(h)
    return {'type': 'MultiPolygon', 'coordinates': [[[list(pt) for pt in r] + [list(r[0])] for r in p] for p in polys]}


def _ring_km2(r):
    s = 0.0
    n = len(r)
    for i in range(n):
        a, b = r[i], r[(i + 1) % n]
        s += math.radians(b[0] - a[0]) * (2 + math.sin(math.radians(a[1])) + math.sin(math.radians(b[1])))
    return -s * 6371.0 * 6371.0 / 2.0            # positive for an anticlockwise ring, negative for a hole


def km2(geometry):
    """The area on the sphere, in square kilometres (holes taken off)."""
    return abs(sum(_ring_km2(r) for r in rings_of(geometry)))


# ---------------------------------------------------------------- one point for two that all but touch

class Points:
    """The points of the reference lines (the countries), to which another layer's points are brought."""

    def __init__(self):
        self.cells = {}

    def _key(self, p):
        return (int(math.floor(p[0] / TOL)), int(math.floor(p[1] / TOL)))

    def add(self, rings):
        for r in rings:
            for p in r:
                self.cells.setdefault(self._key(p), set()).add(p)

    def near(self, p):
        kx, ky = self._key(p)
        best = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for q in self.cells.get((kx + dx, ky + dy), ()):
                    d = math.hypot(q[0] - p[0], q[1] - p[1])
                    if d <= TOL and (best is None or d < best[0]):
                        best = (d, q)
        return best[1] if best else None

    def snap(self, rings, box=None):
        """The rings with every point that has a reference point within TOL moved onto it (only the points
        inside the box, when one is given). Returns the rings and how many points were moved or already there."""
        out, on = [], 0
        for r in rings:
            q = []
            for p in r:
                s = None if box and not (box[0] <= p[0] <= box[2] and box[1] <= p[1] <= box[3]) else self.near(p)
                if s is not None:
                    on += 1
                    p = s
                if not q or q[-1] != p:
                    q.append(p)
            if len(q) > 1 and q[0] == q[-1]:
                q.pop()
            if len(q) >= 3:
                out.append(q)
        return out, on


def _on_edge(p, a, b):
    """Is p on the stretch from a to b, give or take TOL, and not at its ends?"""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d2 = dx * dx + dy * dy
    if d2 == 0:
        return False
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / d2
    if t <= 0 or t >= 1:
        return False
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) <= TOL


def add_points(rings, points):
    """Where one of the points lies on a stretch of a ring and is not yet a point of it, the stretch is
    broken there. So a line that ends on a border ends on a point of that border."""
    points = [p for p in points]
    out = []
    for r in rings:
        have = set(r)
        todo = [p for p in points if p not in have]
        if not todo:
            out.append(r)
            continue
        q = []
        n = len(r)
        for i in range(n):
            a, b = r[i], r[(i + 1) % n]
            q.append(a)
            hits = [p for p in todo if min(a[0], b[0]) - TOL <= p[0] <= max(a[0], b[0]) + TOL
                    and min(a[1], b[1]) - TOL <= p[1] <= max(a[1], b[1]) + TOL and _on_edge(p, a, b)]
            hits.sort(key=lambda p: (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2)
            q.extend(hits)
        out.append(q)
    return out


# ---------------------------------------------------------------- joining and cutting along shared points

def _combine(plus, minus=()):
    """The rings of (plus) without (minus), where every ring is one of a set that fit together along shared
    points. Each stretch that is walked once in each direction is a border inside the result and goes; what
    is left is walked into rings again."""
    edges = {}
    for r in plus:
        n = len(r)
        for i in range(n):
            e = (r[i], r[(i + 1) % n])
            edges[e] = edges.get(e, 0) + 1
    for r in minus:
        n = len(r)
        for i in range(n):
            e = (r[(i + 1) % n], r[i])
            edges[e] = edges.get(e, 0) + 1
    gone = set()
    for e in list(edges):
        back = (e[1], e[0])
        if e in edges and back in edges:
            k = min(edges[e], edges[back])
            if k:
                edges[e] -= k
                edges[back] -= k
                gone.update((e, back))
    # a ring that lost no stretch stays as it is, point for point: an island far from the piece must not be
    # walked from another point, or the simplification of the build would draw it a hair differently
    kept = []
    for r in plus:
        es = [(r[i], r[(i + 1) % len(r)]) for i in range(len(r))]
        if not any(e in gone for e in es):
            kept.append(r)
            for e in es:
                edges[e] -= 1
    return kept + _walk(edges)


def _walk(edges):
    """Stretches with a direction ({(from, to): how often}) walked into rings."""
    out_of = {}
    for (a, b), k in edges.items():
        for _ in range(k):
            out_of.setdefault(a, []).append(b)
    rings = []
    while out_of:
        start = next(iter(out_of))
        ring = [start]
        prev, here = None, start
        while True:
            nxt = out_of.get(here)
            if not nxt:
                raise ValueError('the pieces do not fit: a line ends at %r' % (here,))
            if len(nxt) == 1 or prev is None:
                b = nxt.pop(0)
            else:                                  # several ways on: take the sharpest turn to the right, which keeps each ring by itself
                ang = lambda q: (math.atan2(q[1] - here[1], q[0] - here[0]) - math.atan2(prev[1] - here[1], prev[0] - here[0])) % (2 * math.pi)
                b = min(nxt, key=ang)
                nxt.remove(b)
            if not nxt:
                del out_of[here]
            if b == start:
                break
            ring.append(b)
            prev, here = here, b
        if len(ring) >= 3 and abs(_area2(ring)) > 1e-12:
            rings.append(ring)
    return rings


SLIVER_KM2 = 1.0       # a ring smaller than this that neither side had before is a crumb of the fit, not land


def _fit(a_rings, b_rings):
    """Both sets of rings, each given the other's points where they lie on its stretches."""
    return (add_points(a_rings, [p for r in b_rings for p in r]), add_points(b_rings, [p for r in a_rings for p in r]))


def _clean(rings, had):
    keep = []
    for r in rings:
        if frozenset(r) not in had and abs(_ring_km2(r)) < SLIVER_KM2:
            continue
        keep.append(r)
    return keep


def _key(ring):
    """An open ring from its least point, towards the lesser neighbour: the same for every start and direction."""
    n = len(ring)
    k = min(range(n), key=lambda i: ring[i])
    q = ring[k:] + ring[:k]
    if q[1] > q[-1]:
        q = [q[0]] + q[:0:-1]
    return tuple(q)


def _like(rings, sources):
    """The geometry of these rings, as much like the source geometries as it can be: a ring that a source
    already had stands as it stood there (same start, same direction, same place in the list), and a new
    ring runs the way the source's rings run. The build simplifies a line from its ends, so a ring that is
    only walked the other way round could come out a hair different."""
    orig, order, sign, where, n = {}, {}, None, {}, 0
    for g in sources:
        for p in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            for k, ring in enumerate(p):
                o = _open(ring)
                if len(o) < 3:
                    continue
                if sign is None and k == 0:
                    sign = 1 if _area2(o) > 0 else -1
                key = _key(o)
                if key not in orig:
                    orig[key] = ring
                    order[key] = n
                    if k == 0:
                        for pt in o:
                            where.setdefault(pt, n)
                    n += 1
    polys = []
    for p in geometry_of(rings)['coordinates']:
        q = []
        for k, ring in enumerate(p):
            o = _open(ring)
            key = _key(o)
            if key in orig:
                q.append([list(pt) for pt in orig[key]])
                continue
            if sign is not None and (1 if _area2(o) > 0 else -1) != (sign if k == 0 else -sign):
                o = [o[0]] + o[:0:-1]
            q.append([list(pt) for pt in o] + [list(o[0])])
        outer = _open(p[0])
        at = order.get(_key(outer))
        if at is None:                      # a changed ring takes the place of the ring it shares most points with
            votes = {}
            for pt in outer:
                if pt in where:
                    votes[where[pt]] = votes.get(where[pt], 0) + 1
            at = max(votes, key=lambda i: (votes[i], -i)) if votes else n
        polys.append((at, len(polys), q))
    polys.sort(key=lambda t: t[:2])
    return {'type': 'MultiPolygon', 'coordinates': [q for _, _, q in polys]}


def join(a, b):
    """Geometry a and geometry b as one, the border between them gone."""
    ra, rb = _fit(rings_of(a), rings_of(b))
    had = {frozenset(r) for r in ra + rb}
    return _like(_clean(_combine(ra + rb), had), [a, b])


def cut(a, piece, like=None):
    """Geometry a without the piece (a geometry that lies in it and shares its points where they meet)."""
    ra, rp = _fit(rings_of(a), rings_of(piece))
    had = {frozenset(r) for r in ra}
    return _like(_clean(_combine(ra, rp), had), [like or a])


def _cross(a, b, c, d):
    """The point at which the stretch a-b crosses the stretch c-d away from the ends of both, or None."""
    rx, ry, sx, sy = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    den = rx * sy - ry * sx
    if den == 0:
        return None
    t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den
    u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den
    if 0 < t < 1 and 0 < u < 1:
        return (round(a[0] + t * rx, 6), round(a[1] + t * ry, 6))
    return None


def _crossed(a_rings, b_rings):
    """Both sets of rings with a point put in wherever a stretch of one crosses a stretch of the other."""
    def box(rings):
        xs = [p[0] for r in rings for p in r]
        ys = [p[1] for r in rings for p in r]
        return min(xs) - TOL, min(ys) - TOL, max(xs) + TOL, max(ys) + TOL
    ba, bb = box(a_rings), box(b_rings)
    x0, y0, x1, y1 = max(ba[0], bb[0]), max(ba[1], bb[1]), min(ba[2], bb[2]), min(ba[3], bb[3])

    def stretches(rings):
        out = []
        for k, r in enumerate(rings):
            n = len(r)
            for i in range(n):
                a, b = r[i], r[(i + 1) % n]
                if max(a[0], b[0]) >= x0 and min(a[0], b[0]) <= x1 and max(a[1], b[1]) >= y0 and min(a[1], b[1]) <= y1:
                    out.append((k, i, a, b))
        return out
    sa, sb = stretches(a_rings), stretches(b_rings)
    add_a, add_b = {}, {}
    for ka, ia, a, b in sa:
        for kb, ib, c, d in sb:
            if a in (c, d) or b in (c, d):
                continue
            if max(a[0], b[0]) < min(c[0], d[0]) or max(c[0], d[0]) < min(a[0], b[0]) \
                    or max(a[1], b[1]) < min(c[1], d[1]) or max(c[1], d[1]) < min(a[1], b[1]):
                continue
            x = _cross(a, b, c, d)
            if x is not None and x not in (a, b, c, d):
                add_a.setdefault((ka, ia), []).append(x)
                add_b.setdefault((kb, ib), []).append(x)

    def put(rings, add):
        out = []
        for k, r in enumerate(rings):
            q = []
            for i, a in enumerate(r):
                q.append(a)
                q.extend(sorted(set(add.get((k, i), [])), key=lambda p: (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2))
            out.append(q)
        return out
    return put(a_rings, add_a), put(b_rings, add_b)


def minus(a, b, like=None):
    """Geometry a without what geometry b covers of it. Unlike cut(), b need not lie in a: a border of a may
    run across b (a province line across a disputed piece)."""
    ra, rb = _fit(rings_of(a), rings_of(b))
    ra, rb = _crossed(ra, rb)
    ra, rb = _fit(ra, rb)
    ga, gb = geometry_of(ra), geometry_of(rb)
    had = {frozenset(r) for r in ra}

    def stretches(rings):
        return {(r[i], r[(i + 1) % len(r)]) for r in rings for i in range(len(r))}
    ea, eb = stretches(ra), stretches(rb)
    mid = lambda e: ((e[0][0] + e[1][0]) / 2.0, (e[0][1] + e[1][1]) / 2.0)
    edges = {}
    for e in ea:
        back = (e[1], e[0])
        if e in eb:                     # b lies inside a along this stretch: the border moves to b's other side
            continue
        if back in eb or not _holds(gb, mid(e)):
            edges[e] = 1
    new = set()
    for e in eb:
        back = (e[1], e[0])
        if e in ea or back in ea:
            continue
        if _holds(ga, mid(e)):          # a stretch of b inside a: the new border of a, walked the other way
            edges[back] = edges.get(back, 0) + 1
            new.update(back)
    kept = []                           # a ring of a that b does not reach stays as it is, point for point
    for r in ra:
        es = [(r[i], r[(i + 1) % len(r)]) for i in range(len(r))]
        if all(e in edges for e in es) and not any(p in new for p in r):
            kept.append(r)
            for e in es:
                edges[e] -= 1
    return _like(_clean(kept + _walk(edges), had), [like or a])


def fitted(piece, ref, host_geometries):
    """A piece of another layer brought onto the reference points, and the hosts given every point at which
    the piece's line ends on their border. Returns the piece's geometry and the hosts' geometries."""
    rings, _ = ref.snap(rings_of(piece))
    pts = [p for r in rings for p in r]
    hosts = [geometry_of(add_points(rings_of(g), pts)) for g in host_geometries]
    return geometry_of(rings), hosts


# ---------------------------------------------------------------- the tables of the build

class Tables:
    """The three tables of map_build.py (countries, map subunits, states of the 1:50m files) and Natural
    Earth's layer of disputed and breakaway areas, by code."""

    def __init__(self, data, disputed):
        self.data = data
        self.country = {f['properties']['ADM0_A3']: f for f in data['countries']['features']}
        self.subunit = {f['properties']['SU_A3']: f for f in data['subunits']['features']}
        self.state = {}
        for f in data['states50']['features']:
            code = f['properties'].get('iso_3166_2')
            if code:
                self.state[code] = f
        self.disputed = {f['properties']['BRK_A3']: f for f in (disputed or {'features': []})['features']}
        self.ref = Points()
        for f in data['countries']['features']:
            self.ref.add(rings_of(f['geometry']))
        self.log = []
        self.home = None        # the map subunit out of which the last piece was cut

    def subunits_of(self, country):
        return [f for f in self.data['subunits']['features'] if f['properties']['ADM0_A3'] == country]

    def home_subunit(self, country, geometry):
        """The map subunit of a country in which a geometry lies (by a point inside its largest ring)."""
        sus = self.subunits_of(country)
        if len(sus) == 1:
            return sus[0]
        pt = _inner_point(max(rings_of(geometry), key=lambda r: abs(_area2(r))))
        for f in sus:
            if _holds(f['geometry'], pt):
                return f
        raise ValueError('no map subunit of %s holds the piece' % country)

    def piece(self, spec):
        """(the geometry of a piece, the country that holds it in Natural Earth's drawing; None when the piece
        is a country itself)."""
        if 'country' in spec:
            if spec['country'] not in self.country:
                raise SystemExit('map_borders: no country %s' % spec['country'])
            return copy.deepcopy(self.country[spec['country']]['geometry']), None
        if 'subunit' in spec:
            return copy.deepcopy(self.subunit[spec['subunit']]['geometry']), spec['of']
        if 'disputed' in spec:
            if spec['disputed'] not in self.disputed:
                raise SystemExit('map_borders: the layer of disputed areas has no %s (is the file there?)' % spec['disputed'])
            g, _ = fitted(self.disputed[spec['disputed']]['geometry'], self.ref, [])
            for code in spec.get('less', []):       # the part that Natural Earth already draws as a country of its own
                g = cut(g, self.country[code]['geometry'])
            return g, spec['of']
        raise SystemExit('map_borders: a piece names a country, a subunit or a disputed area: %r' % (spec,))

    def take_out(self, spec, geometry, holder):
        """Cut a piece out of the country that holds it and out of that country's map subunit. Returns the
        piece as it fits the country's points."""
        c = self.country[holder]
        pt = _inner_point(max(rings_of(geometry), key=lambda r: abs(_area2(r))))
        if not _holds(c['geometry'], pt):
            raise ValueError('the piece %r does not lie in %s' % (spec, holder))
        su = self.home_subunit(holder, geometry)
        before = km2(c['geometry'])
        piece, (cg, sg) = fitted(geometry, self.ref, [c['geometry'], su['geometry']])
        c['geometry'] = cut(cg, piece, c['geometry'])
        if spec.get('subunit') != su['properties']['SU_A3']:      # (a piece that is the subunit moves whole)
            su['geometry'] = cut(sg, piece, su['geometry'])
        after, p = km2(c['geometry']), km2(piece)
        if abs(before - after - p) > 0.02 * p + 1:
            raise ValueError('%s without the piece: %d km2 before, %d after, the piece %d' % (holder, before, after, p))
        lost = 0.0
        for code in spec.get('cut_states', []):     # a state that holds a part of the piece loses that part
            st = self.state[code]
            xs = [q[0] for r in rings_of(piece) for q in r]
            ys = [q[1] for r in rings_of(piece) for q in r]
            # only the state's points beside the piece are brought onto the country's: the rest of its line stays as it is
            sr, _ = self.ref.snap(rings_of(st['geometry']), (min(xs) - 0.05, min(ys) - 0.05, max(xs) + 0.05, max(ys) + 0.05))
            sg = geometry_of(sr)
            b = km2(sg)
            st['geometry'] = minus(sg, piece, st['geometry'])
            gone = b - km2(st['geometry'])
            if gone < 1 or gone > 1.02 * p + 1:
                raise ValueError('the state %s without the piece: %d km2 before, %d after, the piece %d' % (code, b, km2(st['geometry']), p))
            lost += gone
            self.log.append('state %s: its part of the piece cut out (%d km2 before, %d after)' % (code, round(b), round(km2(st['geometry']))))
        if spec.get('cut_states') and abs(lost - p) > 0.02 * p + 1:
            raise ValueError('the states %s lose %d km2 and the piece is %d km2: another state holds a part of it'
                             % (', '.join(spec['cut_states']), lost, p))
        self.home = su
        self.ref.add(rings_of(piece))
        self.log.append('%s: a piece of %d km2 cut out (%d km2 before, %d after)' % (holder, round(p), round(before), round(after)))
        return piece

    def give(self, piece, to):
        c = self.country[to]
        before, p = km2(c['geometry']), km2(piece)
        c['geometry'] = join(c['geometry'], piece)
        after = km2(c['geometry'])
        if abs(after - before - p) > 0.02 * p + 1:
            raise ValueError('%s with the piece: %d km2 before, %d after, the piece %d' % (to, before, after, p))
        self.log.append('%s: a piece of %d km2 joined (%d km2 before, %d after)' % (to, round(p), round(before), round(after)))

    def move_states(self, codes, to, home=None):
        for code in codes:
            q = self.state[code]['properties']
            if q.get('region') and home is not None:
                q['GROUP_WAS'] = [q['adm0_a3'], q['region']]       # map_build.py cuts a frame for the area with this group
            q['adm0_a3'] = to
            q['region'] = None                      # a unit joins no group of states of the country it is counted with
            self.log.append('state %s: counted with %s' % (code, to))
        if codes and home is not None and not home['properties'].get('OWN_SHAPE'):
            # the states that stay no longer make up the part of the country they were taken from: a state's
            # line is not the piece's line. map_build.py draws that part by its own shape.
            home['properties']['OWN_SHAPE'] = True
            self.log.append('subunit %s: drawn by its own shape, since its states no longer make it up' % home['properties']['SU_A3'])

    def one_part(self, code):
        """A country of one map subunit: the subunit has the country's shape."""
        sus = self.subunits_of(code)
        if len(sus) == 1:
            sus[0]['geometry'] = copy.deepcopy(self.country[code]['geometry'])

    def rename(self, code, name):
        q = self.country[code]['properties']
        q['NAME_EN'] = q['ADMIN'] = name
        sus = self.subunits_of(code)
        if len(sus) == 1:
            sus[0]['properties']['SUBUNIT'] = name
        self.log.append('%s: named %r' % (code, name))


def _holds(geometry, pt):
    n = 0
    for r in rings_of(geometry):
        if _inside(pt, r):
            n += 1 if _area2(r) > 0 else -1
    return n > 0


def _with(t, case, to, plan):
    """The pieces are land of the country `to`."""
    if to not in t.country:
        raise SystemExit('borders.json: %s: no country %s' % (case['case'], to))
    for spec in plan.get('pieces', []):
        g, holder = t.piece(spec)
        if holder == to:
            continue
        was_one = len(t.subunits_of(to)) == 1
        if holder is None:                          # a country of Natural Earth's becomes a part of this one, under its own id
            code = spec['country']
            t.give(g, to)
            sus = t.subunits_of(code)
            for su in sus:
                q = su['properties']
                q['ADM0_A3'] = to
                q['JOINED'] = True                  # map_build.py: it does not decide where the country is filed
                if len(sus) == 1:
                    q['AREA_ID'] = code
                    if spec.get('name'):
                        q['SUBUNIT'] = spec['name']
            t.data['countries']['features'].remove(t.country.pop(code))
            for st in t.state.values():
                if st['properties']['adm0_a3'] == code:
                    st['properties']['adm0_a3'] = to
            t.log.append('%s: a part of %s, under the id it had as a country' % (code, to))
        else:
            piece = t.take_out(spec, g, holder)
            t.give(piece, to)
            if 'subunit' in spec:                   # the map subunit moves with its land
                q = t.subunit[spec['subunit']]['properties']
                q['ADM0_A3'] = to
                q['JOINED'] = True
                if spec.get('id'):
                    q['AREA_ID'] = spec['id']
                t.log.append('subunit %s: a part of %s' % (spec['subunit'], to))
            elif was_one:
                t.one_part(to)
            else:                                   # a country of several parts: the part that touches the piece takes it, else the nearest
                sus = t.subunits_of(to)
                near = [su for su in sus if _touch(su['geometry'], piece)] or [min(sus, key=lambda su: _apart(su['geometry'], piece))]
                near[0]['geometry'] = join(near[0]['geometry'], piece)
            t.move_states(spec.get('states', []), to, None if 'subunit' in spec else t.home)


def _touch(a, b):
    pa = {p for r in rings_of(a) for p in r}
    return any(p in pa for r in rings_of(b) for p in r)


def _apart(a, b):
    """How far two geometries lie apart, in degrees, from point to point (enough to tell the nearest)."""
    pb = [p for r in rings_of(b) for p in r]
    step = max(1, len(pb) // 40)
    pb = pb[::step]
    return min(math.hypot(p[0] - q[0], p[1] - q[1]) for r in rings_of(a) for p in r for q in pb)


def _own(t, case, plan):
    """The pieces are one area of their own."""
    code = plan.get('area')
    made = None
    for spec in plan.get('pieces', []):
        g, holder = t.piece(spec)
        if holder is None:
            if spec['country'] != code:
                raise SystemExit('borders.json: %s: the country %s is not the area %s' % (case['case'], spec['country'], code))
            continue
        piece = t.take_out(spec, g, holder)
        t.one_part(holder)
        if code in t.country:
            t.give(piece, code)
        else:
            made = piece if made is None else join(made, piece)
        t.move_states(spec.get('states', []), code, t.home)
    if code is None:
        return
    if code in t.country:
        t.one_part(code)
    elif made is not None:                          # a new area, filed under the sub-region that the file states
        first = next(s for s in plan['pieces'] if 'disputed' in s)
        src = t.disputed[first['disputed']]['properties']
        name = plan.get('name') or src['BRK_NAME']
        if 'subregion' not in plan:
            raise SystemExit('borders.json: %s: the way "own area" makes a new area and must state "subregion": a sub-region\'s name '
                             '(Natural Earth files the piece under %r), or null for none' % (case['case'], src['SUBREGION']))
        sub = plan['subregion']
        known = {f['properties']['SUBREGION'] for f in t.data['countries']['features']}
        if sub is not None and sub not in known:
            raise SystemExit('borders.json: %s: Natural Earth has no sub-region %r' % (case['case'], sub))
        props = {'ADM0_A3': code, 'SU_A3': code, 'ADMIN': name, 'NAME_EN': name, 'SUBUNIT': name, 'CONTINENT': src['CONTINENT'],
                 'SUBREGION': sub, 'REGION_UN': src['REGION_UN'], 'BORDERS_FROM': 'BRK_A3 of ne_50m_admin_0_breakaway_disputed_areas',
                 'CUT_OUT': True}                   # map_build.py: no ring is drawn round it
        c = {'type': 'Feature', 'properties': dict(props), 'geometry': made}
        t.data['countries']['features'].append(c)
        t.country[code] = c
        su = {'type': 'Feature', 'properties': dict(props), 'geometry': copy.deepcopy(made)}
        t.data['subunits']['features'].append(su)
        t.subunit[code] = su
        t.log.append('%s: a new area, %s, of %d km2, filed under %s (Natural Earth files the piece under %s)'
                     % (code, name, round(km2(made)), sub or 'no sub-region', src['SUBREGION']))
    if plan.get('name') and code in t.country:
        t.rename(code, plan['name'])


def apply(data, doc, disputed=None):
    """Change the tables as borders.json says. Returns what was done, case by case."""
    t = Tables(data, disputed)
    done = []
    for case in doc['cases']:
        n = len(t.log)
        way = case['choice']
        plan = case['ways'][way] or {}
        if way.startswith('with '):
            _with(t, case, way[5:], plan)
        elif way == 'own area':
            _own(t, case, plan)
        for code, name in sorted(plan.get('names', {}).items()):
            t.rename(code, name)
        done.append({'case': case['case'], 'choice': way, 'done': t.log[n:]})
    return done


def apply_groups(data, doc):
    """The groupings of borders.json: under which sub-region a map subunit is filed. Returns what was done."""
    subunit = {f['properties']['SU_A3']: f for f in data['subunits']['features']}
    done = []
    for g in doc.get('groups', []):
        way = g['choice']
        log = []
        for code, value in sorted((g['ways'][way] or {}).get('subregion', {}).items()):
            if code not in subunit:
                raise SystemExit('borders.json: %s: no map subunit %s' % (g['group'], code))
            q = subunit[code]['properties']
            log.append('subunit %s: filed under %s (Natural Earth: %s)' % (code, value or 'no sub-region', q['SUBREGION']))
            q['SUBREGION'] = value
        done.append({'group': g['group'], 'choice': way, 'done': log})
    return done


if __name__ == '__main__':
    doc, path = load(sys.argv[1] if len(sys.argv) > 1 else None)
    for c in doc['cases']:
        print('%-28s %-18s other ways: %s' % (c['case'], c['choice'], ', '.join(w for w in c['ways'] if w != c['choice']) or 'none'))
