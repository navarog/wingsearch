#!/usr/bin/env python3
"""page_maps.py: the map inside a page draws no line between two areas. Read from the page, and measured on
pictures of the page's own map.

    python3 -I page_maps.py lines [<page.html> ...]        what the markup says; exit 1 when a path that is not
                                                           the coast can get a stroke
    python3 -I page_maps.py measure <port> [<folder>]      the pictures; writes PAGE-SEAMS.txt and PAGE-SEAMS.json
                                                           into the folder (the map folder when none is named)
    python3 -I page_maps.py inpage <port> [<folder>]       the same counts on the map where it stands inside the
                                                           whole page, photographed at 1280x800 (one device pixel) and
                                                           390x844 (two); writes PAGE-SEAMS-IN-PAGE.txt and .json
    PAGE_MAPS_PAGES=<folder>      the pages (the folder mock/ beside build/ when not set)
    PAGE_MAPS_ONLY=a,b            only these pages (file names without .html)
    PAGE_MAPS_SIZES=716x1,390x2   the pictures: width in CSS pixels x device pixels per CSS pixel

By the markup. The page is read as a tree of elements. Every rule of every style sheet in it that sets a
stroke other than `none` is matched against the tree; `stroke` is inherited, so a rule that reaches an
element reaches the paths inside it too. A path of the map that such a rule reaches, or that carries a
stroke or a style of its own as an attribute, is a stroked path. Only the paths of the group `coast` may be.

By pictures. The map is cut out of the page as it stands there (its own rules, the base inside it) and set
alone on a bare page with the colours the page's style sheet gives a map; the rings round small areas are
left out, they are marks drawn on purpose. The picture is taken in a headless browser. Four counts, each of
pixels that have not exactly the colour they must have:

  alike     along every edge that two areas filled alike share: the fill's colour (map_seams.along, the
            measure of the base);
  bare      along every edge between two countries on land that nothing fills: the land's colour (the same
            measure). On a map that fills the whole world the land has the fill's colour;
  meet      along every edge where two colours meet on land (two kinds, or a fill and the bare land): one of
            the two, and no third;
  within    away from where a colour ends: a pixel whose middle lies in a filled path has that fill's
            colour, a pixel of the land that no path fills has the land's. Not looked at: a pixel next to
            one through which the end of a fill runs, and a pixel nearer to the coast (any edge of a path
            of the group `coast`, also a strait too narrow for a pixel) than its line reaches and two
            pixels more. The edges that two areas filled alike share are looked at here a second time.

Inside the page the map has its rings, and its box does not begin on a whole pixel of the page: the browser
says where the box stands and paints the map from the nearest whole device pixel; the picture is cut from
there (page_maps.mjs), and a pixel next to a ring is skipped like one next to the coast. The page gives the
map's box a border and rounded corners, and the browser lays the border on whole CSS pixels: the outermost
CSS pixel of the map can lie under it, and in a corner the map is cut round. So a pixel next to a side of the
box, and a pixel in the square a rounded corner takes (the browser says how far the corners are rounded), is
skipped too.

A pixel near a place where the colour rightly changes is skipped, as the base's measure skips it, and the
record says how many were compared and how many skipped. The row of pixels at the very bottom of a map is
not tried (see map_seams.py).

Standard library only; the browser is the one shoot_maps.mjs drives (no host can be reached).
"""
import collections
import html.parser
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
import map_seams  # noqa: E402

SIZES = ((716, 1), (716, 2), (716, 3), (390, 1), (390, 2), (390, 3), (508, 1), (508, 2), (356, 1), (356, 2), (356, 3))
PLAIN = 'plain'         # the kind of a land where the bird is "not here": drawn as plain land, whatever lies under it
COLOUR_OF = {'--map-lives': 'lives', '--map-breeds': 'breeds', '--map-winters': 'winters', '--map-allyear': 'all-year'}
AT_ONCE = 5             # pages photographed by one start of the browser


def pages_dir():
    return os.environ.get('PAGE_MAPS_PAGES') or os.path.normpath(os.path.join(HERE, '..', '..', 'mock'))


def page_files(folder=None):
    folder = folder or pages_dir()
    only = [s for s in os.environ.get('PAGE_MAPS_ONLY', '').split(',') if s]
    names = sorted(n for n in os.listdir(folder) if n.endswith('.html'))
    return [os.path.join(folder, n) for n in names if not only or n[:-5] in only]


# ---------------------------------------------------------------- the page as a tree, and which rule reaches what

class El:
    __slots__ = ('tag', 'attrs', 'parent', 'kids', 'at')

    def __init__(self, tag, attrs, parent, at):
        self.tag, self.attrs, self.parent, self.kids, self.at = tag, attrs, parent, [], at
        if parent is not None:
            parent.kids.append(self)

    @property
    def id(self):
        return self.attrs.get('id')

    @property
    def classes(self):
        return (self.attrs.get('class') or '').split()

    def ancestors(self):
        e = self.parent
        while e is not None and e.tag != '#root':
            yield e
            e = e.parent

    def before(self):
        """The elements before this one under the same parent, nearest first."""
        sibs = self.parent.kids if self.parent is not None else []
        return list(reversed(sibs[:sibs.index(self)]))


VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}


class Tree(html.parser.HTMLParser):
    """The elements of a page, and the text of its style sheets."""

    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.root = El('#root', {}, None, 0)
        self.open = [self.root]
        self.all = []
        self.styles = []
        self._in_style = False
        self.feed(text)
        self.close()

    def handle_starttag(self, tag, attrs):
        e = El(tag, dict(attrs), self.open[-1], len(self.all))
        self.all.append(e)
        if tag not in VOID:
            self.open.append(e)
        if tag == 'style':
            self._in_style = True
            self.styles.append('')

    def handle_startendtag(self, tag, attrs):
        self.all.append(El(tag, dict(attrs), self.open[-1], len(self.all)))

    def handle_endtag(self, tag):
        if tag == 'style':
            self._in_style = False
        for k in range(len(self.open) - 1, 0, -1):
            if self.open[k].tag == tag:
                del self.open[k:]
                break

    def handle_data(self, data):
        if self._in_style:
            self.styles[-1] += data


