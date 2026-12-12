#!/usr/bin/env python3
"""sightings_rule.py: from a bird's squares to what its map of recorded sightings draws.

    from sightings_rule import plan, step_of, STEPS, SHADES, MIN_YEARS, MIN_HEXAGONS, MIN_RECORDS

Every number of the rule stands in this file, in the block below, and nowhere else.

The rule, whole:

1. A square's middle falls into a hexagon (sightings_grid.py). A hexagon's records are the sum of its squares'.
2. What is not drawn. A hexagon is drawn when one of its squares has records from at least MIN_YEARS different
   years, or when it shares a side with a hexagon that is drawn. So a group of hexagons that touch is drawn when
   one of them has such a square, and a single report far from all others is left out.
3. The shade. A drawn hexagon takes the step of STEPS that its records reach: the same steps for every bird.
4. The frame. The fills' rule (map_rule.py), given the box round the drawn hexagons in place of the box round the
   filled areas: the frame of the fixed list that was cut for exactly that box, if there is one; else the
   smallest frame that holds the box and whose own extent holds the middle of it; of frames of one size the one
   whose middle is nearest; then the lesser id. A box that goes all the way round takes the smallest frame that
   goes all the way round and holds it from north to south.
   Two things are added, for boxes the filled areas never have. A hexagon may stick out beyond 84 degrees
   north, where the frames of the world end: the box is taken as far as that edge and the hexagon is cut
   there. A hexagon that lies wholly north of that edge (no land lies there) is in no map, whatever the frame:
   it is not drawn and not counted as drawn, it is counted apart, and the words say so ("north of 84° N"). So
   every hexagon the words count stands in the picture. And the box round the hexagons is the narrowest of the ways to lay them out round the map; when no
   frame holds that one (hexagons on three continents: the narrowest way may run across the edge of every
   frame of the world), the next narrowest is tried, and so on; when no frame holds any, the hexagons are
   taken to go all the way round. So a bird of several continents gets a frame of the world, and the one of
   them that shows its hexagons in one piece.
5. The size. The frame says how wide a hexagon is (sightings_grid.size_for), and the hexagons say which frame
   it is. So the widths are tried from the least: the first width that is wide enough for the frame its own
   drawn hexagons get is taken.
6. The fallback. A bird with fewer than MIN_HEXAGONS drawn hexagons, or fewer than MIN_RECORDS records in them,
   gets no map of sightings: its page keeps the map filled by named lands.

What the rule does not stop, and the report therefore names (far_groups below): the frame goes round every drawn
hexagon. One far square with records from MIN_YEARS years is drawn, so it can widen the frame, and with the
frame the hexagons, until fewer than MIN_HEXAGONS are left and the bird has no map.

Nothing else enters: not the bird's name, not its card, not the order of the lines.

Standard library only. No request.
"""
from sightings_grid import LADDER, Grid, size_for

# ---------------------------------------------------------------- the numbers

# The steps of shade: a hexagon with 1 to 9 records, 10 to 99, 100 to 999, 1,000 to 9,999, 10,000 or more.
STEPS = (1, 10, 100, 1000, 10000)
# Their colours, from the lightest: one hue (the brown of the map's land, its coast line and the page's ink; none
# of the four colours a filled map uses), darker for more. Against the land (#e4dfd2) their contrast is 3.0, 4.5,
# 6.9, 10.5 and 14.4 to 1, against the sea (#f5f6f1) 3.7, 5.5, 8.4, 12.9 and 17.7 to 1; two neighbouring steps
# differ by 1.37 to 1 at the least. The steps are wider apart at the dark end, where the eye tells less.
SHADES = ('#967961', '#805c3d', '#64401d', '#40260c', '#190c03')
# The same steps for a page's dark colours (land #342f29, sea #211e1a), where more is lighter: 3.1, 4.4, 6.1, 8.3
# and 11.1 to 1 against that land. A page uses them only where it has such colours; the site has none.
SHADES_DARK = ('#947355', '#b38d6c', '#cda98a', '#e6c7ad', '#fbe7d7')
# What is not drawn: a hexagon needs a square with records from this many different years, or a drawn neighbour.
MIN_YEARS = 2
# A file without the column of years: a hexagon then needs this many records, or a drawn neighbour.
MIN_RECORDS_WITHOUT_YEARS = 2
# The fallback: with fewer drawn hexagons, or fewer records in them, a bird gets no map of sightings.
MIN_HEXAGONS = 8
MIN_RECORDS = 50
# A hexagon is drawn a little smaller than its place, so that two neighbours stay two.
SHRINK = 0.92
# Where the frames of the world end in the north, in whole degrees (frames.json: the frame `world`), for the
# words; and how far south of that edge, in units of the map, a hexagon must reach to be on a map.
NORTH = 84
NORTH_SLACK = 1.0
# Not a number of the rule; what the report looks for. Groups of drawn hexagons that touch no other group and
# that together hold less than this share of the drawn records are "small far groups": the report names every
# bird whose frame, or whose having a map at all, such groups decide.
SMALL_SHARE = 0.01

