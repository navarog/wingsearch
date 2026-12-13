#!/usr/bin/env python3
"""map_rule.py: from a bird's list of filled areas to its map.

    from map_rule import pick_frame, markers, render, resolved, per_bird_bytes, SHARED_CSS

    python3 -I map_rule.py frame NZL NZ-CAN            the frame these areas get
    python3 -I map_rule.py render <bird.json> [uid]    the inline svg, on standard output
    python3 -I map_rule.py bytes <bird.json>           what the bird adds to the shared base

The rule, whole: a map takes the frame of the fixed list (frames.json) that was cut for exactly the union of
the extents of the filled areas (areas.json), if the list has one; else the smallest frame that holds that
union and whose own extent holds the middle of it; of frames of one size the one whose middle is nearest
the middle of the union; then the lesser id.
Nothing else enters: not how many areas are filled, not their kind, not their order, not the bird. So two
birds with the same extent get the same frame.

A bird's file:  {"bird": "...", "fills": [{"area": "NZL", "kind": "lives|breeds|winters|all-year",
                 "words": "the source's own words", "fact": "<id>"}], "not_drawn": [{"words": "...", "why": "..."}]}

A file may also name lands where a source says the bird is missing ("not_here": [{"area": "NZL", "words": "...",
"fact": "<id>"}]), and a fill may say whose words it rests on ("source": "wikipedia"; none: a book). An area that
is "not here" is left as plain land whatever a coarser or an equal fill says of it: its paths take no kind's
colour. It does not enter the frame. A file without "not_here" is drawn exactly as before.

Standard library only. Reads base.svg, areas.json and frames.json from the folder named by BIRD_MAP_DIR, or
from ../map or ../../out/map beside this file.
"""
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PERIOD = 3600.0
KINDS = ('lives', 'breeds', 'winters', 'all-year')
KIND_VAR = {'lives': '--map-lives', 'breeds': '--map-breeds', 'winters': '--map-winters', 'all-year': '--map-allyear'}
KIND_WORD = {'lives': 'Lives', 'breeds': 'Breeds', 'winters': 'Winters', 'all-year': 'All year'}
MARK_PX = 6.0          # an area under this many pixels wide and high, on a map 358 px wide, gets a ring
MAP_PX = 358.0
RING_PX = 7.0          # the ring's radius on that map

# The style every map shares. The rules for the paths hang on the group around the base (class rm-b, id
# <uid>-b) and not on the svg: a frame that crosses the cut shows the base a second time through <use>, and
# a rule reaches that copy only if everything it names is inside the copied group. The page sets the colours:
# --map-sea, --map-land, --map-line, and one per kind: --map-lives, --map-breeds, --map-winters, --map-allyear.
#
# No line is drawn between two areas. The group `coast` is the land: one colour, and the coast its only
# line. A path of the groups `land` and `over` is not painted until a bird fills it, and then it is filled
# and nothing more: no rule gives it a stroke. It is filled without anti-aliasing (crispEdges): every pixel
# is given to the one path that holds its middle, so two paths that share an edge leave no pixel between
# them and none that both paint. With anti-aliasing a pixel on the shared edge is painted twice in part,
# and the browser's rounding then leaves it a step off the fill's colour (see RULE.md). The price: where a
# fill ends, its edge is a staircase of one device pixel. The land itself and its coast stay anti-aliased.
SHARED_CSS = (
    '.rangemap{display:block;width:100%;height:auto;background:var(--map-sea,#f5f6f1)}'
    '.rm-b .coast path{fill:var(--map-land,#e4dfd2);stroke:var(--map-line,#c7c1b3);stroke-width:.7px;'
    'stroke-linejoin:round;vector-effect:non-scaling-stroke}'
    '.rm-b :is(.land,.over) path{fill:none;shape-rendering:crispEdges}'
    '.rangemap .mk{fill:none;stroke-width:2px;vector-effect:non-scaling-stroke}'
    '.rangemap .mk.lives{stroke:var(--map-lives)}.rangemap .mk.breeds{stroke:var(--map-breeds)}'
    '.rangemap .mk.winters{stroke:var(--map-winters)}.rangemap .mk.all-year{stroke:var(--map-allyear)}'
)

_cache = {}


def map_dir():
    for d in (os.environ.get('BIRD_MAP_DIR'), os.path.join(HERE, '..', 'map'), os.path.join(HERE, '..', '..', 'out', 'map'),
              os.path.join(HERE, '..', '..', 'map')):
        if d and os.path.exists(os.path.join(d, 'areas.json')):
            return os.path.normpath(d)
    raise SystemExit('map_rule: areas.json not found; run map_build.py or set BIRD_MAP_DIR')