def rules(css):
    """[(selector, declarations)] of a style sheet: the innermost blocks, so a rule inside @media is one too."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    return [(a.strip(), b.strip()) for a, b in re.findall(r'([^{};]+)\{([^{}]*)\}', css)]


def light_only(css):
    """A style sheet without what holds only in the dark colour scheme: every block of `@media (prefers-color-scheme: dark)`
    taken out, braces counted. The pictures of this tool are taken by a browser in the light scheme, so the colours a
    map is held to are the light ones; a page with a dark theme names its dark colours after the light ones in the
    sheet, and the last value found used to be taken (the dark one)."""
    out, at = [], 0
    for m in re.finditer(r'@media[^{]*\(\s*prefers-color-scheme\s*:\s*dark\s*\)[^{]*\{', css):
        if m.start() < at:
            continue
        depth, i = 1, m.end()
        while i < len(css) and depth:
            depth += {'{': 1, '}': -1}.get(css[i], 0)
            i += 1
        out.append(css[at:m.start()])
        at = i
    return ''.join(out) + css[at:]


def draws_a_stroke(declarations):
    """True when the declarations set `stroke` to something other than none (a width alone draws nothing)."""
    got = None
    for d in declarations.split(';'):
        name, _, value = d.partition(':')
        if name.strip().lower() == 'stroke':
            got = value.strip().lower().replace('!important', '').strip()
    return got is not None and got not in ('none', 'transparent')


def _split(text, sep):
    """Splits at `sep` where no bracket is open."""
    out, depth, cur = [], 0, ''
    for ch in text:
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        if ch == sep and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [o.strip() for o in out if o.strip()]


_SIMPLE = re.compile(r'''
      (?P<tag>^[a-zA-Z][\w-]*|^\*)
    | \#(?P<id>[\w-]+)
    | \.(?P<cls>[\w-]+)
    | \[(?P<attr>[^\]]+)\]
    | ::(?P<pe>[\w-]+)(?:\([^)]*\))?
    | :(?P<pc>[\w-]+)(?:\((?P<arg>(?:[^()]|\([^()]*\))*)\))?
''', re.X)


def _compounds(selector):
    """One complex selector as [(combinator before it, compound)], left to right."""
    parts, cur, depth, comb = [], '', 0, ' '
    s = re.sub(r'\s*([>+~])\s*', r'\1', selector.strip())
    for ch in s:
        if ch in '([':
            depth += 1
        elif ch in ')]':
            depth -= 1
        if depth == 0 and ch in ' >+~':
            if cur:
                parts.append((comb, cur))
                cur = ''
                comb = ch
            elif ch != ' ':
                comb = ch
        else:
            cur += ch
    if cur:
        parts.append((comb, cur))
    return parts


def _is(el, compound):
    """Does the element answer one compound selector? A state that markup cannot show (:hover, :focus, a
    position among siblings) is taken as given; a pseudo-element is no element."""
    at = 0
    while at < len(compound):
        m = _SIMPLE.match(compound[at:]) if at else (_SIMPLE.match(compound) or _SIMPLE.match(compound, 0))
        if not m:
            return True         # a selector this reader does not know: taken as reaching the element
        at += m.end()
        if m.group('tag'):
            if m.group('tag') != '*' and m.group('tag').lower() != el.tag.lower():
                return False
        elif m.group('id'):
            if el.id != m.group('id'):
                return False
        elif m.group('cls'):
            if m.group('cls') not in el.classes:
                return False
        elif m.group('attr'):
            a = re.match(r'\s*([\w-]+)\s*(?:([~|^$*]?=)\s*["\']?([^"\']*)["\']?)?', m.group('attr'))
            name, op, want = a.group(1), a.group(2), a.group(3)
            have = el.attrs.get(name)
            if have is None:
                return False
            if op and not {'=': have == want, '~=': want in have.split(), '|=': have == want or have.startswith(want + '-'),
                           '^=': have.startswith(want), '$=': have.endswith(want), '*=': want in have}[op]:
                return False
        elif m.group('pe'):
            return False
        elif m.group('pc'):
            name, arg = m.group('pc').lower(), m.group('arg')
            if name in ('is', 'where', 'matches', 'any'):
                if not any(matches(el, s) for s in _split(arg or '', ',')):
                    return False
            elif name == 'not':
                if all(_certain(s) for s in _split(arg or '', ',')) and any(matches(el, s) for s in _split(arg or '', ',')):
                    return False
            elif name in ('before', 'after', 'first-line', 'first-letter'):
                return False
    return True


def _certain(selector):
    """A selector made of tags, ids, classes and attributes only: what it says of an element, markup shows."""
    return not re.search(r':', re.sub(r'\[[^\]]*\]', '', selector))


def matches(el, selector):
    """Does one complex selector (no comma at its top) reach the element?"""
    parts = _compounds(selector)
    if not parts:
        return False

    def go(e, k):
        if not _is(e, parts[k][1]):
            return False
        if k == 0:
            return True
        comb = parts[k][0]
        if comb == '>':
            return e.parent is not None and e.parent.tag != '#root' and go(e.parent, k - 1)
        if comb == ' ':
            return any(go(a, k - 1) for a in e.ancestors())
        sibs = e.before()
        if comb == '+':
            return bool(sibs) and go(sibs[0], k - 1)
        return any(go(s, k - 1) for s in sibs)

    return go(el, len(parts) - 1)


def read_page(path):
    """What a page holds of its map: {'slug', 'svg', 'uid', 'frame', 'style', 'own', 'painted', 'world',
    'colours', 'tree', 'map', 'paths'}."""
    with open(path, encoding='utf-8') as f:
        text = f.read()
    maps = re.findall(r'<svg\b[^>]*\bclass="rangemap"[^>]*>.*?</svg>', text, re.S)
    if len(maps) != 1:
        raise ValueError('%s: %d maps in the page, not one' % (os.path.basename(path), len(maps)))
    svg = maps[0]
    head = re.match(r'<svg\b[^>]*>', svg).group(0)
    uid = re.search(r'\bid="([^"]+)"', head).group(1)
    frame_id = re.search(r'\bdata-frame="([^"]+)"', head).group(1)
    style = ''.join(re.findall(r'<style>(.*?)</style>', svg, re.S))
    own = style[len(map_rule.SHARED_CSS):] if style.startswith(map_rule.SHARED_CSS) else None
    painted, world = {}, None
    for sel, decl in rules(own if own is not None else style):
        m = re.fullmatch(r'fill:var\((--map-[a-z]+)\)', decl.replace(' ', ''))
        if not m and re.fullmatch(r'fill:var\(--map-land,#[0-9a-fA-F]{6}\)', decl.replace(' ', '')) and sel.startswith('#%s-b ' % uid):
            # a land where the bird is "not here" (map_rule: not_here): its paths are painted as plain land over what lies under them
            for leaf in re.findall(r'#(a-[A-Za-z0-9-]+)', sel[len(uid) + 4:]):
                painted[leaf] = PLAIN
            continue
        if not m or m.group(1) not in COLOUR_OF or not sel.startswith('#%s-b ' % uid):
            continue
        kind = COLOUR_OF[m.group(1)]
        what = sel[len(uid) + 4:]
        if what == '.coast path':
            world = kind
        else:
            for leaf in re.findall(r'#(a-[A-Za-z0-9-]+)', what):
                painted[leaf] = kind
    if map_seams.COAST_ID in painted and painted[map_seams.COAST_ID] != PLAIN:
        # With a land that is "not here" the rule paints a fill of the whole world path by path, the path of the coast
        # among them. That is a map that fills the world: the land has the fill's colour, and what is measured as a
        # fill of its own is what has another colour (the land that is "not here", a finer area of another kind).
        world = painted.pop(map_seams.COAST_ID)
        if set(painted.values()) <= {world, PLAIN}:
            painted = {leaf: kind for leaf, kind in painted.items() if kind != world}
    tree = Tree(text)
    colours = {}
    for css in tree.styles:
        for sel, decl in rules(light_only(css)):     # the light scheme's colours: the browser of this tool draws the light page
            if '.rangemap' in sel:
                for name, value in re.findall(r'(--map-[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\b', decl):
                    colours[name] = value.lower()
    the_map = [e for e in tree.all if e.tag == 'svg' and 'rangemap' in e.classes][0]
    inside = []

    def walk(e):
        inside.append(e)
        for k in e.kids:
            walk(k)

    walk(the_map)
    return {'slug': os.path.basename(path)[:-5], 'path': path, 'svg': svg, 'uid': uid, 'frame': frame_id, 'style': style,
            'own': own, 'painted': painted, 'world': world, 'colours': colours, 'tree': tree, 'map': the_map,
            'inside': inside, 'paths': [e for e in inside if e.tag == 'path']}


def group_of(path_el):
    return (path_el.parent.attrs.get('class') or '(none)') if path_el.parent is not None else '(none)'


def strokes(page):
    """What can give a path of the map a stroke: {'rules': [(selector, paths it reaches, by group)],
    'attributes': [path ids], 'not_the_coast': [(path id, group, how)], 'coast': n}."""
    paths = page['paths']
    reached = collections.defaultdict(list)
    out_rules = []
    for css in page['tree'].styles:
        for sel, decl in rules(css):
            if not draws_a_stroke(decl) or sel.startswith('@'):
                continue
            by_group = collections.Counter()
            for one in _split(sel, ','):
                hit = set()
                for e in page['tree'].all:
                    if matches(e, one):
                        hit.add(e.at)
                if not hit:
                    continue
                for p in paths:
                    if p.at in hit or any(a.at in hit for a in p.ancestors()):
                        if one not in reached[p.at]:
                            reached[p.at].append(one)
                            by_group[group_of(p)] += 1
            out_rules.append((sel, dict(by_group)))
    attributes = []
    for e in page['inside']:
        mine = [a for a in e.attrs if a == 'style' or a.startswith('stroke')]
        if mine and not (e.tag == 'circle' and 'mk' in e.classes):
            draws = any(a == 'stroke' and (e.attrs[a] or '').strip().lower() not in ('none', '') for a in mine) or \
                any(a == 'style' and draws_a_stroke(e.attrs[a] or '') for a in mine)
            if draws:
                for p in paths:
                    if p is e or any(a is e for a in p.ancestors()):
                        reached[p.at].append('the attribute %s of <%s%s>' % ('/'.join(sorted(mine)), e.tag, ' id="%s"' % e.id if e.id else ''))
                attributes.append(e.id or e.tag)
    not_the_coast = [(p.id, group_of(p), '; '.join(reached[p.at])) for p in paths if p.at in reached and group_of(p) != 'coast']
    return {'rules': out_rules, 'attributes': attributes, 'not_the_coast': not_the_coast,
            'coast': sum(1 for p in paths if p.at in reached and group_of(p) == 'coast'),
            'paths': collections.Counter(group_of(p) for p in paths)}


def lines(page):
    """What the markup of one page says against the rule; [] when it holds."""
    bad = []
    s = strokes(page)
    slug = page['slug']
    for pid, group, how in s['not_the_coast'][:6]:
        bad.append('%s: the path %s of the group %s gets a stroke (%s); only the coast may have one' % (slug, pid, group, how))
    if len(s['not_the_coast']) > 6:
        bad.append('%s: %d paths that are not the coast get a stroke' % (slug, len(s['not_the_coast'])))
    if s['coast'] != s['paths'].get('coast', 0) or not s['coast']:
        bad.append('%s: %d of the %d paths of the coast have their line' % (slug, s['coast'], s['paths'].get('coast', 0)))
    block = page['svg'][page['svg'].find('<!--base-->'):page['svg'].find('<!--/base-->') + len('<!--/base-->')]
    if block != map_rule.base_block():
        bad.append('%s: the base inside the page is not the base of base.svg, byte for byte' % slug)
    if page['own'] is None:
        bad.append('%s: the style of the map does not begin with the rules every map shares (map_rule.SHARED_CSS); '
                   'the fills of the groups land and over may be smoothed, and a seam left open' % slug)
    else:
        for sel, decl in rules(page['own']):
            if not re.fullmatch(r'fill:var\(--map-[a-z]+\)|fill:var\(--map-land,#[0-9a-fA-F]{6}\)', decl):     # a kind's colour, or plain land for a land that is "not here"
                bad.append('%s: a rule of the bird sets more than a fill: %s{%s}' % (slug, sel, decl))
    if page['frame'] not in map_rule.frames():
        bad.append('%s: the frame %s is not in the list of frames' % (slug, page['frame']))
    else:
        x, y, w, h = map_rule.frames()[page['frame']]['box']
        want = 'viewBox="%s %s %s %s"' % tuple(map_rule._n(v) for v in (x, y, w, h))
        if want not in page['svg'][:400]:
            bad.append('%s: the map is not cut as its frame %s is (%s)' % (slug, page['frame'], want))
    for e in page['inside']:
        if e.tag not in ('svg', 'title', 'style', 'g', 'path', 'use', 'circle'):
            bad.append('%s: the map holds an element <%s>' % (slug, e.tag))
        if 'transform' in e.attrs and not (e.tag == 'g' and e.parent is not None and 'rm-b' in e.parent.classes):
            # the three groups of the base carry the base's own scale; the base is compared byte for byte above
            bad.append('%s: <%s%s> of the map is moved by a transform' % (slug, e.tag, ' id="%s"' % e.id if e.id else ''))
    return bad


# ---------------------------------------------------------------- the pictures

BARE = '''<!doctype html><html lang="en"><meta charset="utf-8"><title>%(name)s</title>
<style>html,body{margin:0;background:%(sea)s}.w{width:%(width)dpx}
.rangemap{%(colours)s}</style>
<div class="w">%(svg)s</div></html>
'''


class OneOf:
    """A colour that is right when it is one of several (map_seams.along asks `colour != want`)."""

    def __init__(self, colours):
        self.colours = frozenset(colours)

    def __eq__(self, other):
        return other in self.colours

    def __ne__(self, other):
        return other not in self.colours

    __hash__ = None


def _in_frame(edges, box):
    """Of the edges, those that can show in the frame (the base repeats every 3600 units)."""
    x0, y0, x1, y1 = (box[0] - 2) * 10.0, (box[1] - 2) * 10.0, (box[0] + box[2] + 2) * 10.0, (box[1] + box[3] + 2) * 10.0
    out = []
    for e in edges:
        p, q = e[0], e[1]
        if max(p[1], q[1]) < y0 or min(p[1], q[1]) > y1:
            continue
        lo, hi = min(p[0], q[0]), max(p[0], q[0])
        if any(hi + t * 36000.0 >= x0 and lo + t * 36000.0 <= x1 for t in (-1, 0, 1)):
            out.append(e)
    return out


_land = {}


def land_edges():
    """(inner, ends) of all the countries taken as one colour: the borders between two of them, and the coast."""
    d = map_rule.map_dir()
    if _land.get('dir') != d:
        inner, ends = map_seams.edges(map_seams.countries())
        _land.clear()
        _land.update(dir=d, inner=inner, ends=ends, index=map_seams.Index(map_seams.countries()))
    return _land['inner'], _land['ends']


def plan_of(page):
    """What is to be measured on a page's map, from its own rules: the frame, the paths of each kind, the
    edges of the four counts. Made once for a page; the same at every size."""
    frame = dict(map_rule.frames()[page['frame']], id=page['frame'])
    box = frame['box']
    b = map_seams.base()
    unknown = sorted(l for l in page['painted'] if l not in b['group'])
    if unknown:
        raise ValueError('%s: the page fills paths the base has not: %s' % (page['slug'], unknown[:4]))
    by_kind = collections.defaultdict(list)
    for leaf, kind in sorted(page['painted'].items()):
        by_kind[kind].append(leaf)
    here = {k: map_seams.in_box(v, box) for k, v in by_kind.items()}
    here = {k: v for k, v in here.items() if v}
    kind_edges = {k: map_seams.edges(v) for k, v in here.items()}
    land_inner, land_ends = land_edges()
    land_inner, land_ends = _in_frame(land_inner, box), _in_frame(land_ends, box)
    painted_edges = [e for k in kind_edges for part in kind_edges[k] for e in part]

    # where two colours meet on land: an end of a fill with land, or another kind, on its far side
    index = {k: map_seams.Index(v) for k, v in here.items()}
    land_index = _land['index']
    meet = collections.defaultdict(list)
    seen = set()
    for k in sorted(kind_edges):
        for p, q, who in kind_edges[k][1]:
            if (p, q) in seen:
                continue
            seen.add((p, q))
            mx, my = (p[0] + q[0]) / 2.0, (p[1] + q[1]) / 2.0
            dx, dy = q[0] - p[0], q[1] - p[1]
            length = math.hypot(dx, dy)
            nx, ny = -dy / length * map_seams.SIDE, dx / length * map_seams.SIDE
            sides = []
            for pt in ((mx + nx, my + ny), (mx - nx, my - ny)):
                kinds = frozenset(j for j in index if index[j].holders(pt))
                if not kinds:
                    kinds = frozenset(['land']) if land_index.holders(pt) else frozenset(['sea'])
                sides.append(kinds)
            both = sides[0] | sides[1]
            if 'sea' in both or len(both) < 2:
                continue
            meet[both].append((p, q, who))
    coast = map_seams.in_box(sorted(i for i, g in b['group'].items() if g == 'coast'), box)
    coast_edges = []
    for i in coast:
        for ring in b['rings'][i]:
            n = len(ring)
            coast_edges += [(ring[j], ring[(j + 1) % n]) for j in range(n) if ring[j] != ring[(j + 1) % n]]
    return {'frame': frame, 'here': here, 'kind_edges': kind_edges, 'land_inner': land_inner, 'land_ends': land_ends,
            'painted_edges': painted_edges, 'meet': dict(meet),
            'coast_ids': coast, 'coast_edges': _in_frame(coast_edges, box),
            'fill_ends': [e for k in kind_edges for e in kind_edges[k][1]],
            'scan': {k: map_seams.Scan(v) for k, v in here.items()}}


def _masks(scan, frame, width, scale, pw, ph):
    """Per row of a picture, a whole number with one byte per pixel: 1 where the pixel's middle lies in one
    of the scanned paths."""
    bx, by, bw, bh = frame['box']
    s = width * scale / bw
    turns = map_seams._turns(frame['box'])
    rows = []
    for y in range(ph):
        m = 0
        for x0, x1 in scan.stretches(((y + 0.5) / s + by) * 10.0):
            for k in turns:
                # a middle that lies exactly on the edge two paths share is given to the one that begins there
                a = int(math.ceil((x0 / 10.0 + k * 3600.0 - bx) * s - 0.5))
                b = int(math.ceil((x1 / 10.0 + k * 3600.0 - bx) * s - 0.5)) - 1
                a, b = max(a, 0), min(b, pw - 1)
                if a <= b:
                    m |= (((1 << (8 * (b - a + 1))) - 1) // 255) << (8 * (pw - 1 - b))
        rows.append(m)
    return rows


def _on_edges(edges, frame, width, scale, pw, ph, beyond=0):
    """Per row, the pixels through which one of the edges runs. An edge that runs up to `beyond` pixels outside
    the picture counts for the pixel of the picture's rim nearest to it: a line drawn there reaches in."""
    bx, by, bw, bh = frame['box']
    s = width * scale / bw
    rows = [0] * ph
    for e in edges:
        p, q = e[0], e[1]
        for k in map_seams._turns(frame['box']):
            ax, ay = (p[0] / 10.0 + k * 3600.0 - bx) * s, (p[1] / 10.0 - by) * s
            cx, cy = (q[0] / 10.0 + k * 3600.0 - bx) * s, (q[1] / 10.0 - by) * s
            if max(ax, cx) < -beyond or min(ax, cx) >= pw + beyond or max(ay, cy) < -beyond or min(ay, cy) >= ph + beyond:
                continue
            n = max(1, int(math.hypot(cx - ax, cy - ay) / map_seams.STEP))
            for j in range(n + 1):
                ix, iy = int(math.floor(ax + (cx - ax) * j / n)), int(math.floor(ay + (cy - ay) * j / n))
                if -beyond <= ix < pw + beyond and -beyond <= iy < ph + beyond:
                    rows[min(max(iy, 0), ph - 1)] |= 1 << (8 * (pw - 1 - min(max(ix, 0), pw - 1)))
    return rows