# ----------------------------------------------------------------

PERIOD = 3600.0


# The hexagon of every square that was asked for, by width: a square falls into the same hexagon every time.
_TABLES = {}


def step_of(records):
    """Which step a number of records reaches: 0 for the first. Fewer than the first step's is no step."""
    if records < STEPS[0]:
        raise ValueError('a hexagon with %r records has no shade' % (records,))
    step = 0
    for i, least in enumerate(STEPS):
        if records >= least:
            step = i
    return step


def hexagons(squares, grid, projection):
    """{hexagon: [records, the most years any of its squares has, squares]} of a bird's squares.
    squares: (lat_cell, lon_cell, records, years) each; years may be None where the file has no such column."""
    out = {}
    table = _TABLES.setdefault((grid.width, grid.period), {})
    for lat_cell, lon_cell, records, years in squares:
        h = table.get((lat_cell, lon_cell))
        if h is None:
            h = table[(lat_cell, lon_cell)] = grid.of_point(*projection.square_middle(lat_cell, lon_cell))
        got = out.get(h)
        if got is None:
            out[h] = [records, years, 1]
        else:
            got[0] += records
            if years is not None and (got[1] is None or years > got[1]):
                got[1] = years
            got[2] += 1
    return out


def stands_by_itself(records, years):
    """Whether a hexagon is drawn without a drawn neighbour."""
    if years is None:
        return records >= MIN_RECORDS_WITHOUT_YEARS
    return years >= MIN_YEARS


def shown(box, frame_box):
    """Whether a frame shows a hexagon, or a part of it. box: the hexagon's (x0, y0, x1, y1)."""
    fx, fy, fw, fh = frame_box
    return (box[3] > fy and box[1] < fy + fh
            and any(box[2] + k * PERIOD > fx and box[0] + k * PERIOD < fx + fw for k in (-1, 0, 1)))


def groups(hexagons_, grid):
    """The groups of hexagons that touch (share a side), each a set; the group with the most records first."""
    left, out = set(hexagons_), []
    for start in sorted(hexagons_, key=lambda h: (h[1], h[0])):
        if start not in left:
            continue
        left.discard(start)
        group, edge = {start}, [start]
        while edge:
            nxt = []
            for h in edge:
                for nb in grid.neighbours(h):
                    if nb in left:
                        left.discard(nb)
                        group.add(nb)
                        nxt.append(nb)
            edge = nxt
        out.append(group)
    out.sort(key=lambda g: (-sum(hexagons_[h][0] for h in g), min((h[1], h[0]) for h in g)))
    return out


def drawn_of(found, grid):
    """(drawn, left out) of the hexagons that hold records: point 2 of the rule."""
    drawn = {h for h, (records, years, n) in found.items() if stands_by_itself(records, years)}
    edge = list(drawn)
    while edge:
        nxt = []
        for h in edge:
            for nb in grid.neighbours(h):
                if nb in found and nb not in drawn:
                    drawn.add(nb)
                    nxt.append(nb)
        edge = nxt
    return ({h: v for h, v in found.items() if h in drawn}, {h: v for h, v in found.items() if h not in drawn})


# ---------------------------------------------------------------- the frame: the fills' rule, for a box

def _norm(x):
    return (x + PERIOD / 2) % PERIOD - PERIOD / 2


def union(boxes):
    """The smallest box that holds them all; of the ways to lay them out round the map, the narrowest."""
    boxes = [b for b in boxes if b]
    if not boxes:
        return None
    y0 = min(b[1] for b in boxes)
    y1 = max(b[3] for b in boxes)
    iv = [(_norm(b[0]), b[2] - b[0]) for b in boxes]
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


