#!/usr/bin/env python3
"""map_seams.py: measures, on pictures taken in a headless browser, that a map draws no line between two
areas and leaves no seam between two areas filled alike.

    python3 -I map_seams.py <port> [<folder for the report>]     the whole measure; writes SEAMS.json and SEAMS.txt

What is measured. A map is rendered by map_rule.render and photographed at one, two and three device pixels
per CSS pixel. From base.svg the tool knows every edge of every path (an edge is two neighbouring points of
a ring). Of the paths that a picture fills in one colour, an edge is an INNER EDGE when the filled paths lie
on both sides of it, and a FILL END when they lie on one side only. Every pixel through which an inner edge
runs must have exactly the fill's colour. A pixel nearer to a fill end than the fill's stroke reaches, and a
pixel and a half more, is not counted: there the colour ends.

Two measures:
  the land   nothing is filled; the paths are all countries, the colour is the land's. An inner edge is a
             border between two countries. A line drawn there is a pixel of another colour.
  a fill     a set of paths is filled as one kind. An inner edge is where two of them meet.

And a look at the land away from the edges, when it is filled path by path. Every pixel that lies two pixels
or more inside the land (in the picture of the bare land) and has not the fill's colour is one of two things:
  inside     its middle lies in a filled path, and it is not painted: wrong;
  no area    its middle lies in no filled path: land that none of the filled areas holds. That is a strip
             where two paths do not share their edge point for point (map_fit.py takes those away), or land of
             a country that is in none of its states (an island that Natural Earth's file of states has not;
             build-numbers.json lists each). It is counted and named, and is no fault of the drawing.

The row of pixels at the very bottom of a map is not tried: the map's height is not a whole number of device
pixels, and the browser ends the picture a part of a pixel early.

Standard library only; the browser is the one shoot_maps.mjs drives (no host can be reached).
"""
import collections
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import map_rule  # noqa: E402

SCALES = (1, 2, 3)
PALETTES = {
    # the colours of the sample pages
    'page': {'sea': '#f5f6f1', 'land': '#e4dfd2', 'line': '#c7c1b3', 'lives': '#1f6f69', 'breeds': '#c8642a',
             'winters': '#2f6fa3', 'all-year': '#5b7f2b'},
    # other colours, dark, so that a result does not hang on one set of colours
    'dark': {'sea': '#0b1d2a', 'land': '#3a4a3f', 'line': '#6b7f73', 'lives': '#e7b84b', 'breeds': '#d9534f',
             'winters': '#7fb6e6', 'all-year': '#9bd16b'},
}
COAST_ID = 'a-coast'
STEP = 0.5              # a point is tried every half device pixel along an edge
SIDE = 0.3              # how far beside an edge, in tenths of a unit, a point is tried for "which paths lie there"


def rgb(colour):
    return tuple(int(colour[i:i + 2], 16) for i in (1, 3, 5))


# ---------------------------------------------------------------- the paths of the base

def rings_of(d):
    out = []
    for sub in re.findall(r'M[^M]+', d):
        nums = [int(n) for n in re.findall(r'-?\d+', sub)]
        x, y = nums[0], nums[1]
        ring = [(x, y)]
        for i in range(2, len(nums), 2):
            x, y = x + nums[i], y + nums[i + 1]
            ring.append((x, y))
        out.append(ring)
    return out


_base = {}


def base():
    """{'group': {path id: group}, 'rings': {path id: rings}} of the base in use (points in tenths of a unit)."""
    d = map_rule.map_dir()
    if _base.get('dir') != d:
        with open(os.path.join(d, 'base.svg'), encoding='utf-8') as f:
            text = f.read()
        group, rings = {}, {}
        for m in re.finditer(r'<g class="([a-z]+)"[^>]*>\n(.*?)\n</g>', text, re.S):
            for i, dd in re.findall(r'<path id="([^"]+)" d="([^"]+)"/>', m.group(2)):
                group[i] = m.group(1)
                rings[i] = rings_of(dd)
        _base.clear()
        _base.update(dir=d, group=group, rings=rings)
    return _base