def _grow(rows, n, full):
    """Every pixel within n pixels (to the side, up, down, and both) of a pixel of the rows."""
    wide = []
    for m in rows:
        e = m
        for k in range(1, n + 1):
            e |= (m >> (8 * k)) | ((m << (8 * k)) & full)
        wide.append(e)
    out = []
    for y in range(len(rows)):
        e = 0
        for k in range(max(0, y - n), min(len(rows), y + n + 1)):
            e |= wide[k]
        out.append(e)
    return out


def _count(m):
    return bin(m).count('1')


def _pixels(mask, pw, y, data, limit):
    out = []
    raw = mask.to_bytes(pw + 1, 'big')[1:]
    for x in range(pw):
        if raw[x]:
            o = (y * pw + x) * 4
            out.append((x, y, '#%02x%02x%02x' % (data[o], data[o + 1], data[o + 2])))
            if len(out) >= limit:
                break
    return out


def within(picture, plan, width, scale, colours, land_colour, skip=()):
    """The count away from the edges: {'bare': compared, 'bare_wrong', 'filled': compared, 'filled_wrong',
    'first': [(x, y, colour, what)]}."""
    pw, ph, data = picture
    frame = plan['frame']
    s = width * scale / frame['box'][2]
    ph = min(ph, int(math.floor(frame['box'][3] * s)) - 1)
    pic = (pw, ph, data)
    full = (1 << (8 * pw)) - 1
    deep = int(math.ceil(map_seams.COAST_LINE_PX / 2.0 * scale)) + 2
    by_the_coast = _grow(_on_edges(plan['coast_edges'] + list(skip), frame, width, scale, pw, ph, deep), deep, full)
    land = [m & ~c for m, c in zip(_masks(_coast_scan(tuple(plan['coast_ids'])), frame, width, scale, pw, ph), by_the_coast)]
    kinds = sorted(plan['scan'])
    held = {k: _masks(plan['scan'][k], frame, width, scale, pw, ph) for k in kinds}
    any_fill = [0] * ph
    for k in kinds:
        any_fill = [a | b for a, b in zip(any_fill, held[k])]
    by_an_end = _grow(_on_edges(plan['fill_ends'], frame, width, scale, pw, ph, 1), 1, full)
    is_land = map_seams._rows(pic, land_colour)
    right = [0] * ph
    for k in kinds:
        is_k = map_seams._rows(pic, colours[k])
        right = [r | (a & b) for r, a, b in zip(right, held[k], is_k)]
    res = {'bare': 0, 'bare_wrong': 0, 'filled': 0, 'filled_wrong': 0, 'first': []}
    for y in range(ph):
        bare = land[y] & ~any_fill[y] & ~by_an_end[y]
        res['bare'] += _count(bare)
        bad = bare & ~is_land[y]
        if bad:
            res['bare_wrong'] += _count(bad)
            if len(res['first']) < 5:
                res['first'] += [p + ('land that nothing fills',) for p in _pixels(bad, pw, y, data, 2)]
        filled = land[y] & any_fill[y] & ~by_an_end[y]
        res['filled'] += _count(filled)
        bad = filled & ~right[y]
        if bad:
            res['filled_wrong'] += _count(bad)
            if len(res['first']) < 5:
                res['first'] += [p + ('inside a fill',) for p in _pixels(bad, pw, y, data, 2)]
    return res