def _load():
    d = map_dir()
    if _cache.get('dir') != d:
        with open(os.path.join(d, 'areas.json'), encoding='utf-8') as f:
            meta = json.load(f)
        with open(os.path.join(d, 'frames.json'), encoding='utf-8') as f:
            fr = json.load(f)
        with open(os.path.join(d, 'base.svg'), encoding='utf-8') as f:
            svg = f.read()
        a, b = svg.index('<!--base-->'), svg.index('<!--/base-->') + len('<!--/base-->')
        _cache.clear()
        _cache.update(dir=d, meta=meta, areas=meta['areas'], levels=meta['levels'], leaf_country=meta['leaf_country'],
                      frames=fr['frames'], base=svg[a:b])
    return _cache


def areas():
    return _load()['areas']


def frames():
    return _load()['frames']


def base_block():
    """The shared part, byte for byte the same in every map: from <!--base--> to <!--/base-->."""
    return _load()['base']


# ---------------------------------------------------------------- boxes on the periodic axis

def _norm(x):
    return (x + PERIOD / 2) % PERIOD - PERIOD / 2


def union(boxes):
    """The smallest box that holds them all; of the ways to lay them out on the periodic axis, the narrowest."""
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


def extent(area_ids):
    """The union of the extents of the areas. Unknown ids are an error: a phrase that maps to no area is
    listed in the bird's file under not_drawn, never guessed."""
    a = areas()
    for i in area_ids:
        if i not in a:
            raise KeyError('no such area: %r' % (i,))
    return union([a[i]['extent'] for i in area_ids])


def _holds(box, ext, tol=0.6):
    x, y, w, h = box
    if ext[1] < y - tol or ext[3] > y + h + tol:
        return False
    for k in (-1, 0, 1):
        if x - tol <= ext[0] + k * PERIOD and ext[2] + k * PERIOD <= x + w + tol:
            return True
    return False


def pick_frame(area_ids):
    """The frame of the fixed list for the union of the extents of the filled areas:
    0. where all that is filled lies in one small part of a country that stands apart from it alone in the sea (a
       group of islands): the frame cut for that part with its country;
    1. the frame that was cut for exactly that extent, if the list has one (an area filled alone gets the
       frame made for it);
    2. else the smallest frame that holds the extent and whose own extent (what it was cut for) holds the
       middle of it: a frame must be about the place, not merely wide enough;
    3. of frames of one size, the one whose middle is nearest the middle of the extent;
    4. then the lesser id.
    An extent that goes all the way round takes the smallest of the frames that go all the way round and
    hold it from north to south, so that Antarctica is in the picture when it is filled."""
    fr = frames()
    ext = extent(list(area_ids))
    if ext is None:
        return dict(fr['world'], id='world')
    # 0. everything that is filled lies in one small part of a country that stands apart from it, a group of islands
    #    (the Chatham Islands, the Galapagos): the frame cut for that part together with its country, so that a reader
    #    can place the islands. Such a frame is given to no other list.
    a = areas()
    for fid in sorted(fr):
        part = fr[fid].get('for_a_part_alone')
        if part and all(a[part]['extent'][k] - 0.6 <= ext[k] for k in (0, 1)) and all(ext[k] <= a[part]['extent'][k] + 0.6 for k in (2, 3)):
            return dict(fr[fid], id=fid)
    fr = {fid: f for fid, f in fr.items() if not f.get('for_a_part_alone')}
    exact = sorted((isinstance(f['of'], list), fid) for fid, f in fr.items()
                   if f.get('cut_for') and all(abs(a - b) <= 0.06 for a, b in zip(f['cut_for'], ext)))
    if exact:                                     # of several cut for this very extent: an area's before two neighbours', then the lesser id
        return dict(fr[exact[0][1]], id=exact[0][1])
    round_the_world = ext[2] - ext[0] >= PERIOD - 1e-6
    ex, ey = (ext[0] + ext[2]) / 2.0, (ext[1] + ext[3]) / 2.0
    fits = []
    for fid, f in fr.items():
        x, y, w, h = f['box']
        if round_the_world:
            holds = w >= PERIOD - 1e-6 and y - 0.6 <= ext[1] and ext[3] <= y + h + 0.6
        else:
            holds = _holds(f['box'], ext)
        if holds and f.get('cut_for') and not round_the_world:
            # the frame must be about the place: the middle of the extent lies in what the frame was cut for,
            # not in the margin that was added to give the frame its shape
            c = f['cut_for']
            holds = c[1] - 0.6 <= ey <= c[3] + 0.6 and any(c[0] - 0.6 <= ex + k * PERIOD <= c[2] + 0.6 for k in (-1, 0, 1))
        if holds:
            dx = min(abs(x + w / 2.0 - ex + k * PERIOD) for k in (-1, 0, 1))
            dy = y + h / 2.0 - ey
            fits.append((round(w * h, 1), round((dx * dx + dy * dy) ** 0.5, 1), fid))
    fid = min(fits)[2] if fits else 'world-antarctica'
    return dict(fr[fid], id=fid)


