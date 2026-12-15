#!/usr/bin/env python3
"""test_page_maps.py: the map inside every page draws no line between two areas, and leaves no seam.

    python3 -I test_page_maps.py              every test; the pictures need Node and a headless browser
    PAGE_MAPS_PORT=9334                       the port the browser is driven on (9334 when not set)
    PAGE_MAPS_PAGES=<folder>                  the pages (the folder mock/ beside build/ when not set)
    PAGE_MAPS_ONLY=a,b                        only these pages (file names without .html)
    PAGE_MAPS_SIZES=716x1,390x2               the pictures: width in CSS pixels x device pixels per CSS pixel
    PAGE_MAPS_QUICK=1                         two pictures a page: 716 px at one device pixel, 390 px at two
    PAGE_MAPS_WRITE=<folder>                  PAGE-SEAMS.txt and PAGE-SEAMS.json of what was measured go there
    PAGE_MAPS_NO_BROWSER=1                    only what can be read without a browser

Lines (read from the pages; no browser):
  - a page holds one map, and it is, byte for byte, what map_rule.render makes today of the list of its own bird
    (the list that bears the scientific name the page gives its bird); two birds may have the same map: a page
    whose map the list of another bird makes too is counted and printed, with that bird, and is no fault; a page
    with the map of another bird's list and not of its own is named; every list has its page, and no two pages
    name one bird;
  - the base inside a page is base.svg's, byte for byte;
  - the only paths of a page's map that a stroke can reach are the coast's: by no rule of any style sheet in
    the page, the map's own or the page's, and by no attribute;
  - the rules every map shares begin the map's style, so a fill of the groups land and over is not smoothed;
    the bird's own rules set a fill and nothing else.

Pictures (a headless browser):
  - in the page as it stands, at 1280x800 and 390x844, the browser draws a stroke on the coast's paths and on
    no other, smooths no fill of the groups land and over, and the page asks no host;
  - the page's own map, photographed alone: along every edge two filled areas share, along every edge between
    two countries on bare land, and away from the edges, no pixel has another colour than it must have
    (page_maps.py says what is compared and what is skipped);
  - the same counts on the map where it stands inside the whole page, at 1280x800 (one device pixel per CSS
    pixel) and 390x844 (two).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import map_rule  # noqa: E402
import page_maps  # noqa: E402

PORT = int(os.environ.get('PAGE_MAPS_PORT', '9334'))
QUICK = bool(os.environ.get('PAGE_MAPS_QUICK'))
WRITE = os.environ.get('PAGE_MAPS_WRITE')
LISTS = os.environ.get('MAP_BIRDS') or os.path.join(map_rule.map_dir(), 'birds')
WINDOWS = ('1280x800', '390x844')

_pages = {}
_without = []     # pages that hold no map at all: a page in sections whose article names no land of the map's set has a Range
                  # with lines and none (the checker of those pages holds that it may; here it is left out and named)


def bird_of(path):
    """The scientific name a page gives its bird (the one element marked data-card="scientific"): the name of the bird's
    own list of the map. None when the page has no such element, or more than one."""
    with open(path, encoding='utf-8') as f:
        names = re.findall(r'<[a-z0-9]+\b[^>]*\bdata-card="scientific"[^>]*>([^<]*)<', f.read())
    return names[0].strip() if len(names) == 1 else None


def pages():
    if not _pages and not _without:
        for f in page_maps.page_files():
            with open(f, encoding='utf-8') as page:
                if not re.search(r'<svg\b[^>]*\bclass="rangemap"', page.read()):
                    _without.append(os.path.basename(f)[:-5])
                    continue
            _pages[os.path.basename(f)[:-5]] = dict(page_maps.read_page(f), bird=bird_of(f))
        if _without:
            sys.stderr.write('without a map, and left out of this measure: %s\n' % ', '.join(_without))
    return _pages


def the_same_map(lists):
    """The lists that make one map: {a bird: the other birds whose lists make the same map as its own}. The id of a map
    is written into it and scopes its rules, and nothing else of a map comes from the id: two lists make one map for a
    page when they make one map under any id."""
    made = {}
    for name, bm in lists.items():
        made.setdefault(map_rule.render(bm, 'map-x'), []).append(name)
    return {name: sorted(n for n in names if n != name) for names in made.values() if len(names) > 1 for name in names}


def _fail(self, bad, words):
    if bad:
        self.fail('%d times: %s. %s' % (len(bad), words, ' | '.join(bad[:8])))


class Lines(unittest.TestCase):
    """What the pages say, read without a browser."""
    none = _fail

    def test_there_are_pages(self):
        self.assertTrue(pages() or _without, 'no page in %s' % page_maps.pages_dir())
        if not os.environ.get('PAGE_MAPS_ONLY'):
            self.assertEqual(len(pages()), len([n for n in os.listdir(LISTS) if n.endswith('.json')]),
                             'there are not as many pages as lists')

    def test_the_map_of_a_page_is_what_the_rule_makes_of_its_list(self):
        lists = {}
        for n in sorted(os.listdir(LISTS)):
            if n.endswith('.json'):
                with open(os.path.join(LISTS, n), encoding='utf-8') as f:
                    lists[n[:-5]] = json.load(f)
        bad, used, same, twins = [], {}, [], the_same_map(lists)
        for slug, page in pages().items():
            # held against the list of the page's own bird, and no other: two birds may live in the same lands
            bird = page['bird']
            if bird is None:
                bad.append('%s: the page does not name its bird once (data-card="scientific")' % slug)
            elif bird not in lists:
                bad.append('%s: there is no list of the page’s own bird, %s' % (slug, bird))
            elif map_rule.render(lists[bird], page['uid']) != page['svg']:
                others = [n for n, bm in lists.items() if n != bird and map_rule.render(bm, page['uid']) == page['svg']]
                bad.append('%s: the map in the page is not what the rule makes of the list of its own bird, %s%s' % (
                    slug, bird, ('; it is the map of the list of %s' % ', '.join(others)) if others else ''))
            elif twins.get(bird):
                # the page's map is its own bird's, and the list of another bird makes the same map: counted and printed, no fault
                same.append('%s (%s; the list of %s makes the same map)' % (slug, bird, ', '.join(twins[bird])))
            if bird is not None:
                used.setdefault(bird, []).append(slug)
            if page['uid'] != 'map-' + slug:
                bad.append('%s: the map has the id %s' % (slug, page['uid']))
        if not os.environ.get('PAGE_MAPS_ONLY'):
            bad += ['the list %s has no page' % n for n in lists if n not in used]
        bad += ['%d pages name the bird %s: %s' % (len(s), n, ', '.join(s)) for n, s in used.items() if len(s) > 1]
        sys.stderr.write('pages whose map the list of another bird makes too, each held against the list of its own bird, and no fault: %d%s\n' % (
            len(same), (': ' + ' | '.join(sorted(same))) if same else ''))
        self.none(bad, 'a page whose map is not made by the rule from its list')

    def test_only_the_coast_can_get_a_stroke(self):
        bad, n = [], 0
        for slug, page in pages().items():
            s = page_maps.strokes(page)
            n += len(s['not_the_coast'])
            for pid, group, how in s['not_the_coast'][:3]:
                bad.append('%s: the path %s of the group %s gets a stroke (%s)' % (slug, pid, group, how))
            if s['coast'] != 118 or s['paths'].get('coast') != 118:
                bad.append('%s: %d of the %s paths of the coast have their line, not 118 of 118' % (slug, s['coast'], s['paths'].get('coast')))
            # every rule that draws a stroke and reaches the map is known: the coast's, and the rings round small areas
            for sel, by_group in s['rules']:
                if by_group and sel != '.rm-b .coast path':
                    bad.append('%s: the rule “%s” draws a stroke on paths of the map: %r' % (slug, sel, by_group))
        self.none(bad, 'stroked paths that are not the coast: %d' % n)

    def test_nothing_else_in_the_markup_of_a_map_can_draw_a_line_or_open_a_seam(self):
        bad = []
        for slug, page in pages().items():
            bad += page_maps.lines(page)
        self.none(bad, 'a map whose markup is not as the rule writes it')

    def test_the_reader_of_rules_knows_a_stroke_when_it_sees_one(self):
        # the reader itself, on small pages: a rule on a path, on a group (a stroke is inherited), inside @media,
        # through :is(), by an attribute; and what must not count
        base = map_rule.base_block()
        first = base[base.index('<path id="'):].split('"')[1]
        page_css = '.rangemap{--map-land:#e4dfd2}'

        def page(extra_css='', svg_style='', change=None):
            bird = {'bird': 'x', 'fills': [{'area': 'DEU', 'kind': 'lives', 'words': 'Germany'}]}
            svg = map_rule.render(bird, 'map-x').replace('</style>', svg_style + '</style>', 1)
            if change:
                svg = change(svg)
            folder = tempfile.mkdtemp(prefix='tmp-page-maps-')
            try:
                path = os.path.join(folder, 'x.html')
                with open(path, 'w', encoding='utf-8') as f:
                    f.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>x</title><style>%s%s</style></head>'
                            '<body><section class="part"><figure class="mapfig">%s</figure></section></body></html>' % (page_css, extra_css, svg))
                return page_maps.strokes(page_maps.read_page(path))
            finally:
                shutil.rmtree(folder, ignore_errors=True)

        self.assertEqual(len(page()['not_the_coast']), 0)
        self.assertEqual(page()['coast'], 118)
        self.assertEqual([p[0] for p in page(svg_style='#map-x-b #a-DEU{stroke:#c7c1b3}')['not_the_coast']], ['a-DEU'])
        self.assertEqual(len(page(extra_css='.mapfig path{stroke:red}')['not_the_coast']), 653 - 118)
        self.assertEqual(len(page(extra_css='.mapfig .land{stroke:red}')['not_the_coast']), 168)
        self.assertEqual(len(page(extra_css='@media (min-width:600px){.part .rangemap{stroke:red}}')['not_the_coast']), 653 - 118)
        self.assertEqual(len(page(extra_css='section>figure svg :is(.over,.nothing) path{stroke:red}')['not_the_coast']), 367)
        self.assertEqual(len(page(extra_css='.other path{stroke:red}.mapfig path{stroke:none}.mapfig path{stroke-width:2px}')['not_the_coast']), 0)
        self.assertEqual(len(page(extra_css='.mapfig path::after{stroke:red}')['not_the_coast']), 0)
        got = page(change=lambda svg: svg.replace('<path id="a-DEU" ', '<path id="a-DEU" stroke="#c7c1b3" ', 1))
        self.assertEqual([p[0] for p in got['not_the_coast']], ['a-DEU'])
        got = page(change=lambda svg: svg.replace('<g class="over"', '<g style="stroke:#c7c1b3" class="over"', 1))
        self.assertEqual(len(got['not_the_coast']), 367)
        self.assertNotEqual(first, '')


@unittest.skipIf(os.environ.get('PAGE_MAPS_NO_BROWSER'), 'PAGE_MAPS_NO_BROWSER is set')
class Pictures(unittest.TestCase):
    """What a browser paints."""
    none = _fail

    def setUp(self):
        if not pages():
            self.skipTest('no page here has a map')

    def test_in_the_page_the_browser_strokes_the_coast_and_nothing_else(self):
        files = [p['path'] for p in pages().values()]
        bad, seen = [], 0
        for window in WINDOWS:
            out = subprocess.run(['node', os.path.join(HERE, 'page_maps.mjs'), str(PORT), window] + files,
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
            self.assertEqual(out.returncode, 0, 'the browser did not read the pages: ' + out.stderr[-400:])
            got = [json.loads(l) for l in out.stdout.splitlines() if l.startswith('{')]
            self.assertEqual(len(got), len(files))
            for g in got:
                seen += 1
                name = '%s at %s' % (g['page'][:-5], window)
                if not g.get('map'):
                    bad.append('%s: the browser finds no map' % name)
                    continue
                if g['stroked']['not_the_coast']:
                    bad.append('%s: the browser draws a stroke on %d paths that are not the coast (first: %s)' % (
                        name, len(g['stroked']['not_the_coast']), '; '.join(g['stroked']['not_the_coast'][:3])))
                if g['stroked']['by_group'].get('coast') != 118:
                    bad.append('%s: %s of the 118 paths of the coast are drawn with their line' % (name, g['stroked']['by_group'].get('coast')))
                if g['smoothed']['count']:
                    bad.append('%s: %d fills of the groups land and over are smoothed, so a seam can show (first: %s)' % (
                        name, g['smoothed']['count'], ', '.join(g['smoothed']['first'][:3])))
                if g['paths']['all'] != 653:
                    bad.append('%s: the map has %d paths, not 653' % (name, g['paths']['all']))
                if g['requests']:
                    bad.append('%s: the page asked %d addresses that are not files' % (name, g['requests']))
        self.assertEqual(seen, len(files) * len(WINDOWS))
        self.none(bad, 'a page in which the browser draws more than the coast')

    def test_no_pixel_of_another_colour_on_the_maps_of_the_pages(self):
        sizes = [(716, 1), (390, 2)] if QUICK else page_maps.sizes()
        folder = tempfile.mkdtemp(prefix='tmp-page-seams-')
        try:
            results = page_maps.measure(PORT, list(pages().values()), folder, sizes)
        finally:
            shutil.rmtree(folder, ignore_errors=True)
        if WRITE:
            page_maps.write_report(WRITE, results)
        t = page_maps.totals(results)
        self.assertEqual(len(results), len(pages()) * len(sizes))
        self.assertGreater(t['along_edges'], 400 * len(results), 'too few pixels were compared along the edges for this to be a measure')
        self.assertGreater(t['within_bare'] + t['within_filled'], 20000 * len(results), 'too few pixels were compared away from the edges')
        bad = [page_maps.words_for(r) for r in results if r['wrong']]
        self.none(bad, 'pixels of another colour: %d along shared edges (of %d compared), %d away from the edges (of %d)' % (
            t['along_edges_wrong'], t['along_edges'], t['within_wrong'], t['within_bare'] + t['within_filled']))

    def test_no_pixel_of_another_colour_on_the_maps_inside_the_whole_pages(self):
        folder = tempfile.mkdtemp(prefix='tmp-page-seams-')
        try:
            results = page_maps.in_page(PORT, list(pages().values()), folder)
        finally:
            shutil.rmtree(folder, ignore_errors=True)
        if WRITE:
            page_maps.write_report(WRITE, results, 'PAGE-SEAMS-IN-PAGE', True)
        t = page_maps.totals(results)
        self.assertEqual(len(results), len(pages()) * len(page_maps.WINDOWS))
        self.assertGreater(t['along_edges'], 300 * len(results), 'too few pixels were compared along the edges for this to be a measure')
        self.assertGreater(t['within_bare'] + t['within_filled'], 20000 * len(results), 'too few pixels were compared away from the edges')
        bad = [page_maps.words_for(r) for r in results if r['wrong']]
        self.none(bad, 'pixels of another colour inside the pages: %d along shared edges (of %d compared), %d away from the edges (of %d)' % (
            t['along_edges_wrong'], t['along_edges'], t['within_wrong'], t['within_bare'] + t['within_filled']))


if __name__ == '__main__':
    unittest.main(verbosity=2)