_scans = {}


def _coast_scan(ids):
    if ids not in _scans:
        _scans[ids] = map_seams.Scan(ids)
    return _scans[ids]


def measure_picture(picture, page, plan, width, scale, skip=()):
    """The four counts on one picture of one page's map. `skip`: more edges near which no pixel is compared
    (the rings, where the picture has them)."""
    skip = list(skip)
    c = page['colours']
    colour = {k: map_seams.rgb(c[v]) for v, k in COLOUR_OF.items() if v in c}
    colour[PLAIN] = map_seams.rgb(c['--map-land'])
    land_colour = colour[page['world']] if page['world'] else map_seams.rgb(c['--map-land'])
    frame = plan['frame']
    res = {'page': page['slug'], 'frame': frame['id'], 'width': width, 'scale': scale,
           'kinds': {k: len(v) for k, v in plan['here'].items()}, 'world': page['world']}
    alike = {'pixels': 0, 'not_counted': 0, 'wrong': []}
    for k in sorted(plan['kind_edges']):
        inner, ends = plan['kind_edges'][k]
        others = [e for j in plan['kind_edges'] if j != k for part in plan['kind_edges'][j] for e in part]
        r = map_seams.along(picture, frame, width, scale, inner, ends + others + skip, colour[k],
                            map_seams.reach_of(scale, bool(skip)))
        alike['pixels'] += r['pixels']
        alike['not_counted'] += r['not_counted']
        alike['wrong'] += [w[:3] + (k,) + (w[3],) for w in r['wrong']]
    bare = map_seams.along(picture, frame, width, scale, plan['land_inner'], plan['land_ends'] + plan['painted_edges'] + skip,
                           land_colour, map_seams.reach_of(scale, True))
    meet = {'pixels': 0, 'not_counted': 0, 'wrong': []}
    for both in sorted(plan['meet'], key=sorted):
        others = [e for o in plan['meet'] if o != both for e in plan['meet'][o]]
        want = OneOf([land_colour if k == 'land' else colour[k] for k in both])
        r = map_seams.along(picture, frame, width, scale, plan['meet'][both], plan['land_ends'] + others + skip, want,
                            map_seams.reach_of(scale, True))
        meet['pixels'] += r['pixels']
        meet['not_counted'] += r['not_counted']
        meet['wrong'] += [w[:3] + ('+'.join(sorted(both)),) + (w[3],) for w in r['wrong']]
    for name, r in (('alike', alike), ('bare', bare), ('meet', meet)):
        res[name] = {'pixels': r['pixels'], 'skipped': r['not_counted'], 'wrong': len(r['wrong']), 'first': r['wrong'][:4]}
    res['within'] = within(picture, plan, width, scale, colour, land_colour, skip)
    res['wrong'] = res['alike']['wrong'] + res['bare']['wrong'] + res['meet']['wrong'] + \
        res['within']['bare_wrong'] + res['within']['filled_wrong']
    return res


