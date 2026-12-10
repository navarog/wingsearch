#!/usr/bin/env python3
"""sightings_draw.py: the picture of a bird's recorded sightings, and the piece of a page it stands in.

    from sightings_draw import svg, block, STYLE

The picture is the map base (base.svg, between its two marks, byte for byte) and the drawn hexagons, one path for
each step of shade. Nothing else: no line between two areas, no line round a hexagon, no picture file. The same
input gives the same bytes.

A map drawn from made-up counts says so inside the picture: a band along its lower edge with the words
"Made-up counts, not data". A map drawn from a download has no such band and no text at all.

Standard library only. No request.
"""
import html
import re

from sightings_grid import Grid
from sightings_rule import PERIOD, SHADES, SHADES_DARK, SHRINK, shown, step_of

# The style a map of sightings carries. The first three rules are the filled maps' own (map_rule.SHARED_CSS)
# without what only a fill needs; a page sets the colours of the sea, the land and the coast as it does for them.
STYLE = (
    '.rangemap{display:block;width:100%;height:auto;background:var(--map-sea,#f5f6f1)}'
    '.rm-b .coast path{fill:var(--map-land,#e4dfd2);stroke:var(--map-line,#c7c1b3);stroke-width:.7px;'
    'stroke-linejoin:round;vector-effect:non-scaling-stroke}'
    '.rm-b :is(.land,.over) path{fill:none}'
    + ''.join('.rangemap .s%d{fill:var(--seen-%d,%s)}' % (i + 1, i + 1, c) for i, c in enumerate(SHADES))
)


def _n(v, places=1):
    s = '%.*f' % (places, v)
    if '.' in s:
        s = s.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def hexagon_path(grid, x, y):
    """One hexagon as a piece of a path: its top corner, then five steps round by the right, closed."""
    corners = grid.corners(SHRINK)
    steps = ' '.join('%s %s' % (_n(corners[i + 1][0] - corners[i][0], 2), _n(corners[i + 1][1] - corners[i][1], 2)) for i in range(5))
    return 'M%s %sl%sz' % (_n(x + corners[0][0]), _n(y + corners[0][1]), steps)


def places(plan, land):
    """[(step, x, y)] of every hexagon as the frame shows it, in one order. A hexagon stands where the frame
    shows it: a turn of the map on, where the frame crosses the cut; at both edges, where it lies on both."""
    grid = Grid(plan['width'], land.period)
    fx, fy, fw, fh = plan['frame']['box']
    out = []
    for h in sorted(plan['drawn'], key=lambda h: (h[1], h[0])):
        step = step_of(plan['drawn'][h][0])
        x0, y0, x1, y1 = grid.box(h)
        if not shown((x0, y0, x1, y1), plan['frame']['box']):
            raise ValueError('the plan counts a hexagon as drawn that its frame does not show: %r' % (h,))
        cx, cy = grid.middle(h)
        for k in (-1, 0, 1):
            if x1 + k * PERIOD > fx and x0 + k * PERIOD < fx + fw and y1 > fy and y0 < fy + fh:
                out.append((step, cx + k * PERIOD, cy))
    return out


def svg(plan, land, uid, alt, stamp=None, base=True):
    """The picture. `uid` is its id. With base=False the place of the map base is left empty between its two
    marks, as in a page's own file, where the site puts the base in."""
    if not re.fullmatch(r'[a-z][a-z0-9-]*', uid):
        raise ValueError('uid must be a plain id')
    grid = Grid(plan['width'], land.period)
    x, y, w, h = plan['frame']['box']
    out = ['<svg id="%s" class="rangemap seenmap" xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s" role="img" '
           'data-frame="%s" data-hexagon="%d" aria-labelledby="%s-t">' % (uid, _n(x), _n(y), _n(w), _n(h), plan['frame']['id'], plan['width'], uid)]
    out.append('<title id="%s-t">%s</title>' % (uid, html.escape(alt)))
    out.append('<style>%s</style>' % STYLE)
    out.append('<g id="%s-b" class="rm-b">' % uid)
    out.append(land.base if base else '<!--base--><!--/base-->')
    out.append('</g>')
    if x + w > PERIOD / 2 + 0.05:
        out.append('<use href="#%s-b" x="%d"/>' % (uid, PERIOD))
    if x < -PERIOD / 2 - 0.05:
        out.append('<use href="#%s-b" x="%d"/>' % (uid, -PERIOD))
    by_step = {}
    for step, hx, hy in places(plan, land):
        by_step.setdefault(step, []).append(hexagon_path(grid, hx, hy))
    out.append('<g class="hexagons">')
    for step in sorted(by_step):
        out.append('<path class="s%d" d="%s"/>' % (step + 1, ''.join(by_step[step])))
    out.append('</g>')
    if stamp:
        size = w / 30.0
        band = size * 1.6
        out.append('<g class="stamp"><rect x="%s" y="%s" width="%s" height="%s" fill="#ffffff" fill-opacity=".88"/>'
                   '<text x="%s" y="%s" text-anchor="middle" font-family="Jost, \'Open Sans\', sans-serif" font-weight="600" '
                   'font-size="%s" fill="#873a55">%s</text></g>'
                   % (_n(x), _n(y + h - band), _n(w), _n(band), _n(x + w / 2.0), _n(y + h - band * 0.3), _n(size), html.escape(stamp)))
    out.append('</svg>')
    return '\n'.join(out)


