#!/usr/bin/env python3
"""test_site_maps.py: holds the quicker answer of site-maps.py to the build's own.

    python3 -I -B scripts/bird-side/test_site_maps.py     every case below; exit 1 when one is not as it should be

site-maps.py hands the build's measure of a map's pixels the pictures a browser test took. What is compared on
a map is worked out by the build's tool, and most of that work is one question: which paths hold this point
(map_seams.Index, by how often each ring of a path winds round the point). The build's way goes round the whole
ring for every point; site-maps.py sorts a ring's edges into bands of height once and asks a point of the edges
of its own band (ask_points_sooner). An answer that differed from the build's would make the measure one of
other edges, so this holds the two to each other:

  the tool as it is read        the build's own way is in place until the quicker one is asked for; asked for,
                                it is put in and the build's is handed back, and asked for twice it is the same;
  rings made up for the test    a ring that goes round twice, a figure of eight, a ring with level edges and
                                with corners at the point's height, one below zero, one taller than many bands:
                                a grid of points over each, and the heights where an edge begins, ends or
                                crosses from one band into the next;
  a ring of no whole numbers    is left to the build's way, and so is a point without a height;
  the base's own rings          points beside the corners of the lands' and the other areas' rings, at the
                                corner's height and just off it, and on the bands' own heights;
  the edges of all the lands    as the measure finds them before its first picture: the build's function
                                gives the same lists either way, every edge and the paths it lies on;
  the edges of a page's areas   the same for sets of the other areas, as a page fills them.

The build's own way takes some 7 s for the lands here; that is the time of this test.

Standard library only. No request. Writes nothing.
"""
import importlib.util
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('site_maps', os.path.join(HERE, 'site-maps.py'))
site_maps = importlib.util.module_from_spec(spec)
spec.loader.exec_module(site_maps)
seams = site_maps.page_maps.map_seams
BAND = site_maps.BAND

cases, wrong = [], []


def case(name, so, why=''):
    cases.append(name)
    if so:
        print('ok  ' + name)
    else:
        wrong.append(name)
        print('NOT SO  %s%s' % (name, ': ' + why if why else ''))


