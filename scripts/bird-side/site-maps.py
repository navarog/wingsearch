#!/usr/bin/env python3
"""site-maps.py: the map of a bird's page, as the site's own page draws it, has no line between two areas.

    python3 -I -B scripts/bird-side/site-maps.py <pictures> <pages>

The build of the pages measures this on pictures of the pages it makes (build/tools/page_maps.py says what
is compared and what is skipped: along every edge two areas filled alike share, along every edge between
two countries on bare land, where two colours meet, and away from the edges, no pixel has another colour
than it must have). That measure needs a browser of the build's own. This file hands the same measure
pictures that the site's browser test took of the map where it stands in a card's page, so that the
count is taken on what a visitor is shown, in the workflow, with the browser the tests have.

    <pictures>   a folder with, for each picture, <bird>.<name>.png and <bird>.<name>.json:
                 the picture is what lies inside the map's border, from the map's first pixel as the
                 browser paints it (mapPicture() in e2e/bird-side.spec.ts says where that is); the JSON says
                 {"width": how wide that is in CSS pixels, "scale": device pixels per CSS pixel,
                  "radius": how far the box's corners are rounded, in CSS pixels}
    <pages>      the pages as they were handed over (check.py --pages <folder>): the measure reads from a
                 page which areas its map fills, and in which colours

One line of JSON per picture, and at the end one line with the sums. Exit 1 when a pixel has another colour
than it must have, or when too few were compared for the count to say anything (the build's own floors).

What is compared on a map is worked out by the build's tool from the page's own rules, and most of that work
is one question, asked some 250,000 times for a map of the whole world: which paths hold this point.
ask_points_sooner() below answers it sooner, and the same; test_site_maps.py holds the two answers to
each other.

Standard library only. Nothing is fetched and nothing is written.
"""
import json
import os
import struct
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pieces  # noqa: E402

os.environ.setdefault('BIRD_MAP_DIR', os.path.join(pieces.REPO, *pieces.MAP.split('/')))
sys.path.insert(0, os.path.join(pieces.REPO, *pieces.BUILD.split('/'), 'tools'))
import page_maps  # noqa: E402

# What the pictures have to give the measure at the least, for each picture there is: the build's own floors
# for the maps inside its pages (test_page_maps.py).
EDGES_AT_LEAST = 300
WITHIN_AT_LEAST = 20000