def layouts(boxes):
    """Every way to lay the boxes out round the map, as the box round them, the narrowest first. The first is
    union(boxes)."""
    boxes = [b for b in boxes if b]
    if not boxes:
        return []
    y0 = min(b[1] for b in boxes)
    y1 = max(b[3] for b in boxes)
    round_the_world = (-PERIOD / 2, y0, PERIOD / 2, y1)
    iv = sorted({(_norm(b[0]), b[2] - b[0]) for b in boxes})
    if any(w >= PERIOD - 1e-6 for _, w in iv):
        return [round_the_world]
    ways = sorted((round(max(((a - s) % PERIOD) + w for a, w in iv), 6), s) for s in sorted({a for a, _ in iv}))
    return [(s, y0, s + width, y1) if width < PERIOD else round_the_world for width, s in ways]


def _holds(box, ext, tol=0.6):
    x, y, w, h = box
    if ext[1] < y - tol or ext[3] > y + h + tol:
        return False
    for k in (-1, 0, 1):
        if x - tol <= ext[0] + k * PERIOD and ext[2] + k * PERIOD <= x + w + tol:
            return True
    return False


def frame_for(ext, frames, or_none=False):
    """The frame of the fixed list for a box (x0, y0, x1, y1): the filled maps' rule. Where no frame holds the
    box it gives the widest frame of the world, as that rule does, or None when asked to."""
    if ext is None:
        return dict(frames['world'], id='world')
    # The filled maps' rule asks first whether the whole box lies in one small part of a country that stands apart
    # from it in the sea (a group of islands). Such a box takes the frame cut for that part together with its
    # country, so that a reader can place the islands, and that frame is given to no other box. (A list of frames
    # that names no such part, as the list was before the rule had the step, is read as it was.)
    for fid in sorted(frames):
        part = frames[fid].get('the_part_alone')
        if part and all(part[k] - 0.6 <= ext[k] for k in (0, 1)) and all(ext[k] <= part[k] + 0.6 for k in (2, 3)):
            return dict(frames[fid], id=fid)
    frames = {fid: f for fid, f in frames.items() if not f.get('for_a_part_alone')}
    # No frame reaches beyond the widest frame of the world, north or south (84 degrees north, the pole in the
    # south). A hexagon that sticks out there is cut at the frame's edge, and the box is taken as far as that edge.
    wide = frames['world-antarctica']['box']
    ext = (ext[0], max(ext[1], wide[1]), ext[2], min(ext[3], wide[1] + wide[3]))
    exact = sorted((isinstance(f['of'], list), fid) for fid, f in frames.items()
                   if f.get('cut_for') and all(abs(a - b) <= 0.06 for a, b in zip(f['cut_for'], ext)))
    if exact:
        return dict(frames[exact[0][1]], id=exact[0][1])
    round_the_world = ext[2] - ext[0] >= PERIOD - 1e-6
    ex, ey = (ext[0] + ext[2]) / 2.0, (ext[1] + ext[3]) / 2.0
    fits = []
    for fid, f in frames.items():
        x, y, w, h = f['box']
        if round_the_world:
            holds = w >= PERIOD - 1e-6 and y - 0.6 <= ext[1] and ext[3] <= y + h + 0.6
        else:
            holds = _holds(f['box'], ext)
        if holds and f.get('cut_for') and not round_the_world:
            c = f['cut_for']
            holds = c[1] - 0.6 <= ey <= c[3] + 0.6 and any(c[0] - 0.6 <= ex + k * PERIOD <= c[2] + 0.6 for k in (-1, 0, 1))
        if holds:
            dx = min(abs(x + w / 2.0 - ex + k * PERIOD) for k in (-1, 0, 1))
            dy = y + h / 2.0 - ey
            fits.append((round(w * h, 1), round((dx * dx + dy * dy) ** 0.5, 1), fid))
    if not fits and or_none:
        return None
    fid = min(fits)[2] if fits else 'world-antarctica'
    return dict(frames[fid], id=fid)


def frame_of(boxes, frames):
    """(the frame, the box) for the boxes of the drawn hexagons: point 4 of the rule."""
    ways = layouts(boxes)
    if not ways:
        return frame_for(None, frames), None
    frame = frame_for(ways[0], frames, or_none=True)
    if frame:
        return frame, ways[0]
    # no frame holds the narrowest way: only a frame at least as wide can hold a wider one
    wide = {fid: f for fid, f in frames.items() if f['box'][2] >= ways[0][2] - ways[0][0] - 0.6}
    for ext in ways[1:]:
        frame = frame_for(ext, wide, or_none=True) if ext[2] - ext[0] < PERIOD - 1e-6 else None
        if frame:
            return frame, ext
    ext = (-PERIOD / 2, ways[0][1], PERIOD / 2, ways[0][3])
    return frame_for(ext, frames), ext


# ---------------------------------------------------------------- a bird