def write_bare(folder, page, width, rings=False):
    """The page's own map alone on a bare page, `width` CSS pixels wide, in the page's colours."""
    svg = page['svg'] if rings else re.sub(r'<g class="marks">.*?</g>\n?', '', page['svg'], flags=re.S)
    c = page['colours']
    path = os.path.join(folder, page['slug'] + '.html')
    with open(path, 'w', encoding='utf-8') as f:
        f.write(BARE % {'name': page['slug'], 'sea': c.get('--map-sea', '#f5f6f1'), 'width': width, 'svg': svg,
                        'colours': ';'.join('%s:%s' % (k, v) for k, v in sorted(c.items()))})
    return path


def sizes():
    got = os.environ.get('PAGE_MAPS_SIZES')
    if not got:
        return list(SIZES)
    return [tuple(int(n) for n in s.split('x')) for s in got.split(',') if s]


def measure(port, pages, folder, the_sizes=None, say=None):
    """Every page's map at every size; a list of results, one per picture."""
    the_sizes = the_sizes or sizes()
    os.makedirs(folder, exist_ok=True)
    plans = {}
    results = []
    for width in sorted(set(w for w, _ in the_sizes)):
        files = {p['slug']: write_bare(folder, p, width) for p in pages}
        for scale in sorted(sc for w, sc in the_sizes if w == width):
            for at in range(0, len(pages), AT_ONCE):
                some = pages[at:at + AT_ONCE]
                high = max(int(math.ceil(width * map_rule.frames()[p['frame']]['box'][3] / map_rule.frames()[p['frame']]['box'][2])) for p in some) + 2
                shots = map_seams.shoot(port, folder, [files[p['slug']] for p in some], width, scale, high)
                for p in some:
                    if p['slug'] not in plans:
                        plans[p['slug']] = plan_of(p)
                    r = measure_picture(shots.pop(p['slug']), p, plans[p['slug']], width, scale)
                    results.append(r)
                    if say:
                        say(r)
        for f in files.values():
            os.remove(f)
    shutil.rmtree(os.path.join(folder, 'shots'), ignore_errors=True)
    return results