# The style of the piece of a page, in the page's own measures and colours.
BLOCK_STYLE = (
    '.seen{margin:22px 0 14px}'
    '.seen .seen-head{margin:0 0 10px}'
    '.seen .maprow{row-gap:14px}'
    '.seen .seen-line{font:300 1.1875rem/1.45 var(--text);margin:0 0 12px}'
    '.seen .seen-key-title{font:400 0.9375rem/1.35 var(--text);color:var(--soft);margin:0 0 4px}'
    '.seen .seen-key{display:flex;flex-wrap:wrap;gap:4px 22px;list-style:none;margin:0 0 12px;padding:0;'
    'font:400 1.0625rem/1.4 var(--text);color:var(--dark);font-variant-numeric:tabular-nums}'
    '.seen .seen-key li{white-space:nowrap}'
    '.seen .seen-key .sw{width:16px;height:16px}'
    + ''.join('.seen .sw.s%d{background:var(--seen-%d,%s)}' % (i + 1, i + 1, c) for i, c in enumerate(SHADES))
    + '.seen .seen-rule,.seen .seen-credit{font:400 0.9375rem/1.45 var(--text);color:var(--soft);margin:0 0 8px}'
    '.seen .seen-credit{margin-top:10px;overflow-wrap:anywhere}'
    # a page with dark colours of its own (the site has none, and leaves this rule out as it does the page's)
    '@media (prefers-color-scheme: dark){.seen{%s}}' % ';'.join('--seen-%d:%s' % (i + 1, c) for i, c in enumerate(SHADES_DARK))
)


def _said(pieces):
    """Pieces of text, each in an element that says what it is: `data-label` for words that are the same under
    every map (a page's own fixed words), `data-seen` with a name for words of this map's own."""
    return ' '.join('<span data-label>%s</span>' % html.escape(text) if kind == 'label'
                    else '<span data-seen="%s">%s</span>' % (kind, html.escape(text)) for kind, text in pieces)


def block(plan, land, slug, words, base=False):
    """The piece of a page: the heading, the map, the line, the legend, what is left out, the credit."""
    uid = 'map-%s-seen' % slug
    e = html.escape
    parts = words['parts']
    key = ''.join('<li><span class="sw s%d"></span><span data-label>%s</span></li>' % (i + 1, e(w)) for i, w in enumerate(words['legend']))
    # under the legend's title, where the records came under a name that is the bird's in one region alone: which name, and where
    filed = ''.join('<p class="seen-key-title" data-label>%s</p>' % e(line) for line in words.get('filed_under') or ())
    return (
        '<div class="sx-map seen" id="seen-%s">'
        '<p class="kicker seen-head">%s</p>'
        '<div class="maprow"><figure class="mapfig">%s</figure>'
        '<div class="beside"><p class="seen-line">%s</p>'
        '<p class="seen-key-title" id="%s-k" data-label>%s</p>%s<ul class="seen-key" aria-labelledby="%s-k">%s</ul>'
        '<p class="seen-rule">%s</p></div></div>'
        '<p class="seen-credit">%s</p>'
        '</div>'
    ) % (slug, _said(parts['heading']), svg(plan, land, uid, words['alt'], words['stamp'], base=base), _said(parts['line']),
         uid, e(words['legend_title']), filed, uid, key, _said(parts['rule']), _said(parts['credit']))