def heights(ring):
    """The heights that tell one way of counting an edge from another: each corner's own, a hair above and below
    it, half a unit off it, and every height where one band ends and the next begins, with a hair below it."""
    out = set()
    ys = [p[1] for p in ring]
    for y in ys:
        out.update((y, float(y), math.nextafter(y, math.inf), math.nextafter(y, -math.inf), y + 0.5, y - 0.5))
    for g in range(int(min(ys)) // BAND - 1, int(max(ys)) // BAND + 3):
        out.update((g * BAND, float(g * BAND), math.nextafter(g * BAND, -math.inf), math.nextafter(g * BAND, math.inf)))
    return sorted(out)


def differ(builds, quick, ring, points):
    """The points of which the two ways say something else, and how many of them some edge counted for."""
    out, counted = [], 0
    for pt in points:
        a, b = builds(pt, ring), quick(pt, ring)
        counted += a != 0
        if a != b or type(a) is not type(b):
            out.append((pt, a, b))
    return out, counted


def main():
    index = seams.Index
    first = index.winding
    builds = site_maps.ask_points_sooner()
    quick = index.winding
    again = site_maps.ask_points_sooner()
    case('the build’s own way is in place until the quicker one is asked for, which hands the build’s back, also when asked twice',
         builds is first and again is first and quick is not first and index.winding is quick,
         'the build’s handed back: %s, twice: %s, the quicker in place: %s' % (builds is first, again is first, index.winding is quick))

    made_up = {
        'a square': [(0, 0), (100, 0), (100, 100), (0, 100)],
        'a ring that goes round twice': [(0, 0), (120, 0), (120, 120), (0, 120), (0, 0), (120, 0), (120, 120), (0, 120)],
        'a figure of eight': [(0, 0), (100, 100), (100, 0), (0, 100)],
        'level edges and corners at one height': [(0, 50), (30, 50), (40, 20), (50, 50), (80, 50), (90, 100), (60, 50), (10, 100)],
        'a ring below zero': [(-130, -170), (-20, -160), (-10, -30), (-70, 20), (-140, -60)],
        'a ring taller than many bands': [(0, -1000), (10, 3000), (-400, 2990), (-390, -20)],
        'a ring the other way round': [(0, 100), (100, 100), (100, 0), (0, 0)],
        'a point said twice': [(0, 0), (0, 0), (60, 0), (60, 60), (60, 60), (0, 60)],
    }
    faults, asked, counted = [], 0, 0
    for name, ring in made_up.items():
        xs = [p[0] for p in ring]
        points = [(x, y) for y in heights(ring) for x in (min(xs) - 7.5, min(xs) + 0.25, sum(xs) / len(xs) + 0.125, max(xs) - 0.25, max(xs) + 7.5)
                  ] + [(p[0] + dx, p[1] + dy) for p in ring for dx in (-0.5, 0, 0.5) for dy in (-0.5, 0, 0.5)]
        out, some = differ(builds, quick, ring, points)
        asked += len(points)
        counted += some
        faults += [(name,) + f for f in out[:3]]
    case('rings made up for the test: every point gets the build’s answer, at the heights where an edge begins, ends or changes its band',
         not faults and asked > 2000 and counted > 300, 'asked %d, counted for %d; %s' % (asked, counted, faults[:4]))

    part = [(0.5, 0.5), (90.5, 0.5), (90.5, 90.5), (0.5, 90.5)]
    points = [(x + 0.25, y) for y in heights(part) for x in (-10, 40, 100)]
    out, some = differ(builds, quick, part, points)
    odd = [((3, float('nan')), made_up['a square']), ((3, float('inf')), made_up['a square']), ((3, float('-inf')), made_up['a square'])]
    same = [builds(pt, ring) == quick(pt, ring) for pt, ring in odd]
    case('a ring whose points are not whole numbers, and a point that has no height, are left to the build’s way',
         not out and some > 5 and all(same), 'differ: %s; counted for %d; points without a height: %s' % (out[:3], some, same))

    base = seams.base()
    lands = seams.countries()
    others = sorted(i for i, g in base['group'].items() if g == 'over')
    faults, asked, counted, rings = [], 0, 0, 0
    for n, i in enumerate(lands + others):
        for ring in base['rings'][i][:3]:
            rings += 1
            step = max(1, len(ring) // 12)
            points = []
            for x, y in ring[(n % step)::step]:
                points += [(x - 0.5, y), (x + 0.5, float(y)), (x + 0.25, y + 0.5), (x - 0.25, y - 0.5),
                           (x + 0.5, math.nextafter(y, math.inf)), (x - 0.5, math.nextafter(y, -math.inf)),
                           (x + 0.5, (y // BAND) * BAND), (x + 0.5, math.nextafter((y // BAND + 1) * BAND, -math.inf))]
            out, some = differ(builds, quick, ring, points)
            asked += len(points)
            counted += some
            faults += [(i,) + f for f in out[:2]]
    case('the base’s own rings: points beside their corners, at the corner’s height and just off it, and on the bands’ heights, get the build’s answer',
         not faults and rings > 600 and asked > 40000 and counted > 10000,
         '%d rings, asked %d, counted for %d; %s' % (rings, asked, counted, faults[:4]))

    def both(ids):
        index.winding = staticmethod(builds)
        try:
            theirs = seams.edges(ids)
        finally:
            index.winding = staticmethod(quick)
        return theirs, seams.edges(ids)

    theirs, ours = both(lands)
    case('the edges of all the lands, as the measure finds them before its first picture, are the same lists either way',
         theirs == ours and len(theirs[0]) > 1000 and len(theirs[1]) > 10000,
         '%d and %d inner, %d and %d ends' % (len(theirs[0]), len(ours[0]), len(theirs[1]), len(ours[1])))

    sets = {}
    for i in others:
        sets.setdefault(i.split('-')[1], []).append(i)
    sets = {k: v for k, v in sorted(sets.items()) if len(v) > 5}
    differing, edges = [], 0
    for k, ids in sets.items():
        theirs, ours = both(ids)
        edges += len(theirs[0]) + len(theirs[1])
        if theirs != ours:
            differing.append(k)
    mixed = lands[::9] + others[::7]
    theirs, ours = both(mixed)
    case('the edges of a page’s areas, the other areas of each land that has them and a set of both kinds, are the same lists either way',
         not differing and theirs == ours and len(sets) > 3 and edges > 5000 and len(theirs[0]) > 20,
         '%d sets, %d edges, differing: %s; the mixed set: %s' % (len(sets), edges, differing, theirs == ours))

    index.winding = staticmethod(first)
    print('test_site_maps: %d cases, %d as they should be' % (len(cases), len(cases) - len(wrong)))
    return 1 if wrong else 0


if __name__ == '__main__':
    sys.exit(main())