def ring_edges(page, line=0.0):
    """The rings of a page's map as edges (each ring a polygon of 32 sides), in the units of the base's paths.
    `line`: half the width of the ring's line in those units; the ring is then given as its middle and both rims."""
    out = []
    for e in page['inside']:
        if e.tag == 'circle' and 'mk' in e.classes:
            cx, cy, r = (float(e.attrs[k]) * 10.0 for k in ('cx', 'cy', 'r'))
            for rr in ((r - line, r, r + line) if line else (r,)):
                pts = [(cx + rr * math.cos(math.pi * k / 16.0), cy + rr * math.sin(math.pi * k / 16.0)) for k in range(32)]
                out += [(pts[k], pts[(k + 1) % 32], ['ring']) for k in range(32)]
    return out


def box_edges(plan, width, scale, radius):
    """Where the page's box takes pixels of the map, as edges in the units of the base's paths: a line half a
    device pixel inside each side, and in each corner lines a device pixel apart over the square the rounded
    corner takes (`radius` CSS pixels, and one more)."""
    bx, by, bw, bh = plan['frame']['box']
    s = width * scale / bw
    pw, ph = width * scale, bh * s

    def at(x, y):
        return ((x / s + bx) * 10.0, (y / s + by) * 10.0)

    out = [(at(0.5, 0.5), at(pw - 0.5, 0.5), ['box']), (at(0.5, ph - 0.5), at(pw - 0.5, ph - 0.5), ['box']),
           (at(0.5, 0.5), at(0.5, ph - 0.5), ['box']), (at(pw - 0.5, 0.5), at(pw - 0.5, ph - 0.5), ['box'])]
    side = int(math.ceil((radius + 1) * scale)) if radius else 0
    for k in range(side):
        for y in (k + 0.5, ph - k - 0.5):
            out.append((at(0.5, y), at(side, y), ['box']))
            out.append((at(pw - side, y), at(pw - 0.5, y), ['box']))
    return out