def plan(squares, land):
    """What a bird's map of sightings draws, or why it has none.

    squares: [(lat_cell, lon_cell, records, years)], each square once.
    Gives {'map': True, 'width', 'frame', 'drawn': {hexagon: [records, years, squares]}, 'left_out': {...},
           'beyond': {...}, 'records', 'records_left_out', 'records_beyond', 'box'}
    or    {'map': False, 'why': 'no lines' | 'nothing drawn' | 'beyond the map' | 'few hexagons' | 'few records',
           ...the same counts}.
    'drawn' holds the hexagons that stand in the picture and no other; 'left_out' the ones point 2 leaves out;
    'beyond' the ones that pass point 2 and lie wholly north of the edge where the frames of the world end."""
    squares = list(squares)
    if not squares:
        return {'map': False, 'why': 'no lines', 'drawn': {}, 'left_out': {}, 'beyond': {}, 'records': 0,
                'records_left_out': 0, 'records_beyond': 0}
    out = None
    for width in LADDER:
        grid = Grid(width, land.period)
        found = hexagons(squares, grid, land.projection)
        drawn, left_out = drawn_of(found, grid)
        out = {'width': width, 'drawn': drawn, 'left_out': left_out,
               'records': sum(v[0] for v in drawn.values()), 'records_left_out': sum(v[0] for v in left_out.values())}
        if not drawn:
            return dict(out, map=False, why='nothing drawn', beyond={}, records_beyond=0)
        # A hexagon wholly north of the edge where the frames of the world end is in no map, and not in the box.
        # (Wholly: it reaches less than a unit, a tenth of a degree, south of the edge. A frame may be 0.6 units
        # short of the box it holds, so every hexagon that is kept is one its frame shows; the line after the
        # frame is chosen is there for a frame that should not hold its box as it must.)
        edge = land.frames['world-antarctica']['box'][1] + NORTH_SLACK
        beyond = {h: v for h, v in drawn.items() if grid.box(h)[3] <= edge}
        drawn = {h: v for h, v in drawn.items() if h not in beyond}
        frame, box = frame_of([grid.box(h) for h in drawn], land.frames)
        beyond.update({h: v for h, v in drawn.items() if not shown(grid.box(h), frame['box'])})
        drawn = {h: v for h, v in drawn.items() if h not in beyond}
        out.update(frame=frame, box=box, drawn=drawn, beyond=beyond, records=sum(v[0] for v in drawn.values()),
                   records_beyond=sum(v[0] for v in beyond.values()))
        if not drawn:
            return dict(out, map=False, why='beyond the map')
        if width >= size_for(frame, land.projection):
            break
    if len(out['drawn']) < MIN_HEXAGONS:
        return dict(out, map=False, why='few hexagons')
    if out['records'] < MIN_RECORDS:
        return dict(out, map=False, why='few records')
    return dict(out, map=True)


def far_groups(squares, land, built):
    """What the small far groups of a bird's plan decide. None when the plan has none.

    The groups of drawn hexagons are taken from the one with the most records, until the groups that are left
    hold together less than SMALL_SHARE of the drawn records: those are the small far groups. Gives
    {'hexagons', 'records': of the small far groups, 'plan': the plan the bird gets without their squares,
     'decides': whether that plan has another frame, another width or another outcome than the built one}."""
    if not built.get('drawn') or 'width' not in built:
        return None
    grid = Grid(built['width'], land.period)
    drawn, total, held, small = built['drawn'], float(built['records']), 0, set()
    for group in groups(drawn, grid):
        if held and total - held < SMALL_SHARE * total:
            small |= group
        else:
            held += sum(drawn[h][0] for h in group)
    if not small:
        return None
    table = _TABLES.setdefault((grid.width, grid.period), {})
    rest = [sq for sq in squares if table.get((sq[0], sq[1])) not in small]
    other = plan(rest, land)
    same = (other['map'] == built['map'] and other.get('width') == built.get('width')
            and other.get('frame', {}).get('id') == built.get('frame', {}).get('id'))
    return {'hexagons': len(small), 'records': sum(drawn[h][0] for h in small), 'plan': other, 'decides': not same}


WHY = {
    'no lines': 'the file has no line for it',
    'nothing drawn': 'no square has records from %d different years' % MIN_YEARS,
    'beyond the map': 'every hexagon that would be drawn lies north of %d° N, where no map reaches' % NORTH,
    'few hexagons': 'fewer than %d hexagons are drawn' % MIN_HEXAGONS,
    'few records': 'the drawn hexagons hold fewer than %d records' % MIN_RECORDS,
}
