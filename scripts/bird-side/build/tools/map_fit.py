"""map_fit.py: the states of a country, cut out of the country's own shape.

The country's shape and the shapes of its states come from different files of Natural Earth, and for two
countries from files of different detail. So the edge of a state and the edge of its country, or of the
country next to it, are not the same points everywhere: thin strips of land lie between them that no state
holds, and a state reaches a little over the country's edge elsewhere. The map draws no line between two
areas, so nothing hides such a strip.

fit(country_rings, states) gives every state new rings, so that
  - the outer edge of the states is the country's own edge, point for point;
  - two states that meet have their common edge point for point;
  - no state lies on another.
It keeps the lines between the states where they are. It takes no point from anywhere but the two shapes.

How: the country's outline and the edges of the states that lie inside the country are taken as one drawing
of lines. Where an edge of a state leaves the country, it is cut off and its last point inside is joined to
the nearest corner of the outline. The cells of that drawing are the new pieces of the states: a cell goes to
the state whose own edges lie round it; a thin or small cell that no state's edges lie round (a strip
between a state's old edge and the country's edge) goes to the state next to it; a cell that lies in a
state's old shape goes to that state; any other cell is left to the country alone and is counted.

All points are whole numbers, and every test of side and crossing is exact.
"""

import collections
import math

STRIP = 64                   # height of a strip of the index, in the units of the points
THIN = 20.0                  # a cell is thin when twice its area over its outline is less than this (0.2 degree)
SMALL = 40000.0              # a cell is small when its area is less than this (4 square degrees at the equator)
TRIES = 16                   # corners of the outline tried for one join


def area2(ring):
    """Twice the area of a ring, with its sign: the sign says which way round the ring runs."""
    total = 0
    for i in range(len(ring)):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % len(ring)]
        total += x1 * y2 - x2 * y1
    return total


def _in_ring(x, y, ring):
    inside = False
    for i in range(len(ring)):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % len(ring)]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def one_way(rings):
    """The rings of one path, each turned so that the path's land lies on the same side of every edge: a ring
    that lies in an even number of the path's other rings (an outline) runs one way round, a ring that lies
    in an odd number (a hole) the other way. The files do not hold to that: the ring of a small enclave and
    the ring of a piece cut out by map_borders run the other way round than their neighbours' rings."""
    boxes = [(min(p[0] for p in r), min(p[1] for p in r), max(p[0] for p in r), max(p[1] for p in r)) for r in rings]
    out = []
    for n, ring in enumerate(rings):
        if len(ring) < 3 or area2(ring) == 0:
            continue                                         # no land in it: it has no side
        k = next(i for i in range(len(ring)) if ring[i] != ring[(i + 1) % len(ring)])
        (x1, y1), (x2, y2) = ring[k], ring[(k + 1) % len(ring)]
        left = area2(ring) > 0                               # a point just inside the ring, next to its first edge
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        nx, ny = (-dy / length, dx / length) if left else (dy / length, -dx / length)
        x, y = (x1 + x2) / 2 + nx * 0.01, (y1 + y2) / 2 + ny * 0.01
        depth = 0
        for m, other in enumerate(rings):
            b = boxes[m]
            if m != n and b[0] <= x <= b[2] and b[1] <= y <= b[3] and _in_ring(x, y, other):
                depth += 1
        hole = depth % 2 == 1
        out.append(ring if (area2(ring) > 0) != hole else ring[::-1])
    return out


def chain(directed, what='a ring'):
    """Closed rings from edges with a direction. directed: {(a, b): times}. An edge and its opposite take
    each other away first; that takes one edge that comes into a point and one that goes out of it, so what
    is left closes."""
    nxt = collections.defaultdict(list)
    for (a, b), times in directed.items():
        left = times - directed.get((b, a), 0)
        if left > 0:
            nxt[a].extend([b] * left)
    for a in nxt:
        nxt[a].sort(reverse=True)
    rings = []
    for start in sorted(nxt):
        while nxt[start]:
            ring, cur = [start], nxt[start].pop()
            while cur != start:
                ring.append(cur)
                if not nxt[cur]:
                    raise SystemExit('map_fit: %s does not close at %r' % (what, cur))
                cur = nxt[cur].pop()
            rings.append(ring)
    return rings