def pixels(png):
    """(width, height, RGBA bytes) of a PNG as a browser writes it: 8 bits a channel, RGB or RGBA, not interlaced."""
    if png[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('not a PNG')
    at, w, h, kind, parts = 8, 0, 0, 0, []
    while at < len(png):
        length, name = struct.unpack('>I4s', png[at:at + 8])
        if name == b'IHDR':
            w, h = struct.unpack('>II', png[at + 8:at + 16])
            kind = png[at + 17]
            if png[at + 16] != 8 or kind not in (2, 6) or png[at + 20] != 0:
                raise ValueError('a PNG of a kind this tool does not read')
        if name == b'IDAT':
            parts.append(png[at + 8:at + 8 + length])
        at += length + 12
    n = 4 if kind == 6 else 3
    line = w * n
    data = zlib.decompress(b''.join(parts))
    out = bytearray(w * h * 4)
    prev = bytearray(line)
    for y in range(h):
        f = data[y * (line + 1)]
        cur = bytearray(data[y * (line + 1) + 1:(y + 1) * (line + 1)])
        if f == 1:
            for i in range(n, line):
                cur[i] = (cur[i] + cur[i - n]) & 255
        elif f == 2:
            for i in range(line):
                cur[i] = (cur[i] + prev[i]) & 255
        elif f == 3:
            for i in range(line):
                cur[i] = (cur[i] + (((cur[i - n] if i >= n else 0) + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(line):
                a = cur[i - n] if i >= n else 0
                b = prev[i]
                c = prev[i - n] if i >= n else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                cur[i] = (cur[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        elif f != 0:
            raise ValueError('a PNG with a row of a kind this tool does not read')
        row = y * w * 4
        if n == 4:
            out[row:row + line] = cur
        else:
            for x in range(w):
                out[row + x * 4:row + x * 4 + 4] = bytes(cur[x * 3:x * 3 + 3]) + b'\xff'
        prev = cur
    return w, h, bytes(out)


# How tall a band of a ring's edges is, in the base's own measure (tenths of a unit): as tall as the strips
# the build's tool sorts the same edges into for its scan of a line (map_seams.Scan).
BAND = 50


def ask_points_sooner(band=BAND):
    """The build's question, which paths hold this point, answered sooner, and the same.

    The build's tool asks it of the two sides of every edge of the lands and of a page's own areas
    (map_seams.Index.holders, by how often each ring winds round the point). Its way goes round the whole
    ring for every point, and of a ring's edges only those count whose two ends lie on either side of the
    point's height. A coast has thousands of points: the plan of a map of the whole world took 12 to 16 s
    that way, and the edges of all the lands, which every run finds before its first picture, 7 s.

    Here the edges of a ring are sorted once into bands of height, each into every band it reaches into, and
    a point is asked of the edges of its own band. Those hold every edge that can count for it; each is
    tried by the build's own lines, and what is added up is the same whole number. The ring is taken as it
    is when it is first asked about, which the base's rings stay. A ring whose points are not whole numbers,
    and a point that has no height to speak of, are left to the build's way.

    Returns the build's own function, for whoever wants to put it back.
    """
    index = page_maps.map_seams.Index
    if hasattr(index.winding, 'builds'):
        return index.winding.builds
    builds = index.winding
    sorted_rings = {}

    def winding(pt, ring):
        known = sorted_rings.get(id(ring))
        if known is None:
            bands = None
            if all(type(c) is int for p in ring for c in p):
                bands = {}
                x1, y1 = ring[-1]
                for x2, y2 in ring:
                    if y1 != y2:
                        for g in range(min(y1, y2) // band, max(y1, y2) // band + 1):
                            bands.setdefault(g, []).append((x1, y1, x2, y2))
                    x1, y1 = x2, y2
            # The ring is held with its bands, so that no other ring comes to stand under its id.
            known = sorted_rings[id(ring)] = (ring, bands)
        bands = known[1]
        x, y = pt
        try:
            here = bands.get(int(y // band), ())
        except (AttributeError, ValueError, OverflowError):
            return builds(pt, ring)
        w = 0
        for x1, y1, x2, y2 in here:
            if y1 <= y:
                if y2 > y and (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) > 0:
                    w += 1
            elif y2 <= y and (x2 - x1) * (y - y1) - (x - x1) * (y2 - y1) < 0:
                w -= 1
        return w

    winding.builds = builds
    index.winding = staticmethod(winding)
    return builds


def main(argv):
    if len(argv) != 2 or not all(os.path.isdir(a) for a in argv):
        print('site-maps: python3 -I -B scripts/bird-side/site-maps.py <pictures> <pages>')
        return 2
    shots, folder = argv
    ask_points_sooner()
    pages, plans, results = {}, {}, []
    for name in sorted(f[:-4] for f in os.listdir(shots) if f.endswith('.png')):
        slug = name.split('.')[0]
        with open(os.path.join(shots, name + '.json'), encoding='utf-8') as f:
            drawn = json.load(f)
        with open(os.path.join(shots, name + '.png'), 'rb') as f:
            picture = pixels(f.read())
        if slug not in pages:
            pages[slug] = page_maps.read_page(os.path.join(folder, slug + '.html'))
            plans[slug] = page_maps.plan_of(pages[slug])
        page, plan = pages[slug], plans[slug]
        width, scale = drawn['width'], drawn['scale']
        s = width * scale / plan['frame']['box'][2]
        # As the build measures a map inside a page: a ring's line is 2 CSS pixels wide whatever the map's size,
        # and the page's box takes the outermost pixels and the corners.
        skip = page_maps.ring_edges(page, 1.0 * scale / s * 10.0) + page_maps.box_edges(plan, width, scale, drawn.get('radius', 0))
        res = page_maps.measure_picture(picture, page, plan, width, scale, skip)
        along = res['alike']['pixels'] + res['bare']['pixels'] + res['meet']['pixels']
        within = res['within']['bare'] + res['within']['filled']
        line = {'picture': name, 'bird': slug, 'width': width, 'scale': scale, 'along_edges': along, 'within': within, 'wrong': res['wrong']}
        if res['wrong']:
            line['words'] = page_maps.words_for(res)
        results.append(line)
        print(json.dumps(line, ensure_ascii=False))
    total = {'pictures': len(results), 'along_edges': sum(r['along_edges'] for r in results), 'within': sum(r['within'] for r in results),
             'wrong': sum(r['wrong'] for r in results)}
    total['too_few'] = total['along_edges'] <= EDGES_AT_LEAST * len(results) or total['within'] <= WITHIN_AT_LEAST * len(results)
    print(json.dumps({'sum': total}, ensure_ascii=False))
    return 0 if results and not total['wrong'] and not total['too_few'] else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