def _deg(v, pos, neg, turn=False):
    if turn:
        v = (v + 180.0) % 360.0 - 180.0
    v = int(round(v))
    return '%d° %s' % (abs(v), pos if v > 0 else neg) if v else '0°'


def frame_edges(frame):
    """The edges of a frame in whole degrees: "164° E to 179° W, 34° S to 47° S"."""
    ll = frame['lonlat']
    ns = '%s to %s' % (_deg(ll['north'], 'N', 'S'), _deg(ll['south'], 'N', 'S'))
    if frame['box'][2] >= PERIOD - 1e-6:
        return 'all the way round, ' + ns
    return '%s to %s, %s' % (_deg(ll['west'], 'E', 'W', True), _deg(ll['east'], 'E', 'W', True), ns)


# ---------------------------------------------------------------- which path gets which kind

def paint_plan(fills):
    """leaf id -> (kind, level, own). A finer area keeps its kind inside a coarser one whatever the order; of
    two fills of the same level the later one wins. `own` says the path was filled for itself (a state that
    the source names), not as one of many paths of a larger area."""
    c = _load()
    a, level_of, leaf_country = c['areas'], c['levels'], c['leaf_country']
    plan = {}
    for f in fills:
        area = a[f['area']]
        lv = level_of[area['level']]
        own = len(area['leaves']) == 1
        for leaf in area['leaves']:
            country = leaf_country.get(leaf)
            if country:                                   # a path of the upper layer
                under = plan.get('a-' + country)
                if under and under[1] > lv:               # its country was filled by a finer fill: leave it
                    continue
            old = plan.get(leaf)
            if old is None or old[1] <= lv:
                plan[leaf] = (f['kind'], lv, own)
            if not country and leaf.startswith('a-') and leaf[2:] in a:
                for o in a[leaf[2:]].get('overlays', []):  # a country filled: what a coarser fill put on top of it goes
                    if o in plan and plan[o][1] < lv:
                        del plan[o]
    return plan


def markers(area_ids, frame):
    """Filled areas too small to see in the frame: [{'area', 'name', 'cx', 'cy', 'r'}]. An area whose largest
    polygon is under 6 px wide and high on a map 358 px wide gets a ring round the middle of its extent. A
    filled sub-region is looked at country by country; a filled continent, a group of states or the whole
    world gets no rings."""
    a = areas()
    scale = MAP_PX / frame['box'][2]
    out, seen = [], set()
    for i in area_ids:
        area = a[i]
        units = [i]
        if area['level'] == 'subregion':
            units = area.get('members', [i])
        elif area['level'] in ('continent', 'un-region', 'world', 'region'):
            units = []
        for u in units:
            e, big = a[u]['extent'], a[u].get('biggest')
            if u in seen or not e or not big:
                continue
            seen.add(u)
            if big[0] * scale < MARK_PX and big[1] * scale < MARK_PX:
                cx = (e[0] + e[2]) / 2
                for k in (0, 1, -1):                       # the turn of the axis on which the frame shows it
                    if frame['box'][0] <= cx + k * PERIOD <= frame['box'][0] + frame['box'][2]:
                        cx += k * PERIOD
                        break
                out.append({'area': u, 'of': i, 'name': a[u]['name'], 'cx': round(cx, 1),
                            'cy': round((e[1] + e[3]) / 2, 1), 'r': round(RING_PX / scale, 1)})
    return out


def _check(bird_map):
    a = areas()
    for f in bird_map.get('fills', []):
        if f.get('kind') not in KINDS:
            raise ValueError('kind must be one of %s: %r' % (', '.join(KINDS), f.get('kind')))
        if f.get('area') not in a:
            raise KeyError('no such area: %r' % (f.get('area'),))
    for n in bird_map.get('not_here', []):
        if n.get('area') not in a:
            raise KeyError('no such area: %r' % (n.get('area'),))


def not_here_paths(bird_map):
    """The paths of the lands a source says the bird is missing from: the leaves of each such area, and what the upper
    layer draws on top of it."""
    a = areas()
    gone = set()
    for n in bird_map.get('not_here', []):
        gone |= set(a[n['area']]['leaves']) | set(a[n['area']].get('overlays') or [])
    return gone