def countries():
    """The paths that are a country's land: the group `land`, and of the group `coast` all but the coast itself."""
    b = base()
    return sorted(i for i, g in b['group'].items() if g in ('land', 'coast') and i != COAST_ID)


class Index:
    """Which of a set of paths hold a point (as the browser fills: a ring counts by its direction)."""
    CELL = 200

    def __init__(self, ids):
        b = base()
        self.items = []
        self.grid = collections.defaultdict(list)
        for i in ids:
            for ring in b['rings'][i]:
                xs, ys = [p[0] for p in ring], [p[1] for p in ring]
                box = (min(xs), min(ys), max(xs), max(ys))
                k = len(self.items)
                self.items.append((box, i, ring))
                for gx in range(box[0] // self.CELL, box[2] // self.CELL + 1):
                    for gy in range(box[1] // self.CELL, box[3] // self.CELL + 1):
                        self.grid[(gx, gy)].append(k)

    @staticmethod
    def winding(pt, ring):
        x, y = pt
        w = 0
        n = len(ring)
        x1, y1 = ring[-1]
        for i in range(n):
            x2, y2 = ring[i]
            if y1 <= y:
                if y2 > y and (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) > 0:
                    w += 1
            elif y2 <= y and (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) < 0:
                w -= 1
            x1, y1 = x2, y2
        return w

    def holders(self, pt):
        w = collections.Counter()
        for k in self.grid.get((int(pt[0] // self.CELL), int(pt[1] // self.CELL)), ()):
            box, i, ring = self.items[k]
            if box[0] <= pt[0] <= box[2] and box[1] <= pt[1] <= box[3]:
                w[i] += self.winding(pt, ring)
        return sorted(i for i, n in w.items() if n)


def edges(ids):
    """(inner, ends) of the paths `ids` taken as filled in one colour: lists of ((x1, y1), (x2, y2), paths).
    An inner edge has the filled paths on both sides; a fill end on one side (or, a spike, on none)."""
    b = base()
    index = Index(ids)
    seen = {}
    for i in ids:
        for ring in b['rings'][i]:
            n = len(ring)
            for k in range(n):
                p, q = ring[k], ring[(k + 1) % n]
                if p != q:
                    seen.setdefault((p, q) if p < q else (q, p), set()).add(i)
    inner, ends = [], []
    for (p, q), who in sorted(seen.items()):
        mx, my = (p[0] + q[0]) / 2.0, (p[1] + q[1]) / 2.0
        dx, dy = q[0] - p[0], q[1] - p[1]
        length = math.hypot(dx, dy)
        nx, ny = -dy / length * SIDE, dx / length * SIDE
        left, right = index.holders((mx + nx, my + ny)), index.holders((mx - nx, my - ny))
        if left and right:
            inner.append((p, q, sorted(set(left) | set(right))))
        else:
            ends.append((p, q, sorted(who)))
    return inner, ends


# ---------------------------------------------------------------- the pages and their pictures

PAGE = '''<!doctype html><html lang="en"><meta charset="utf-8"><title>%(name)s</title>
<style>html,body{margin:0;background:%(sea)s}.w{width:%(width)dpx}
.rangemap{--map-sea:%(sea)s;--map-land:%(land)s;--map-line:%(line)s;--map-lives:%(lives)s;--map-breeds:%(breeds)s;
--map-winters:%(winters)s;--map-allyear:%(all-year)s}</style>
<div class="w">%(svg)s</div></html>
'''


def write_page(folder, name, fills, width, palette, frame=None):
    """A page that holds one map and nothing else, the map at the top left corner, `width` CSS pixels wide.
    With `frame`, the map is shown in that frame of the list whatever is filled. Returns (file, frame)."""
    bird = {'bird': name, 'fills': fills}
    svg = map_rule.render(bird, 'm')
    # the rings round areas too small to see are marks drawn on purpose, in the colour of the fill; the
    # measure is of the paths, so the rings are left out of its pictures
    svg = re.sub(r'<g class="marks">.*?</g>\n?', '', svg, flags=re.S)
    picked = map_rule.pick_frame([f['area'] for f in fills]) if fills else dict(map_rule.frames()['world'], id='world')
    if frame:
        picked = dict(map_rule.frames()[frame], id=frame)
        x, y, w, h = picked['box']
        n = lambda v: ('%.1f' % v).rstrip('0').rstrip('.')
        svg = re.sub(r'viewBox="[^"]*"', 'viewBox="%s %s %s %s"' % (n(x), n(y), n(w), n(h)), svg, count=1)
        svg = re.sub(r'<use href="#m-b" x="-?\d+"/>\n', '', svg)
        again = ''.join('<use href="#m-b" x="%d"/>\n' % t for t, need in ((3600, x + w > 1800.05), (-3600, x < -1800.05)) if need)
        svg = svg.replace('<!--/base-->\n</g>\n', '<!--/base-->\n</g>\n' + again, 1)
    values = dict(PALETTES[palette], name=name, width=width, svg=svg)
    path = os.path.join(folder, name + '.html')
    with open(path, 'w', encoding='utf-8') as f:
        f.write(PAGE % values)
    return path, picked


def shoot(port, folder, pages, width, scale, height):
    """Photographs the pages; returns {page name: (width, height, bytes of the pixels)}."""
    shots = os.path.join(folder, 'shots')
    env = dict(os.environ, SHOT_SCALE=str(scale), SHOT_RAW='1', SHOT_WAIT='250')
    out = subprocess.run(['node', os.path.join(HERE, 'shoot_maps.mjs'), str(port), shots, '%dx%d' % (width, height)] + pages,
                         env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    if out.returncode != 0:
        raise RuntimeError('the browser did not take the pictures: ' + out.stderr[-400:])
    asked = [l for l in out.stdout.splitlines() if 'requests' in l and not l.rstrip().endswith('requests 0')]
    if asked:
        raise RuntimeError('a page asked a host: %r' % asked)
    res = {}
    for p in pages:
        name = os.path.basename(p)[:-5]
        raw = os.path.join(shots, '%s-%d%s.rgba' % (name, width, '' if scale == 1 else '@%dx' % scale))
        with open(raw, 'rb') as f:
            data = f.read()
        w, h = struct.unpack('<II', data[:8])
        res[name] = (w, h, data[8:])
        os.remove(raw)
    return res


# ---------------------------------------------------------------- the measure along the edges

def _turns(box):
    x, w = box[0], box[2]
    return [k for k in (-1, 0, 1) if not (k * 3600.0 + 1800.0 + 60.0 < x or k * 3600.0 - 1800.0 - 60.0 > x + w)]


class Ends:
    """The places where a fill ends, in the pixels of a picture: is a point nearer to one than `reach` pixels?"""
    CELL = 16.0

    def __init__(self, picture, frame, width, scale, ends, reach):
        pw, ph = picture[0], picture[1]
        bx, by, bw, bh = frame['box']
        s = width * scale / bw
        self.reach = reach
        self.grid = collections.defaultdict(list)
        cell = self.CELL
        for p, q, _ in ends:
            for k in _turns(frame['box']):
                a = ((p[0] / 10.0 + k * 3600.0 - bx) * s, (p[1] / 10.0 - by) * s)
                b = ((q[0] / 10.0 + k * 3600.0 - bx) * s, (q[1] / 10.0 - by) * s)
                if max(a[0], b[0]) < -reach or min(a[0], b[0]) > pw + reach or max(a[1], b[1]) < -reach or min(a[1], b[1]) > ph + reach:
                    continue
                for gx in range(int((min(a[0], b[0]) - reach) // cell), int((max(a[0], b[0]) + reach) // cell) + 1):
                    for gy in range(int((min(a[1], b[1]) - reach) // cell), int((max(a[1], b[1]) + reach) // cell) + 1):
                        self.grid[(gx, gy)].append((a, b))

    def near(self, x, y):
        reach = self.reach
        for a, b in self.grid.get((int(x // self.CELL), int(y // self.CELL)), ()):
            dx, dy = b[0] - a[0], b[1] - a[1]
            d2 = dx * dx + dy * dy
            t = 0.0 if d2 == 0 else max(0.0, min(1.0, ((x - a[0]) * dx + (y - a[1]) * dy) / d2))
            if (x - a[0] - t * dx) ** 2 + (y - a[1] - t * dy) ** 2 < reach * reach:
                return True
        return False


class Scan:
    """Which stretches of a horizontal line lie in one of a set of paths (as the browser fills them)."""
    STRIP = 50

    def __init__(self, ids):
        b = base()
        self.strips = collections.defaultdict(list)
        for i in ids:
            for ring in b['rings'][i]:
                n = len(ring)
                for k in range(n):
                    p, q = ring[k], ring[(k + 1) % n]
                    if p[1] != q[1]:
                        for g in range(min(p[1], q[1]) // self.STRIP, max(p[1], q[1]) // self.STRIP + 1):
                            self.strips[g].append((i, p, q))

    def stretches(self, y):
        """[(x0, x1)] in tenths of a unit, sorted, for the line at height y (tenths of a unit)."""
        cuts = collections.defaultdict(list)
        for i, p, q in self.strips.get(int(y // self.STRIP), ()):
            if (p[1] <= y) != (q[1] <= y):
                cuts[i].append((p[0] + (y - p[1]) * (q[0] - p[0]) / float(q[1] - p[1]), 1 if q[1] > p[1] else -1))
        out = []
        for i, lst in cuts.items():
            lst.sort()
            w, start = 0, None
            for x, d in lst:
                if w == 0:
                    start = x
                w += d
                if w == 0:
                    out.append((start, x))
        out.sort()
        return out


def along(picture, frame, width, scale, inner, ends, want, reach):
    """Every pixel through which an inner edge runs, but those within `reach` device pixels of a fill end.
    Returns {'pixels': tried, 'not_counted': near a fill end, 'wrong': [(x, y, colour, paths)]}."""
    pw, ph, data = picture
    bx, by, bw, bh = frame['box']
    s = width * scale / bw
    ph = min(ph, int(math.floor(bh * s)) - 1)  # the map ends there; its last row is not whole, below it is the page
    turns = _turns(frame['box'])

    def px(p, k):
        return ((p[0] / 10.0 + k * 3600.0 - bx) * s, (p[1] / 10.0 - by) * s)

    near_an_end = Ends(picture, frame, width, scale, ends, reach).near

    tried, skipped, wrong, done = 0, 0, [], set()
    for p, q, who in inner:
        for k in turns:
            a, b = px(p, k), px(q, k)
            if max(a[0], b[0]) < 0 or min(a[0], b[0]) >= pw or max(a[1], b[1]) < 0 or min(a[1], b[1]) >= ph:
                continue
            n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / STEP))
            for j in range(n + 1):
                x, y = a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n
                ix, iy = int(math.floor(x)), int(math.floor(y))
                if not (0 <= ix < pw and 0 <= iy < ph) or (ix, iy) in done:
                    continue
                done.add((ix, iy))
                if near_an_end(ix + 0.5, iy + 0.5):
                    skipped += 1
                    continue
                tried += 1
                o = (iy * pw + ix) * 4
                c = (data[o], data[o + 1], data[o + 2])
                if c != want:
                    wrong.append((ix, iy, '#%02x%02x%02x' % c, who))
    return {'pixels': tried, 'not_counted': skipped, 'wrong': wrong}


# ---------------------------------------------------------------- the count inside the land

def _rows(picture, colour):
    """Per row of the picture, a whole number with one byte per pixel: 1 where the pixel has the colour."""
    pw, ph, data = picture
    tabs = [bytes(1 if v == c else 0 for v in range(256)) for c in colour]
    rows = []
    for y in range(ph):
        row = data[y * pw * 4:(y + 1) * pw * 4]
        m = int.from_bytes(row[0::4].translate(tabs[0]), 'big')
        m &= int.from_bytes(row[1::4].translate(tabs[1]), 'big')
        m &= int.from_bytes(row[2::4].translate(tabs[2]), 'big')
        rows.append(m)
    return rows


def deep_land(bare, land, deep):
    """Per row, the pixels that lie `deep` pixels or more inside the land of the bare picture (all pixels
    round them have the land's colour)."""
    pw, ph, data = bare
    is_land = _rows(bare, land)
    wide = []
    for m in is_land:                       # a pixel stays when its neighbours to the left and right are land
        e = m
        for k in range(1, deep + 1):
            e &= (m >> (8 * k)) & (m << (8 * k))
        wide.append(e)
    rows = [0] * ph
    for y in range(deep, ph - deep):
        e = wide[y]
        for k in range(1, deep + 1):
            e &= wide[y - k] & wide[y + k]
        rows[y] = e
    return rows


def inside(deep_rows, filled, want):
    """The pixels deep inside the land that do not have the colour `want` in the filled picture: [(x, y, colour)]."""
    pw, ph, data = filled
    is_fill = _rows(filled, want)
    out = []
    for y in range(ph):
        bad = deep_rows[y] & ~is_fill[y]
        if bad:
            raw = bad.to_bytes(pw + 1, 'big')[1:]
            for x in range(pw):
                if raw[x]:
                    o = (y * pw + x) * 4
                    out.append((x, y, '#%02x%02x%02x' % (data[o], data[o + 1], data[o + 2])))
    return out


# ---------------------------------------------------------------- what is filled, for each measure

def fills_of(area_ids, kind='lives'):
    return [{'area': i, 'kind': kind, 'words': i} for i in area_ids]


def country_ids():
    return sorted(i for i, a in map_rule.areas().items() if a['level'] == 'country')


def leaves_of(fills):
    return sorted(map_rule.paint_plan(fills))


def state_countries():
    """The countries that have paths of the upper layer (states, or parts drawn by their own shape)."""
    return sorted(set(map_rule._load()['leaf_country'].values()))


def by_states(which):
    """The area ids that fill the countries `which` path by path of the upper layer, and every other country whole."""
    over = map_rule._load()['leaf_country']
    a = map_rule.areas()
    ids = [i for i in country_ids() if i not in which]
    for leaf, c in sorted(over.items()):
        if c in which and leaf[2:] in a and a[leaf[2:]]['leaves'] == [leaf]:
            ids.append(leaf[2:])
    return ids


def in_box(ids, box, turns=(-1, 0, 1)):
    """Of the paths `ids`, those whose box meets the frame's box (the base repeats every 3600 units)."""
    b = base()
    x0, y0, x1, y1 = box[0] * 10.0, box[1] * 10.0, (box[0] + box[2]) * 10.0, (box[1] + box[3]) * 10.0
    out = []
    for i in ids:
        xs = [p[0] for r in b['rings'][i] for p in r]
        ys = [p[1] for r in b['rings'][i] for p in r]
        if max(ys) < y0 or min(ys) > y1:
            continue
        if any(max(xs) + t * 36000.0 >= x0 and min(xs) + t * 36000.0 <= x1 for t in turns):
            out.append(i)
    return out


COAST_LINE_PX = 0.7     # the width of the coast line, in CSS pixels


_edges_cache = {}
_deep_cache = {}


def held(pixels, picture, frame, width, scale, scan, ends):
    """Of the pixels [(x, y, colour)]: (those whose middle lies in one of the filled paths, the others).
    A pixel whose middle is nearer than a pixel to a place where the fill ends is in neither: there the
    browser and this tool may round the edge to different sides."""
    bx, by, bw, bh = frame['box']
    s = width * scale / bw
    near = Ends(picture, frame, width, scale, ends, 1.0).near
    turns = _turns(frame['box'])
    yes, no = [], []
    rows = collections.defaultdict(list)
    for x, y, colour in pixels:
        rows[y].append((x, colour))
    for y in sorted(rows):
        lines = scan.stretches(((y + 0.5) / s + by) * 10.0)
        for x, colour in rows[y]:
            ux = (x + 0.5) / s + bx
            inside_one = False
            for k in turns:
                v = (ux - k * 3600.0) * 10.0
                if any(a < v < b for a, b in lines):
                    inside_one = True
                    break
            if not inside_one:
                no.append((x, y, colour))
            elif not near(x + 0.5, y + 0.5):
                yes.append((x, y, colour))
    return yes, no


def reach_of(scale, bare):
    """How near to a fill end a pixel is not counted. A fill ends at its edge: a pixel and a half. The bare
    land ends at the coast, where the line reaches half its width into the land: that, and a pixel and a half."""
    return (COAST_LINE_PX / 2.0 * scale if bare else 0.0) + 1.5


def measure_set(port, folder, name, fills, frames_widths, palettes=('page', 'dark'), scales=SCALES, kind='lives', count_inside=False):
    """One set of pictures: the paths that `fills` fills (or, with no fills, the bare land), in each frame at
    each width, palette and scale. Returns a list of results, one per picture."""
    os.makedirs(folder, exist_ok=True)
    bare = not fills
    ids = countries() if bare else leaves_of(fills)
    results = []
    cache = _edges_cache
    for palette in palettes:
        want = rgb(PALETTES[palette]['land' if bare else kind])
        land = rgb(PALETTES[palette]['land'])
        for frame_id, width in frames_widths:
            page, frame = write_page(folder, '%s-%s-%s' % (name, frame_id, palette), fills, width, palette, frame_id)
            here = tuple(in_box(ids, frame['box']))
            if here not in cache:
                cache[here] = edges(here) + (Scan(here),)
            inner, ends, scan = cache[here]
            for scale in scales:
                high = int(math.ceil(width * frame['box'][3] / frame['box'][2])) + 2
                key = (map_rule.map_dir(), frame_id, width, palette, scale)
                bare_page = None
                if (count_inside and not bare) and key not in _deep_cache:
                    bare_page, _ = write_page(folder, '%s-%s-%s-bare' % (name, frame_id, palette), [], width, palette, frame_id)
                shots = shoot(port, folder, [page] + ([bare_page] if bare_page else []), width, scale, high)
                pic = shots[os.path.basename(page)[:-5]]
                if bare_page:
                    _deep_cache[key] = deep_land(shots[os.path.basename(bare_page)[:-5]], land, 2)
                    os.remove(bare_page)
                elif bare:
                    _deep_cache[key] = deep_land(pic, land, 2)
                r = along(pic, frame, width, scale, inner, ends, want, reach_of(scale, bare))
                res = {'set': name, 'frame': frame_id, 'width': width, 'palette': palette, 'scale': scale,
                       'inner_edges': len(inner), 'pixels': r['pixels'], 'not_counted': r['not_counted'],
                       'wrong': len(r['wrong']), 'first_wrong': r['wrong'][:5]}
                if count_inside and not bare:
                    yes, no = held(inside(_deep_cache[key], pic, want), pic, frame, width, scale, scan, ends)
                    res.update(inside_wrong=len(yes), first_inside_wrong=yes[:5], no_area=len(no), first_no_area=no[:5])
                results.append(res)
            os.remove(page)
    shutil.rmtree(os.path.join(folder, 'shots'), ignore_errors=True)
    return results


# ---------------------------------------------------------------- the sets of the whole measure

def world_and_continents():
    fr = map_rule.frames()
    cons = sorted(i for i, a in map_rule.areas().items() if a['level'] == 'continent' and i in fr)
    return [('world', 716), ('world', 390)] + [(c, 716) for c in cons]


def set_land(port, folder, **more):
    """The bare land: no line between two countries."""
    return measure_set(port, folder, 'land', [], world_and_continents(), **more)


def set_countries(port, folder, **more):
    """Every country filled for itself, all as one kind: no seam between two countries."""
    return measure_set(port, folder, 'countries', fills_of(country_ids()), world_and_continents(), count_inside=True, **more)


def set_states(port, folder, **more):
    """Every country that has states filled state by state, every other country whole, all as one kind: no
    seam between two states, nor between a state and the next country or the next country's state."""
    frames = [('world', 716)] + [(c, 716) for c in state_countries() if c in map_rule.frames()]
    return measure_set(port, folder, 'states', fills_of(by_states(set(state_countries()))), frames, count_inside=True, **more)


def set_one_by_states(port, folder, **more):
    """One country filled state by state and every other country whole, for each country that has states:
    no seam between a state and the next country where that country too has states."""
    out = []
    for c in state_countries():
        if c in map_rule.frames():
            out += measure_set(port, folder, 'states-of-' + c, fills_of(by_states({c})), [(c, 716)], count_inside=True, **more)
    return out


SETS = (('land', set_land), ('countries', set_countries), ('states', set_states), ('one-by-states', set_one_by_states))


def table(results):
    lines = ['%-18s %-22s %5s %-5s %5s %8s %8s %6s %7s %8s' % ('set', 'frame', 'width', 'col.', 'scale', 'pixels', 'skipped', 'wrong', 'inside', 'no area')]
    for r in results:
        lines.append('%-18s %-22s %5d %-5s %5d %8d %8d %6d %7s %8s' % (
            r['set'], r['frame'], r['width'], r['palette'], r['scale'], r['pixels'], r['not_counted'], r['wrong'],
            r.get('inside_wrong', '-'), r.get('no_area', '-')))
    return lines


def wrong_in(results):
    return sum(r['wrong'] + r.get('inside_wrong', 0) for r in results)


def write_report(out, results):
    """SEAMS.txt and SEAMS.json in the folder `out`; returns the head lines."""
    head = ['What map_seams.py measured, in pictures of the maps taken in a headless browser at one, two and three device pixels per',
            'CSS pixel. "pixels": the pixels through which an edge runs that two areas share (on the bare land: two countries; in a',
            'fill: two areas filled alike); "skipped": of those, the ones within reach of a place where the fill ends; "wrong": not',
            'exactly the colour they should have. "inside": pixels two or more pixels inside the land whose middle lies in a filled',
            'path and that are not painted. "no area": such pixels whose middle lies in no filled path (land that none of the filled',
            'areas holds: see build-numbers.json, "left_to_the_country").',
            '',
            'pictures: %d   pixels: %d   skipped: %d   counted: %d   wrong: %d   inside: %d   no area: %d' % (
                len(results), sum(r['pixels'] for r in results), sum(r['not_counted'] for r in results),
                sum(r['pixels'] - r['not_counted'] for r in results), sum(r['wrong'] for r in results),
                sum(r.get('inside_wrong', 0) for r in results), sum(r.get('no_area', 0) for r in results)), '']
    with open(os.path.join(out, 'SEAMS.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(head + table(results)) + '\n')
    with open(os.path.join(out, 'SEAMS.json'), 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=0)
        f.write('\n')
    return head


def main(argv):
    if not argv:
        sys.stderr.write(__doc__)
        return 2
    port = int(argv[0])
    out = argv[1] if len(argv) > 1 else map_rule.map_dir()
    folder = os.path.join(out, 'tmp-seams')
    results = []
    for name, fn in SETS:
        results += fn(port, folder)
    shutil.rmtree(folder, ignore_errors=True)
    print('\n'.join(write_report(out, results)))
    return 1 if wrong_in(results) else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