def without_seams(rings):
    """The rings of one path joined where two of them have an edge in common, or where a ring runs out along
    an edge and back (Natural Earth cuts its shapes at the 180th meridian). None when there is no such edge."""
    directed = collections.Counter()
    for ring in one_way(rings):
        n = len(ring)
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            if a != b:
                directed[(a, b)] += 1
    if not any((b, a) in directed for a, b in directed):
        return None
    return [r for r in chain(directed, 'a path') if len(r) >= 3 and area2(r) != 0]


def _cross(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def _between(a, b, p):
    """p lies on the line through a and b: is it on the stretch from a to b, ends included?"""
    return min(a[0], b[0]) <= p[0] <= max(a[0], b[0]) and min(a[1], b[1]) <= p[1] <= max(a[1], b[1])


class Strips:
    """Edges, kept by horizontal strip, to ask: is a point on an edge, is it inside, does a stretch meet an edge."""

    def __init__(self, edges=()):
        self.strips = collections.defaultdict(list)
        for a, b in edges:
            self.add(a, b)

    def add(self, a, b):
        for k in range(int(min(a[1], b[1]) // STRIP), int(max(a[1], b[1]) // STRIP) + 1):
            self.strips[k].append((a, b))

    def on_edge(self, p):
        for a, b in self.strips.get(int(p[1] // STRIP), ()):
            if _cross(a, b, p) == 0 and _between(a, b, p):
                return True
        return False

    def inside(self, p):
        """Even-odd rule, for a point that lies on no edge."""
        x, y = p
        inside = False
        for (x1, y1), (x2, y2) in self.strips.get(int(y // STRIP), ()):
            if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
                inside = not inside
        return inside

    def meets(self, p, q):
        """Does the stretch p-q cross an edge, lie along one, pass through the end of one, or end on one
        away from its ends? (To end at the end of an edge is no meeting.)"""
        x0, x1 = min(p[0], q[0]), max(p[0], q[0])
        seen = set()
        for k in range(int(min(p[1], q[1]) // STRIP), int(max(p[1], q[1]) // STRIP) + 1):
            for e in self.strips.get(k, ()):
                a, b = e
                if max(a[0], b[0]) < x0 or min(a[0], b[0]) > x1 or e in seen:
                    continue
                seen.add(e)
                if (a == p and b == q) or (a == q and b == p):
                    return True                                       # the same stretch
                d1, d2, d3, d4 = _cross(a, b, p), _cross(a, b, q), _cross(p, q, a), _cross(p, q, b)
                if ((d1 > 0) != (d2 > 0)) and d1 != 0 and d2 != 0 and ((d3 > 0) != (d4 > 0)) and d3 != 0 and d4 != 0:
                    return True                                       # they cross
                if d1 == 0 and d2 == 0:                               # on one line
                    lo, hi = sorted((p, q))
                    la, lb = sorted((a, b))
                    if max(lo, la) < min(hi, lb):
                        return True                                   # they lie along each other
                    continue
                if d1 == 0 and _between(a, b, p) and p != a and p != b:
                    return True
                if d2 == 0 and _between(a, b, q) and q != a and q != b:
                    return True
                if d3 == 0 and _between(p, q, a) and a != p and a != q:
                    return True
                if d4 == 0 and _between(p, q, b) and b != p and b != q:
                    return True
        return False


def _edges(ring):
    n = len(ring)
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        if a != b:
            yield a, b


def same_turn(country_rings, polygons, period):
    """Each polygon of a state (a list of rings, changed in place) moved by whole turns of the base to where the
    country has its land. Every polygon is laid on the periodic axis for itself, so a state's island near the
    180th meridian can lie a whole turn away from the same island in the country's shape. How many were moved."""
    land = Strips(e for ring in country_rings for e in _edges(ring))
    corners = {p for ring in country_rings for p in ring}
    moved = 0
    for rings in polygons:
        ring = rings[0]
        tries = [ring[i] for i in range(0, len(ring), max(1, len(ring) // 8))]
        best, most = 0, -1
        for k in (0, 1, -1):
            hits = 0
            for x, y in tries:
                q = (x + k * period, y)
                if q in corners or land.on_edge(q) or land.inside(q):
                    hits += 1
            if hits > most:
                best, most = k, hits
        if best:
            moved += 1
            for r in rings:
                r[:] = [(x + best * period, y) for x, y in r]
    return moved


def corners_on_edges(country_rings, state_rings, reach=1.0):
    """{edge of the country (a, b) with a < b: [points to put into it, in order from a]}.

    A point where two states of the country meet and that is no corner of the country's outline, but lies on
    an edge of it (or closer to it than `reach`, which is what rounding to whole numbers can do): the corner
    of the two states has to be a corner of the country too, or the line between the two states ends in the
    middle of an edge."""
    times = collections.Counter()
    for rings in state_rings:
        for p in {p for ring in rings for p in ring}:
            times[p] += 1
    corners = {p for ring in country_rings for p in ring}
    index = Strips(e for ring in country_rings for e in _edges(ring))
    plan = collections.defaultdict(list)
    for p in sorted(q for q, n in times.items() if n > 1 and q not in corners):
        best = None
        for k in (int((p[1] - reach) // STRIP), int((p[1] + reach) // STRIP)):
            for a, b in index.strips.get(k, ()):
                dx, dy = b[0] - a[0], b[1] - a[1]
                t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / float(dx * dx + dy * dy)
                if 0 < t < 1:
                    d = math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
                    if d <= reach and (best is None or d < best[0]):
                        best = (d, (a, b) if a < b else (b, a))
        if best:
            plan[best[1]].append(p)
    for (a, b), pts in plan.items():
        pts.sort(key=lambda q: (q[0] - a[0]) ** 2 + (q[1] - a[1]) ** 2)
    return dict(plan)


def put_in(rings, plan):
    """The points of the plan put into every ring that has the edge (rings changed in place). How many."""
    count = 0
    for ring in rings:
        n = len(ring)
        if not any((((ring[i], ring[(i + 1) % n]) if ring[i] < ring[(i + 1) % n] else (ring[(i + 1) % n], ring[i])) in plan)
                   for i in range(n)):
            continue
        out = []
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            out.append(a)
            pts = plan.get((a, b) if a < b else (b, a))
            if pts:
                out.extend(pts if a < b else pts[::-1])
                count += len(pts)
        ring[:] = out
    return count


def fit(country_rings, states):
    """(new rings of every state, numbers about what was done).

    country_rings: the rings of the country's own path. states: state id -> its rings as read. A state that
    has no land in this country gets no ring."""
    outline = one_way(country_rings)
    out_dir = set()
    for ring in outline:
        out_dir.update(_edges(ring))
    corners = sorted({a for a, b in out_dir})
    corner_set = set(corners)
    walls = Strips(out_dir)                       # the outline; the kept edges of states and the joins come to it
    land = Strips(out_dir)                        # the outline only: what is inside the country

    def in_country(p):
        return p in corner_set or (not land.on_edge(p) and land.inside(p))

    # ---- the edges of the states: on the outline, inside the country (kept), or cut off
    old = {sid: one_way(rings) for sid, rings in states.items()}
    owner = {}                                    # an edge with its direction -> the state whose land lies on its left
    for sid in sorted(old):
        for ring in old[sid]:
            for a, b in _edges(ring):
                owner.setdefault((a, b), sid)
    kept, cut = set(), set()
    for a, b in sorted(owner):
        key = (a, b) if a < b else (b, a)
        if key in kept or key in cut or (a, b) in out_dir or (b, a) in out_dir:
            continue
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if in_country(a) and in_country(b) and not land.meets(a, b) and not land.on_edge(mid) and land.inside(mid):
            kept.add(key)
        else:
            cut.add(key)
    for a, b in sorted(kept):
        walls.add(a, b)

    # ---- where an edge was cut off, its end inside the country is joined to a corner of the outline
    ends_of = collections.defaultdict(int)
    for a, b in kept:
        ends_of[a] += 1
        ends_of[b] += 1
    loose = sorted({p for edge in cut for p in edge if p not in corner_set and ends_of[p] and in_country(p)})
    joins, no_join = set(), []
    for p in loose:
        near = sorted(corners, key=lambda c: ((c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2, c))[:TRIES]
        for c in near:
            if not walls.meets(p, c):
                mid = ((p[0] + c[0]) / 2, (p[1] + c[1]) / 2)
                if land.inside(mid):
                    joins.add((p, c) if p < c else (c, p))
                    walls.add(p, c)
                    break
        else:
            no_join.append(p)

    # ---- the drawing: outline, kept edges, joins. An edge that hangs loose at one end goes.
    lines = {((a, b) if a < b else (b, a)) for a, b in out_dir} | kept | joins
    fixed = {((a, b) if a < b else (b, a)) for a, b in out_dir}
    at = collections.defaultdict(set)
    for a, b in lines:
        at[a].add(b)
        at[b].add(a)
    hanging = [p for p in at if len(at[p]) == 1]
    dropped = 0
    while hanging:
        p = hanging.pop()
        if len(at[p]) != 1:
            continue
        q = next(iter(at[p]))
        if ((p, q) if p < q else (q, p)) in fixed:
            continue
        at[p].discard(q)
        at[q].discard(p)
        dropped += 1
        if len(at[q]) == 1:
            hanging.append(q)

    # ---- the cells: walk round each, keeping it on the left
    order = {}
    for p, others in at.items():
        order[p] = sorted(others, key=lambda q: (math.atan2(q[1] - p[1], q[0] - p[0]), q))
    place_of = {p: {q: i for i, q in enumerate(qs)} for p, qs in order.items()}
    done = set()
    cells = []
    for p in sorted(order):
        for q in order[p]:
            if (p, q) in done:
                continue
            ring, a, b = [], p, q
            while (a, b) not in done:
                done.add((a, b))
                ring.append(a)
                nxt = order[b][place_of[b][a] - 1]
                a, b = b, nxt
            cells.append(ring)
    faces, holes = [], []
    for ring in cells:
        twice = area2(ring)
        if twice == 0:
            continue
        if any((b, a) in out_dir and (a, b) not in out_dir for a, b in _edges(ring)):
            continue                                          # the sea lies on its left
        (faces if twice > 0 else holes).append(ring)

    # ---- whose cell
    tests = {}

    def old_state_at(pt):
        for sid in sorted(old):
            if sid not in tests:
                tests[sid] = Strips(e for ring in old[sid] for e in _edges(ring))
            if not tests[sid].on_edge(pt) and tests[sid].inside(pt):
                return sid
        return None

    def point_in(ring, k=0, depth=0.05):
        a, b = list(_edges(ring))[k]
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        return ((a[0] + b[0]) / 2 - (b[1] - a[1]) / length * depth, (a[1] + b[1]) / 2 + (b[0] - a[0]) / length * depth)

    def old_state_of(ring):
        """The state in whose old shape most of a few points just inside the cell lie."""
        n = len(list(_edges(ring)))
        seen = collections.Counter()
        for k in range(0, n, max(1, n // 12)):
            for depth in (0.05, 1.0):
                pt = point_in(ring, k, depth)
                if _in_ring(pt[0], pt[1], ring):
                    sid = old_state_at(pt)
                    if sid:
                        seen[sid] += 1
        return max(sorted(seen), key=lambda s: seen[s]) if seen else None

    given = []                                               # (ring, state or None)
    numbers = {'cells': len(faces), 'by_own_edges': 0, 'strips_given_to_the_state_beside': 0, 'by_old_shape': 0,
               'left_to_the_country': [], 'cells_with_the_edges_of_two_states': [], 'edges_kept': len(kept), 'edges_cut_off': len(cut), 'joins': len(joins),
               'ends_not_joined': len(no_join), 'loose_edges_dropped': dropped}
    for ring in faces:
        own, beside = collections.Counter(), collections.Counter()
        around = 0.0
        for a, b in _edges(ring):
            length = math.hypot(b[0] - a[0], b[1] - a[1])
            around += length
            if (a, b) in owner:
                own[owner[(a, b)]] += length
            elif (b, a) in owner:
                beside[owner[(b, a)]] += length
        size = area2(ring) / 2.0
        if own:
            sid = max(sorted(own), key=lambda s: own[s])
            numbers['by_own_edges'] += 1
            rest = sum(own.values()) - own[sid]
            if rest > 0.1 * own[sid] and size > SMALL / 40:
                numbers['cells_with_the_edges_of_two_states'].append(
                    {'at': list(min(ring)), 'area': round(size / 100.0, 2), 'edges': {k: round(v / 10.0, 1) for k, v in sorted(own.items())}})
        elif beside and (size < SMALL or 2 * size / around < THIN):
            sid = max(sorted(beside), key=lambda s: beside[s])
            numbers['strips_given_to_the_state_beside'] += 1
        else:
            sid = old_state_of(ring)
            if sid:
                numbers['by_old_shape'] += 1
            else:
                numbers['left_to_the_country'].append({'at': list(min(ring)), 'area': round(size / 100.0, 2)})
        given.append((ring, sid))
    boxed = [(ring, sid, area2(ring), min(p[0] for p in ring), min(p[1] for p in ring), max(p[0] for p in ring),
              max(p[1] for p in ring)) for ring, sid in given]
    for ring in holes:                                       # a hole belongs to the smallest cell round it
        x, y = point_in(ring)
        best = None
        for face, sid, twice, x0, y0, x1, y1 in boxed:
            if x0 <= x <= x1 and y0 <= y <= y1 and _in_ring(x, y, face) and (best is None or twice < best[0]):
                best = (twice, sid)
        if best:
            given.append((ring, best[1]))

    # ---- the new rings
    directed = collections.defaultdict(collections.Counter)
    whole = collections.Counter()
    for ring, sid in given:
        if sid:
            for a, b in _edges(ring):
                directed[sid][(a, b)] += 1
                whole[(a, b)] += 1
    alone = {e for ring, sid in given if not sid for e in _edges(ring)}
    # what is left when every edge that two states have is taken away: the country's own edge, or the edge of a
    # cell that was left to the country. Anything else would be an edge between a state and nothing.
    numbers['edges_between_a_state_and_nothing'] = sum(
        1 for (a, b), times in whole.items()
        if times > whole.get((b, a), 0) and (a, b) not in out_dir and (b, a) not in alone)
    numbers['edges_between_a_state_and_land_left_to_the_country'] = sum(
        1 for (a, b), times in whole.items()
        if times > whole.get((b, a), 0) and (a, b) not in out_dir and (b, a) in alone)
    new = {}
    for sid in sorted(states):
        rings = [r for r in chain(directed[sid], 'the state ' + sid) if len(r) >= 3 and area2(r) != 0] if sid in directed else []
        new[sid] = rings
        numbers.setdefault('area', {})[sid] = [round(sum(area2(r) for r in old[sid]) / 200.0, 1),
                                               round(sum(area2(r) for r in rings) / 200.0, 1)]
    return new, numbers