def painted(bird_map):
    """leaf id -> kind, for every path that takes a kind's colour: the paint plan of the fills, without the paths of
    the lands that are "not here". With such a land in the file a fill of the whole world is painted path by path
    (the land itself keeps its own colour), so that the missing land is plain land and not the world's colour."""
    plan = paint_plan(bird_map['fills'])
    gone = not_here_paths(bird_map)
    return {leaf: kind for leaf, (kind, lv, own) in plan.items() if leaf not in gone}, gone


def _bird_css(bird_map, uid, frame):
    """The bird's own rules: every filled path takes the colour of its kind. No rule gives a path a stroke:
    no line is drawn round an area or between two."""
    plan = paint_plan(bird_map['fills'])
    rules = []
    kinds_of_world = [f['kind'] for f in bird_map['fills'] if f['area'] == 'world']
    skip = set()
    if bird_map.get('not_here'):
        # A land where the bird is missing: its paths take no kind's colour. Where something painted lies under such
        # a path (the whole land, or the country under a state), the path is painted as plain land, so that the
        # colour under it does not show there.
        kinds, gone = painted(bird_map)
        for kind in KINDS:
            ids = sorted(l for l, k in kinds.items() if k == kind)
            if ids:
                rules.append('#%s-b :is(%s){fill:var(%s)}' % (uid, ','.join('#' + l for l in ids), KIND_VAR[kind]))
        leaf_country = _load()['leaf_country']
        # what lies under a missing land's path and is painted: the land itself (a fill of the whole world paints the
        # path of the coast), or the country under a path of the upper layer
        over = sorted(l for l in gone if 'a-coast' in kinds or (leaf_country.get(l) and ('a-' + leaf_country[l]) in kinds))
        if over:
            rules.append('#%s-b :is(%s){fill:var(--map-land,#e4dfd2)}' % (uid, ','.join('#' + l for l in over)))
        return ''.join(rules)
    if kinds_of_world:      # the whole world: the land itself takes the colour
        k = kinds_of_world[-1]
        rules.append('#%s-b .coast path{fill:var(%s)}' % (uid, KIND_VAR[k]))
        skip = {leaf for leaf, (kind, lv, own) in plan.items() if lv == 0}
    for kind in KINDS:
        ids = sorted(l for l, (k, lv, own) in plan.items() if k == kind and l not in skip)
        if ids:
            rules.append('#%s-b :is(%s){fill:var(%s)}' % (uid, ','.join('#' + l for l in ids), KIND_VAR[kind]))
    return ''.join(rules)


def resolved(bird_map):
    """What the legend and the text beside the map need: the frame, and per fill the area's name, level and
    paths, and whether it is shown by a ring."""
    _check(bird_map)
    a = areas()
    ids = [f['area'] for f in bird_map['fills']]
    frame = pick_frame(ids)
    marks = markers(ids, frame)
    ringed = {}
    for m in marks:
        ringed.setdefault(m['of'], []).append(m['name'])
    fills = []
    for f in bird_map['fills']:
        area = a[f['area']]
        fills.append({'area': f['area'], 'name': area['name'], 'level': area['level'], 'kind': f['kind'],
                      'kind_word': KIND_WORD[f['kind']], 'words': f.get('words'), 'fact': f.get('fact'),
                      'leaves': area['leaves'], 'ring': ringed.get(f['area'], [])})
    out = {'frame': frame, 'fills': fills, 'markers': marks, 'not_drawn': bird_map.get('not_drawn', [])}
    if bird_map.get('not_here'):
        out['not_here'] = [dict(n, name=a[n['area']]['name']) for n in bird_map['not_here']]
    return out


def frame_is_true_to_its_name(area_ids, frame):
    """The frame is picked from the extent alone, so that two ranges of one extent get one picture. Its name
    is another matter: it is the name of what the frame was cut for. The name is true of a range only when
    the areas the frame was cut for hold every filled area (by the paths of the base they fill), or when it
    is one of the frames of the world. Only then may a page print it."""
    if frame['id'].startswith('world'):
        return True
    a = areas()
    if all(a[i]['name'] == frame['name'] for i in area_ids):      # an area's twin of the same name (South America, continent and sub-region)
        return True
    made_for = set()
    for i in (frame['of'] if isinstance(frame['of'], list) else [frame['of']]):
        made_for |= set(a[i]['leaves']) | set(a[i].get('overlays') or [])
    return all(set(a[i]['leaves']) <= made_for for i in area_ids)


