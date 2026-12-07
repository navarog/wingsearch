#!/usr/bin/env python3
"""site-maps.py: the map of a bird's page, as the site's own page draws it, has no line between two areas.

    python3 -I -B scripts/bird-side/site-maps.py <pictures> <pages> [<kept>]

The build of the pages measures this on pictures of the pages it makes (build/tools/page_maps.py says what
is compared and what is skipped: along every edge two areas filled alike share, along every edge between
two countries on bare land, where two colours meet, and away from the edges, no pixel has another colour
than it must have). That measure needs a browser of the build's own. This file hands the same measure
pictures that the site's browser test took of the map where it stands in a card's page, so that the
count is taken on what a visitor is shown, in the workflow, with the browser the tests have.

    <pictures>   a folder with, for each picture, <bird>.<name>.png and <bird>.<name>.json:
                 the picture is what lies inside the map's border, from the whole device pixel nearest to
                 where the box begins, as build/tools/page_maps.mjs cuts it; the JSON says
                 {"width": how wide that is in CSS pixels, "scale": device pixels per CSS pixel,
                  "radius": how far the box's corners are rounded, in CSS pixels}
    <pages>      the pages as they were handed over (check.py --pages <folder>): the measure reads from a
                 page which areas its map fills, and in which colours

    <kept>       a folder of the caller's own, to keep the edges of the lands in from one run to the next.
                 Before its first picture the measure finds every border between two countries and the
                 coast, which takes it some seconds and is the same for every page. With a folder it finds
                 them once and reads them after that. The browser tests run the measure once a test, and
                 hand it a folder of their worker's own.

One line of JSON per picture, and at the end one line with the sums. Exit 1 when a pixel has another colour
than it must have, or when too few were compared for the count to say anything (the build's own floors).

Standard library only. Nothing is fetched, and nothing is written but that one file where a folder is named.
"""
import hashlib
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


def keep_land_edges(folder):
    """The edges of all the lands are found once for this folder, and read from it after that.

    The build's tool finds them anew in every run (page_maps.land_edges, by map_seams.edges on every country):
    they are the same for every page, a matter of the base alone. What is kept is what the tool found, as it
    found it, under a name that says which base and which tool it was found with, so a file that was kept for
    another base or another version of the tool is not read. A file that cannot be read is found again.
    The edges of any other set of paths, a page's own fills, are found as before.
    """
    seams = page_maps.map_seams
    found = seams.edges
    lands = seams.countries()
    of = hashlib.sha256()
    for file in (os.path.join(page_maps.map_rule.map_dir(), 'base.svg'), seams.__file__):
        with open(file, 'rb') as f:
            of.update(f.read())
    kept = os.path.join(folder, 'land-edges-%s.json' % of.hexdigest()[:24])

    def edges(ids):
        if list(ids) != lands:
            return found(ids)
        try:
            with open(kept, encoding='utf-8') as f:
                inner, ends = json.load(f)
            return tuple([(tuple(p), tuple(q), who) for p, q, who in part] for part in (inner, ends))
        except (OSError, ValueError, TypeError):
            pass
        inner, ends = found(ids)
        # Whole or not at all: two runs can come to an empty folder together.
        mine = '%s.%d' % (kept, os.getpid())
        with open(mine, 'w', encoding='utf-8') as f:
            json.dump([inner, ends], f, separators=(',', ':'))
        os.replace(mine, kept)
        return inner, ends

    seams.edges = edges
    return kept


def main(argv):
    if len(argv) not in (2, 3) or not all(os.path.isdir(a) for a in argv):
        print('site-maps: python3 -I -B scripts/bird-side/site-maps.py <pictures> <pages> [<kept>]')
        return 2
    shots, folder = argv[:2]
    if len(argv) == 3:
        keep_land_edges(argv[2])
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