WINDOWS = (('1280x800', 1), ('390x844', 2))


def in_page(port, pages, folder, windows=WINDOWS, say=None):
    """Every page opened whole in the browser, the map photographed where it stands, and the four counts taken on it."""
    os.makedirs(folder, exist_ok=True)
    plans, results = {}, []
    for window, scale in windows:
        shots = os.path.join(folder, 'shots')
        out = subprocess.run(['node', os.path.join(HERE, 'page_maps.mjs'), str(port), window] + [p['path'] for p in pages],
                             env=dict(os.environ, PAGE_MAPS_SCALE=str(scale), PAGE_MAPS_RAW=shots),
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
        if out.returncode:
            raise RuntimeError('the browser did not read the pages: ' + out.stderr[-400:])
        boxes = {json.loads(l)['page'][:-5]: json.loads(l) for l in out.stdout.splitlines() if l.startswith('{')}
        for p in pages:
            got = boxes[p['slug']]
            if got['requests']:
                raise RuntimeError('%s asked %d addresses that are not files' % (p['slug'], got['requests']))
            d = got['map']['drawn']
            raw = os.path.join(shots, '%s-%s.rgba' % (p['slug'], window))
            with open(raw, 'rb') as f:
                data = f.read()
            os.remove(raw)
            cw, ch = struct.unpack('<II', data[:8])
            cut = data[8:]
            if p['slug'] not in plans:
                plans[p['slug']] = plan_of(p)
            plan = plans[p['slug']]
            s = d['width'] * scale / plan['frame']['box'][2]
            # a ring's line is 2 CSS pixels wide whatever the map's size (map_rule.SHARED_CSS)
            res = measure_picture((cw, ch, cut), p, plan, d['width'], scale,
                                  ring_edges(p, 1.0 * scale / s * 10.0) + box_edges(plan, d['width'], scale, got['map']['radius']))
            res.update(window=window, frame=plan['frame']['id'], stands_at=[d['x'], d['y']], corners_rounded=got['map']['radius'])
            results.append(res)
            if say:
                say(res)
    shutil.rmtree(os.path.join(folder, 'shots'), ignore_errors=True)
    return results


def totals(results):
    t = collections.Counter()
    for r in results:
        for name in ('alike', 'bare', 'meet'):
            t[name] += r[name]['pixels']
            t[name + '_skipped'] += r[name]['skipped']
            t[name + '_wrong'] += r[name]['wrong']
        t['within_bare'] += r['within']['bare']
        t['within_filled'] += r['within']['filled']
        t['within_wrong'] += r['within']['bare_wrong'] + r['within']['filled_wrong']
    t['pictures'] = len(results)
    t['along_edges'] = t['alike'] + t['bare'] + t['meet']
    t['along_edges_wrong'] = t['alike_wrong'] + t['bare_wrong'] + t['meet_wrong']
    return t


def write_report(out, results, name='PAGE-SEAMS', inside=False):
    """<name>.txt and <name>.json in the folder `out`; returns the head lines."""
    t = totals(results)
    head = [
        ('What page_maps.py measured on the maps of the pages, each where it stands inside its whole page, photographed in a headless'
         if inside else
         'What page_maps.py measured on the maps of the pages, each cut out of its page and photographed alone in a headless'),
        'browser. Pixels that were compared with the colour they must have, and of those the ones that have another ("wrong").',
        '"skipped" pixels lie on such an edge too, within reach of a place where the colour rightly changes, and were not compared.',
        '  alike   along the edges that two areas filled alike share',
        '  bare    along the edges between two countries on land that nothing fills (on a map that fills the world: the fill)',
        '  meet    along the edges where two colours meet on land: one of the two, no third',
        '  within  away from the edges: land that nothing fills, and the inside of the fills',
        '',
        'pictures: %d   pages: %d' % (t['pictures'], len(set(r['page'] for r in results))),
        'along shared edges: compared %d (alike %d, bare %d, meet %d), skipped %d, wrong %d (alike %d, bare %d, meet %d)' % (
            t['along_edges'], t['alike'], t['bare'], t['meet'], t['alike_skipped'] + t['bare_skipped'] + t['meet_skipped'],
            t['along_edges_wrong'], t['alike_wrong'], t['bare_wrong'], t['meet_wrong']),
        'away from the edges: compared %d (land that nothing fills %d, inside the fills %d), wrong %d' % (
            t['within_bare'] + t['within_filled'], t['within_bare'], t['within_filled'], t['within_wrong']),
        '']
    rows = ['%-28s %-22s %5s %2s | %7s %6s %5s | %7s %6s %5s | %7s %6s %5s | %8s %8s %5s' % (
        'page', 'window' if inside else 'frame', 'width', 'x', 'alike', 'skip', 'wrong', 'bare', 'skip', 'wrong', 'meet', 'skip', 'wrong', 'land', 'fills', 'wrong')]
    for r in results:
        rows.append('%-28s %-22s %5d %2d | %7d %6d %5d | %7d %6d %5d | %7d %6d %5d | %8d %8d %5d' % (
            r['page'], r.get('window') or r['frame'], r['width'], r['scale'], r['alike']['pixels'], r['alike']['skipped'], r['alike']['wrong'],
            r['bare']['pixels'], r['bare']['skipped'], r['bare']['wrong'], r['meet']['pixels'], r['meet']['skipped'], r['meet']['wrong'],
            r['within']['bare'], r['within']['filled'], r['within']['bare_wrong'] + r['within']['filled_wrong']))
    with open(os.path.join(out, name + '.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(head + rows) + '\n')
    with open(os.path.join(out, name + '.json'), 'w', encoding='utf-8') as f:
        json.dump({'totals': dict(sorted(t.items())), 'pictures': results}, f, ensure_ascii=False, indent=0)
        f.write('\n')
    return head


def words_for(r):
    """One line that names what is wrong in a picture."""
    parts = []
    for name, what in (('alike', 'on edges two areas filled alike share'), ('bare', 'on edges between two countries on bare land'),
                       ('meet', 'on edges where two colours meet')):
        if r[name]['wrong']:
            parts.append('%d %s (first %r)' % (r[name]['wrong'], what, r[name]['first'][:2]))
    w = r['within']
    if w['bare_wrong'] or w['filled_wrong']:
        parts.append('%d away from the edges (first %r)' % (w['bare_wrong'] + w['filled_wrong'], w['first'][:2]))
    where = 'in the page at %s' % r['window'] if r.get('window') else '%d px' % r['width']
    return '%s, %s, %dx: pixels of another colour: %s' % (r['page'], where, r['scale'], '; '.join(parts))


def main(argv):
    if argv and argv[0] == 'lines':
        files = argv[1:] or page_files()
        bad, n = [], 0
        for f in files:
            page = read_page(f)
            s = strokes(page)
            n += len(s['not_the_coast'])
            print('%-28s paths %d (coast %d), with a stroke: coast %d, not the coast %d' % (
                page['slug'], len(page['paths']), s['paths'].get('coast', 0), s['coast'], len(s['not_the_coast'])))
            bad += lines(page)
        print('pages: %d   stroked paths that are not the coast: %d' % (len(files), n))
        for b in bad:
            print('WRONG ' + b)
        return 1 if bad else 0
    if len(argv) >= 2 and argv[0] == 'measure':
        out = argv[2] if len(argv) > 2 else map_rule.map_dir()
        folder = os.path.join(out, 'tmp-page-seams')
        pages = [read_page(f) for f in page_files()]
        results = measure(int(argv[1]), pages, folder, say=lambda r: sys.stderr.write(
            '%s %d@%d: wrong %d\n' % (r['page'], r['width'], r['scale'], r['wrong'])))
        shutil.rmtree(folder, ignore_errors=True)
        print('\n'.join(write_report(out, results)))
        for r in results:
            if r['wrong']:
                print('WRONG ' + words_for(r))
        return 1 if any(r['wrong'] for r in results) else 0
    if len(argv) >= 2 and argv[0] == 'inpage':
        out = argv[2] if len(argv) > 2 else map_rule.map_dir()
        folder = os.path.join(out, 'tmp-page-seams')
        pages = [read_page(f) for f in page_files()]
        results = in_page(int(argv[1]), pages, folder, say=lambda r: sys.stderr.write(
            '%s %s: wrong %d\n' % (r['page'], r['window'], r['wrong'])))
        shutil.rmtree(folder, ignore_errors=True)
        print('\n'.join(write_report(out, results, 'PAGE-SEAMS-IN-PAGE', True)))
        for r in results:
            if r['wrong']:
                print('WRONG ' + words_for(r))
        return 1 if any(r['wrong'] for r in results) else 0
    sys.stderr.write(__doc__)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