def frame_words(area_ids, frame=None):
    """What a page says of the frame: its edges, always; before them its name, when the name is true of the range."""
    frame = frame or pick_frame(area_ids)
    if frame_is_true_to_its_name(area_ids, frame):
        return '%s (%s)' % (frame['name'], frame_edges(frame))
    return frame_edges(frame)


def text_alternative(bird_map):
    """The same content as words, for a screen reader: one sentence per kind, then what is not drawn."""
    r = resolved(bird_map)
    parts = ['Map.']
    for kind in KINDS:
        names = [f['name'] for f in r['fills'] if f['kind'] == kind]
        if names:
            parts.append('%s: %s.' % (KIND_WORD[kind], ', '.join(names)))
    if r.get('not_here'):
        parts.append('Not here: %s.' % ', '.join(n['name'] for n in r['not_here']))
    if r['not_drawn']:
        parts.append('Named in the book, not drawn: %s.' % '; '.join(n['words'].rstrip('.') for n in r['not_drawn']))
    # the frame comes last and as what it is, the cut of the picture: its name is not the bird's range
    parts.append('The picture shows: %s.' % frame_words([f['area'] for f in bird_map['fills']], r['frame']))
    return ' '.join(parts)


def render(bird_map, uid, labelledby=None, shared_css=True):
    """The inline svg of a bird's map. `uid` is the svg's id and scopes the bird's rules. The shared base
    stands between <!--base--> and <!--/base-->, byte for byte the same for every bird. With
    shared_css=False the page's own style sheet must hold SHARED_CSS."""
    _check(bird_map)
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_-]*', uid):
        raise ValueError('uid must be a plain id')
    ids = [f['area'] for f in bird_map['fills']]
    frame = pick_frame(ids)
    x, y, w, h = frame['box']
    kind_of = {}
    for f in bird_map['fills']:
        kind_of[f['area']] = f['kind']
    marks = markers(ids, frame)
    out = ['<svg id="%s" class="rangemap" xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s" role="img" data-frame="%s" %s>'
           % (uid, _n(x), _n(y), _n(w), _n(h), frame['id'],
              'aria-labelledby="%s"' % labelledby if labelledby else 'aria-labelledby="%s-t"' % uid)]
    if not labelledby:
        out.append('<title id="%s-t">%s</title>' % (uid, html.escape(text_alternative(bird_map))))
    out.append('<style>%s%s</style>' % (SHARED_CSS if shared_css else '', _bird_css(bird_map, uid, frame)))
    out.append('<g id="%s-b" class="rm-b">' % uid)
    out.append(base_block())
    out.append('</g>')
    if x + w > PERIOD / 2 + 0.05:
        out.append('<use href="#%s-b" x="%d"/>' % (uid, PERIOD))
    if x < -PERIOD / 2 - 0.05:
        out.append('<use href="#%s-b" x="%d"/>' % (uid, -PERIOD))
    if marks:
        out.append('<g class="marks">%s</g>' % ''.join(
            '<circle class="mk %s" cx="%s" cy="%s" r="%s"><title>%s</title></circle>'
            % (kind_of[m['of']], _n(m['cx']), _n(m['cy']), _n(m['r']), html.escape(m['name'])) for m in marks))
    out.append('</svg>')
    return '\n'.join(out)


def _n(v):
    return ('%.1f' % v).rstrip('0').rstrip('.')


def per_bird_bytes(bird_map):
    """What one bird adds to the shared base: its file, and the markup made from it."""
    svg = render(bird_map, 'm', shared_css=False)
    own = svg.replace(base_block(), '')
    return {'bird_file': len(json.dumps(bird_map, ensure_ascii=False, separators=(',', ':')).encode('utf-8')),
            'markup_without_base': len(own.encode('utf-8')),
            'base_block': len(base_block().encode('utf-8'))}


def main(argv):
    if len(argv) >= 2 and argv[0] == 'frame':
        f = pick_frame(argv[1:])
        print(json.dumps({k: f[k] for k in ('id', 'name', 'box', 'lonlat', 'width_to_height') if k in f}, ensure_ascii=False))
    elif len(argv) >= 2 and argv[0] == 'render':
        sys.stdout.write(render(json.load(open(argv[1], encoding='utf-8')), argv[2] if len(argv) > 2 else 'map1') + '\n')
    elif len(argv) == 2 and argv[0] == 'bytes':
        print(json.dumps(per_bird_bytes(json.load(open(argv[1], encoding='utf-8')))))
    elif len(argv) == 2 and argv[0] == 'text':
        print(text_alternative(json.load(open(argv[1], encoding='utf-8'))))
    else:
        sys.stderr.write(__doc__)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
