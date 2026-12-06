#!/usr/bin/env python3
"""test_borders.py: the base fills every case of borders.json the way that file says.

    python3 -I test_borders.py                      all green
    python3 -I borders_red_run.py <out file>        each case built another way than the file says: its test red

One test per case, and one of the list itself: every piece of Natural Earth's two layers of disputed areas
stands in a case, or in the list of places that the 1:50m shapes do not hold.

A test of a case asks two things of the built base, at points given by longitude and latitude:
which area's fill covers the point when a bird's list names that area alone (by the rule's own paint plan),
and whether two points lie in one path of the land or in two. The maps draw no line between two areas, so
this is all a case can show: between two points of one path no fill can end; between two paths one can. It
reads the way from borders.json, so a case that the owner turns to another of its ways stays green once the
base is rebuilt, and goes red while the base is still built the old way. The one case that was decided
before the others is held to its way as well.

An area that the file cuts out is filed under the sub-region that its way states; the case's test follows
that line as well.

The list is tried piece by piece: every corner point of a piece of the 1:10m layer, and a grid of points
inside it, against every 1:50m country.

Standard library only. Reads base.svg and areas.json as map_build.py wrote them, and borders.json; the test
of the list reads Natural Earth's 1:50m countries and its two layers of disputed areas from the folder that
map_build.py reads (the 1:10m layer is read by this test only; without it that test is skipped, and says so).
"""
import hashlib
import json
import os
import re
import sys
import unittest
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import map_borders  # noqa: E402
import map_build    # noqa: E402
import map_rule     # noqa: E402

SVG = '{http://www.w3.org/2000/svg}'
NE = 'as Natural Earth'
OWN = 'own area'
DISPUTED_10M = ('nvkelso_natural-earth-vector_master_geojson_ne_10m_admin_0_disputed_areas-7412c26ecb.geojson',
                'geojson/ne_10m_admin_0_disputed_areas.geojson')       # read by the test of the list only

LIST_GRID = 30      # the grid laid over a piece of the 1:10m layer: 30 by 30 over its box, the points inside the piece

# ---- points, as (longitude, latitude); each lies well inside the piece it stands for
CRIMEA = (34.258, 45.388)
KYIV = (30.5, 50.4)
MOSCOW = (37.6, 55.7)
N_CYPRUS, S_CYPRUS = (33.613, 35.18), (32.721, 34.81)
SOMALILAND, S_SOMALIA = (46.656, 9.497), (44.5, 3.5)
KOSOVO, C_SERBIA = (20.779, 42.479), (20.8, 44.2)
JK_INDIAN_SIDE, JK_LADAKH, JK_PAKISTANI_SIDE, SIACHEN = (75.294, 33.061), (77.544, 33.561), (74.554, 35.31), (77.127, 35.35)
C_INDIA, C_PAKISTAN, C_CHINA = (78.0, 22.0), (69.0, 29.0), (104.0, 35.0)
WS_WEST, WS_EAST, C_MOROCCO = (-15.849, 22.056), (-14.224, 21.681), (-6.5, 32.5)
AKSAI_IN_XINJIANG, AKSAI_IN_XIZANG = (78.799, 35.137), (79.119, 34.167)
ARUNACHAL_CELL, ARUNACHAL_OUTSIDE_CELL, ASSAM = (93.829, 28.117), (96.329, 27.655), (92.9, 26.3)
ABYEI, C_SUDAN, C_SOUTH_SUDAN = (28.323, 9.701), (30.0, 15.0), (30.5, 7.0)
ILEMI, C_KENYA = (35.38, 4.995), (37.5, 0.5)
TAIWAN = (120.572, 22.8)
GOLAN, C_ISRAEL, C_SYRIA = (35.697, 32.802), (34.9, 31.5), (38.0, 35.0)
KURILS, HOKKAIDO = (147.287, 44.764), (143.0, 43.5)
SHAKSGAM = (76.265, 36.013)
COURANTYNE, C_GUYANA, C_SURINAME = (-57.552, 2.225), (-58.8, 5.5), (-55.8, 4.5)
LAWA, C_FRENCH_GUIANA = (-54.286, 2.241), (-53.2, 4.0)
ABKHAZIA, S_OSSETIA, C_GEORGIA = (41.658, 42.698), (44.407, 42.178), (43.3, 41.8)
TRANSNISTRIA, C_MOLDOVA = (29.843, 46.659), (28.6, 47.2)
KARABAKH, C_AZERBAIJAN = (46.828, 39.529), (48.5, 40.5)
DONETSK, LUHANSK = (37.992, 47.705), (39.381, 48.209)
N_BORNEO, SARAWAK = (117.88, 4.75), (113.5, 2.8)
JUNAGADH, E_GUJARAT = (70.982, 20.895), (72.8, 23.2)
DEMCHOK, TIRPANI, BARA_HOTII, SAMDU = (79.313, 32.651), (79.055, 31.17), (80.159, 30.658), (78.467, 32.173)
HALAYIB, BIR_TAWIL, C_EGYPT = (35.8, 22.4), (33.6, 21.87), (30.0, 26.0)
N_KOREA, S_KOREA = (126.5, 40.0), (127.8, 36.5)
C_ETHIOPIA = (39.5, 8.5)
ANTARCTICA_A, ANTARCTICA_B = (0.0, -80.0), (-60.0, -80.0)
SIBERIA, KAZAKHSTAN = (100.0, 62.0), (68.0, 48.0)
ESSEQUIBO, C_VENEZUELA = (-59.963, 5.83), (-66.0, 7.5)
BELIZE_PIECE, C_GUATEMALA = (-88.782, 16.456), (-90.4, 15.5)
ISRAEL_PIECE = (34.849, 30.893)
BAYKONUR = (63.384, 45.978)
# the 1:50m edge between Bhutan and China runs through both pieces: of each, a point on either side of it
BHUTAN_NW_IN_BHUTAN, BHUTAN_NW_IN_CHINA = (90.026, 28.221), (90.447, 28.162)
CHUMBI_IN_BHUTAN, CHUMBI_IN_CHINA, C_BHUTAN = (89.069, 27.537), (88.994, 27.517), (90.5, 27.4)
GUANTANAMO_ON_CUBA, GUANTANAMO_IN_THE_BAY, C_CUBA = (-75.138, 19.965), (-75.130, 19.911), (-79.0, 22.0)
ICE_FIELD, C_CHILE, C_ARGENTINA = (-73.313, -49.516), (-70.9, -33.4), (-64.0, -34.0)
OLIVENZA, C_SPAIN, C_PORTUGAL = (-7.159, 38.669), (-3.7, 40.4), (-8.0, 39.6)
ARTIGAS, C_BRAZIL, C_URUGUAY = (-55.923, -31.026), (-52.0, -10.0), (-56.0, -33.0)
OM_PARVAT, C_NEPAL = (80.944, 30.206), (84.0, 28.2)


def rings(d):
    """The rings of a path of base.svg (an absolute start, then steps), in tenths of a unit."""
    out = []
    for sub in re.findall(r'M([^Mz]*)z', d):
        start, steps = sub.split('l')
        nums = [int(n) for n in re.findall(r'-?\d+', start)]
        x, y = nums[0], nums[1]
        ring = [(x, y)]
        nums = [int(n) for n in re.findall(r'-?\d+', steps)]
        for i in range(0, len(nums), 2):
            x, y = x + nums[i], y + nums[i + 1]
            ring.append((x, y))
        out.append(ring)
    return out


def winding(pt, ring):
    """How often the ring goes round the point (the browser fills a path where this, summed, is not zero)."""
    x, y = pt
    n = 0
    for i in range(len(ring)):
        (x1, y1), (x2, y2) = ring[i], ring[(i + 1) % len(ring)]
        if (y1 <= y) != (y2 <= y):
            t = (y - y1) / float(y2 - y1)
            if x1 + t * (x2 - x1) > x:
                n += 1 if y2 > y1 else -1
    return n


class Borders(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = map_rule.map_dir()
        with open(os.path.join(cls.dir, 'base.svg'), encoding='utf-8') as f:
            root = ET.fromstring(f.read())
        cls.layer = {}
        cls.rings = {}
        for g in root.iter(SVG + 'g'):
            for p in g.iter(SVG + 'path'):
                cls.layer[p.get('id')] = g.get('class')
                cls.rings[p.get('id')] = rings(p.get('d'))
        cls.boxes = {i: (min(x for r in rs for x, _ in r), min(y for r in rs for _, y in r),
                         max(x for r in rs for x, _ in r), max(y for r in rs for _, y in r)) for i, rs in cls.rings.items()}
        with open(os.path.join(cls.dir, 'areas.json'), encoding='utf-8') as f:
            cls.meta = json.load(f)
        cls.areas = cls.meta['areas']
        cls.doc, cls.path = map_borders.load()
        cls.cases = {c['case']: c for c in cls.doc['cases']}

    # ---- what the tests ask of the base

    def holds(self, path_id, lonlat):
        x, y = map_build.x_of(lonlat[0]) * 10.0 + 0.5, map_build.y_of(lonlat[1]) * 10.0 + 0.5
        x0, y0, x1, y1 = self.boxes[path_id]
        if not y0 <= y <= y1:
            return False
        for turn in (0.0, 36000.0, -36000.0):          # the base repeats: a ring may be drawn a turn away
            if x0 <= x + turn <= x1 and sum(winding((x + turn, y), r) for r in self.rings[path_id]) != 0:
                return True
        return False

    def land(self, lonlat):
        """The one path of a country's land in which the point lies: a fill can end only at the edges of these.
        (The land's paths are those of the group `land` and, of the group `coast`, all but the coast itself.)"""
        got = [i for i, layer in self.layer.items() if layer in ('land', 'coast') and i != map_build.COAST_ID and self.holds(i, lonlat)]
        self.assertEqual(len(got), 1, 'the point %r lies in %r' % (lonlat, got))
        return got[0]

    def coloured(self, lonlat, area):
        """Does a list that names this one area colour the point?"""
        if area not in self.areas:
            return False
        plan = map_rule.paint_plan([{'area': area, 'kind': 'lives'}])
        return any(self.holds(leaf, lonlat) for leaf in plan)

    def paints(self, area, leaf):
        """Does a list that names this one area colour this path?"""
        return area in self.areas and leaf in map_rule.paint_plan([{'area': area, 'kind': 'lives'}])

    def with_state(self, pt, state, *others):
        """The point is coloured with the state, and with none of the others."""
        self.assertTrue(self.coloured(pt, state), '%r is not coloured with %s' % (pt, state))
        for o in others:
            self.assertFalse(self.coloured(pt, o), '%r is coloured with %s' % (pt, o))

    def apart(self, pt, area, *neighbours):
        """The point lies in an area of its own: coloured when the list names it, a continent or the world,
        and with none of the neighbours."""
        self.has_area(area)
        self.assertEqual(self.areas[area]['level'], 'country')
        self.assertEqual(self.land(pt), 'a-' + area)
        self.assertTrue(self.coloured(pt, area))
        continent = [p for p in self.areas[area]['parents'] if p.startswith('con-')]
        self.assertEqual(len(continent), 1, self.areas[area]['parents'])
        self.assertTrue(self.coloured(pt, continent[0]))
        self.assertTrue(self.coloured(pt, 'world'))
        for n in neighbours:
            self.assertFalse(self.coloured(pt, n), '%r is coloured with %s' % (pt, n))
        if self.areas[area]['from'].startswith('BRK_A3'):       # cut out by this file: filed where the file says
            want = self.filed_under(area)
            want = want and 'sub-' + map_build.slug(want)
            self.assertEqual([p for p in self.areas[area]['parents'] if p.startswith('sub-')], [want] if want else [],
                             '%s is not filed under %s' % (area, want or 'no sub-region'))
            for sub in sorted(a for a in self.areas if a.startswith('sub-')):
                self.assertEqual(self.coloured(pt, sub), sub == want, '%s and %s' % (area, sub))
        if self.areas[area]['from'].startswith('BRK_A3'):       # cut out by this file: no ring may point at it
            world = map_rule.pick_frame(['world'])
            for p in self.areas[area]['parents'] + [area]:
                rings = [m['area'] for m in map_rule.markers([p], world)]
                self.assertNotIn(area, rings, 'a ring points at %s when %s is filled' % (area, p))

    def filed_under(self, area):
        """The sub-region that the file states for an area it cuts out (None: no sub-region)."""
        for c in self.doc['cases']:
            plan = c['ways'][c['choice']] or {}
            if c['choice'] == OWN and plan.get('area') == area:
                self.assertIn('subregion', plan, '%s: the way "own area" does not state the sub-region of %s' % (c['case'], area))
                return plan['subregion']
        self.fail('no case of borders.json makes the area %s' % area)

    def has_area(self, area):
        self.assertTrue(area in self.areas, 'the base has no area %s' % area)

    def no_area(self, area):
        self.assertFalse(area in self.areas, 'the base has an area %s' % area)

    def one_path(self, a, b):
        """The two points lie in one path of the land: no fill can end between them."""
        self.assertEqual(self.land(a), self.land(b), '%r and %r lie in two paths: a fill can end between them' % (a, b))

    def two_paths(self, a, b):
        """The two points lie in two paths of the land: a fill of the one ends before the other."""
        self.assertNotEqual(self.land(a), self.land(b), '%r and %r lie in one path: no fill can end between them' % (a, b))

    def way(self, case, *known):
        self.assertIn(case, self.cases, 'borders.json has no case %s' % case)
        way = self.cases[case]['choice']
        self.assertIn(way, known, 'the test of %s does not know the way %r' % (case, way))
        return way

    # ---- the file and the base belong together

    def test_the_base_was_built_from_this_file(self):
        with open(self.path, 'rb') as f:
            digest = hashlib.sha256(f.read()).hexdigest()
        record = self.meta['borders']
        self.assertEqual(record['sha256'], digest, 'borders.json was changed after the base was built')
        self.assertEqual([(c['case'], c['choice']) for c in record['cases']], [(c['case'], c['choice']) for c in self.doc['cases']])
        self.assertRegex(record['disputed_areas']['sha256'], r'^[0-9a-f]{64}$')
        self.assertTrue(record['disputed_areas']['address'].startswith('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/'))

    def test_every_case_has_its_test_and_its_parts(self):
        for key, c in self.cases.items():
            self.assertTrue(hasattr(self, 'test_case_' + key.replace('-', '_')), 'no test for the case %s' % key)
            for part in ('title', 'kind', 'areas', 'pieces', 'natural_earth', 'un', 'choice', 'filled_with', 'shows', 'status', 'why', 'ways', 'other_ways'):
                self.assertIn(part, c, '%s: %s is missing' % (key, part))
            self.assertIn(c['choice'], c['ways'])
            for name, plan in c['ways'].items():          # a way that makes a new area states its sub-region
                if name == OWN and any('disputed' in piece for piece in plan.get('pieces', [])) and plan.get('area') not in ('KAS', 'SAH'):
                    self.assertIn('subregion', plan, '%s: the way "own area" does not state a sub-region' % key)
                    sub = plan['subregion']
                    self.assertTrue(sub is None or 'sub-' + map_build.slug(sub) in self.areas, '%s: no sub-region %r' % (key, sub))
            if 'subregion' in (c['ways'][c['choice']] or {}):       # and the built one says why, and names the other ways
                self.assertIn('filed', c, '%s: "filed" is missing' % key)
                for part in ('natural_earth', 'un', 'why', 'other_ways'):
                    self.assertIn(part, c['filed'], '%s: filed: %s is missing' % (key, part))
                others = [o['subregion'] for o in c['filed']['other_ways']]
                self.assertNotIn(c['ways'][c['choice']]['subregion'], others, key)
                for sub in others:
                    self.assertTrue(sub is None or 'sub-' + map_build.slug(sub) in self.areas, '%s: no sub-region %r' % (key, sub))
            self.assertEqual(sorted(c['other_ways']), sorted(w for w in c['ways'] if w != c['choice']), key)
            for a in c['areas']:
                self.assertIn(a, self.areas, '%s names the area %s, which the base does not have' % (key, a))
        tests = [n for n in dir(self) if n.startswith('test_case_')]
        self.assertEqual(len(tests), len(self.cases))
        for g in self.doc.get('groups', []):
            self.assertTrue(hasattr(self, 'test_group_' + g['group'].replace('-', '_')), 'no test for the grouping %s' % g['group'])
            self.assertIn(g['choice'], g['ways'])
            for a in g['areas']:
                self.assertIn(a, self.areas)
        self.assertEqual([(g['group'], g['choice']) for g in self.meta['borders']['groups']],
                         [(g['group'], g['choice']) for g in self.doc.get('groups', [])])
        self.assertEqual(len(self.doc['rule']), 10)

    def test_the_file_takes_no_shape_and_no_word_from_elsewhere(self):
        text = json.dumps(self.doc, ensure_ascii=False)
        for word in ('/' + 'home' + '/', '/' + 'fast' + '/', 'wikipedia', 'Wikipedia'):      # no path of a machine, no text of that source
            self.assertNotIn(word, text)
        for word in ('fetch' + ' tool', 'the tool', 'The tool'):      # what a source says, not how it was fetched
            self.assertTrue(word not in text, 'the file says how the work was done: it holds the words %r' % word)
        self.assertTrue(self.doc['un_sheet']['address'].startswith('https://www.un.org/'))
        self.assertRegex(self.doc['un_sheet']['sha256'], r'^[0-9a-f]{64}$')

    def test_the_file_states_fills_and_no_choice_of_a_line(self):
        """No line is drawn between two areas, so the file chooses none: the word stands only where a sentence
        says what the UN sheet draws, or names a line of the rule or the military demarcation line."""
        rule = self.doc['rule']
        self.assertTrue(rule[1].startswith('No line is drawn between two areas.'), rule[1])
        for line in rule:
            self.assertTrue('dashed' not in line and 'dotted' not in line, 'the rule speaks of a kind of line: %r' % line)

        def sentences(text):
            return [t for t in re.split(r'(?<=[.;:])\s+', text) if t]

        def held(where, text):
            for t in sentences(text):
                if re.search(r'\blines?\b', t) and not re.search(r'[Ss]heet|of the rule|demarcation line', t):
                    self.fail('%s speaks of a line that the base would draw or leave out: %r' % (where, t))

        for name, text in self.doc['the_ways'].items():
            held('the way %r' % name, text)
        for key, c in self.cases.items():
            for part in ('title', 'natural_earth', 'filled_with', 'shows', 'why'):
                held('%s, %s' % (key, part), c[part])
            for name, text in c['other_ways'].items():
                held('%s, the other way %r' % (key, name), text)
            self.assertTrue(c['filled_with'].strip() and c['shows'].strip(), key)
            self.assertTrue(c['shows'].startswith(('When ', 'Never')), '%s: "shows" says when: %r' % (key, c['shows']))

    # ---- the list is whole

    def natural_earth(self, pair):
        """A file of Natural Earth's from the folder that map_build.py reads, or None when it is not there."""
        for name in (pair[0], os.path.basename(pair[1])):
            path = os.path.join(map_build.CACHE, name)
            if os.path.exists(path):
                with open(path, encoding='utf-8') as f:
                    return json.load(f)
        return None

    def named_pieces(self):
        named = {}
        for key, c in self.cases.items():
            for code in c['pieces']:
                self.assertNotIn(code, named, 'the piece %s stands in two cases' % code)
                named[code] = key
        off = self.doc['not_on_the_base']['pieces']
        self.assertEqual(sorted(set(named) & set(off)), [], 'a piece stands in a case and in the list of places that the base does not hold')
        return named, off

    def test_the_list_names_every_piece_of_the_1_50m_layer(self):
        named, off = self.named_pieces()
        layer = self.natural_earth(map_build.DISPUTED)
        self.assertIsNotNone(layer, 'the 1:50m layer of disputed areas is not at hand')
        codes = [f['properties']['BRK_A3'] for f in layer['features']]
        self.assertEqual(len(codes), len(set(codes)))
        for code in codes:
            self.assertTrue(code in named, 'the piece %s of the 1:50m layer is in no case' % code)

    def test_the_list_names_every_piece_of_the_1_10m_layer(self):
        """A piece that touches the land of a 1:50m country stands in a case; any other stands in a case or in
        the list of places that the base does not hold; and nothing in that list touches the base's land.
        A piece is tried with every corner point of its rings and with a grid of points inside it (not with
        one point: a piece can lie half on the land and half in the water)."""
        named, off = self.named_pieces()
        layer = self.natural_earth(DISPUTED_10M)
        if layer is None:
            self.skipTest('the 1:10m layer of disputed areas (%s) is not in the folder of Natural Earth\'s files' % os.path.basename(DISPUTED_10M[1]))
        countries = []
        for f in self.natural_earth(map_build.FILES['countries'])['features']:
            rs = [(r, (min(p[0] for p in r), min(p[1] for p in r), max(p[0] for p in r), max(p[1] for p in r)), 1 if map_borders._area2(r) > 0 else -1)
                  for r in map_borders.rings_of(f['geometry'])]
            box = (min(b[0] for _, b, _ in rs), min(b[1] for _, b, _ in rs), max(b[2] for _, b, _ in rs), max(b[3] for _, b, _ in rs))
            countries.append((f['properties']['ADM0_A3'], box, rs))

        def on(pt):
            got = []
            for code, box, rs in countries:
                if box[0] <= pt[0] <= box[2] and box[1] <= pt[1] <= box[3]:
                    n = sum(sign for r, b, sign in rs if b[0] <= pt[0] <= b[2] and b[1] <= pt[1] <= b[3] and map_borders._inside(pt, r))
                    if n > 0:
                        got.append(code)
            return got

        seen, touching = set(), 0
        for f in layer['features']:
            q = f['properties']
            code, name = q['BRK_A3'], q['BRK_NAME'].replace('\ufeff', '')
            seen.add(code)
            rs = map_borders.rings_of(f['geometry'])
            points = [p for r in rs for p in r]                              # every corner point
            x0, y0 = min(p[0] for p in points), min(p[1] for p in points)
            x1, y1 = max(p[0] for p in points), max(p[1] for p in points)
            for i in range(LIST_GRID):                                       # and a grid of points inside the piece
                for j in range(LIST_GRID):
                    pt = (x0 + (x1 - x0) * (i + 0.5) / LIST_GRID, y0 + (y1 - y0) * (j + 0.5) / LIST_GRID)
                    if map_borders._holds(f['geometry'], pt):
                        points.append(pt)
            on_land = sorted({c for pt in points for c in on(pt)})
            touching += 1 if on_land else 0
            if on_land:
                self.assertTrue(code in named, 'the piece %s (%s) touches the land of %s and is in no case' % (code, name, ', '.join(on_land)))
            else:
                self.assertTrue(code in named or code in off, 'the piece %s (%s) is in no case and not in the list of places that the base does not hold' % (code, name))
            if code in off:
                self.assertEqual(on_land, [], 'the piece %s (%s) is listed as not on the base, but touches the land of %s' % (code, name, ', '.join(on_land)))
                self.assertEqual(off[code], name)
        self.assertEqual(len(seen), len(layer['features']))
        for code in sorted(set(named) | set(off)):
            self.assertTrue(code in seen, '%s is no piece of Natural Earth\'s 1:10m layer' % code)
        # and the file's own sentence about the list says what was counted
        said = 'Of the %d pieces at 1:10m, %d touch such land. Of the other %d, %d stand under "not_on_the_base"' % (
            len(seen), touching, len(seen) - touching, len(off))
        self.assertIn(said, self.doc['the_list'])

    # ---- the cases

    def test_case_crimea(self):
        self.assertEqual(self.cases['crimea']['choice'], 'with UKR', 'decided: Crimea is drawn with Ukraine')
        way = self.way('crimea', 'with UKR', NE)
        self.has_area('su-RUC')
        if way == 'with UKR':
            self.with_state(CRIMEA, 'UKR', 'RUS', 'su-RUA', 'con-asia')
            self.one_path(CRIMEA, KYIV)
            self.two_paths(CRIMEA, MOSCOW)
            self.assertEqual(self.areas['su-RUC']['parents'], ['UKR'])
            self.assertTrue(self.coloured(CRIMEA, 'su-RUC'))
            self.assertEqual(self.areas['UA-43']['parents'][0], 'UKR')
            self.assertEqual(self.areas['UA-40']['parents'][0], 'UKR')
        else:
            self.with_state(CRIMEA, 'RUS', 'UKR')
            self.two_paths(CRIMEA, KYIV)

    def test_case_northern_cyprus(self):
        way = self.way('northern-cyprus', 'with CYP', NE)
        self.assertTrue(self.coloured(N_CYPRUS, 'CYN'))
        if way == 'with CYP':
            self.with_state(N_CYPRUS, 'CYP')
            self.one_path(N_CYPRUS, S_CYPRUS)
            self.assertEqual(self.areas['CYN']['parents'], ['CYP'])
        else:
            self.assertFalse(self.coloured(N_CYPRUS, 'CYP'))
            self.two_paths(N_CYPRUS, S_CYPRUS)
            self.assertEqual(self.areas['CYN']['level'], 'country')

    def test_case_somaliland(self):
        way = self.way('somaliland', 'with SOM', NE)
        self.assertTrue(self.coloured(SOMALILAND, 'SOL'))
        if way == 'with SOM':
            self.with_state(SOMALILAND, 'SOM', 'ETH')
            self.one_path(SOMALILAND, S_SOMALIA)
            self.assertEqual(self.areas['SOL']['parents'], ['SOM'])
        else:
            self.assertFalse(self.coloured(SOMALILAND, 'SOM'))
            self.two_paths(SOMALILAND, S_SOMALIA)
            self.assertEqual(self.areas['SOL']['level'], 'country')
        self.assertEqual(map_rule.pick_frame(['SOL', 'DJI'])['id'], 'pair-DJI-SOL')

    def test_case_kosovo(self):
        way = self.way('kosovo', 'with SRB', NE)
        self.assertTrue(self.coloured(KOSOVO, 'KOS'))
        if way == 'with SRB':
            self.with_state(KOSOVO, 'SRB', 'ALB')
            self.one_path(KOSOVO, C_SERBIA)
            self.assertEqual(self.areas['KOS']['parents'], ['SRB'])
            self.assertEqual(map_rule.pick_frame(['KOS', 'SRB'])['id'], 'SRB')
        else:
            self.assertFalse(self.coloured(KOSOVO, 'SRB'))
            self.two_paths(KOSOVO, C_SERBIA)
            self.assertEqual(self.areas['KOS']['level'], 'country')
        self.assertEqual(map_rule.pick_frame(['KOS', 'ALB'])['id'], 'pair-ALB-KOS')        # a list that names it and a neighbour keeps its picture

    def test_case_chagos(self):
        way = self.way('chagos', 'with MUS', NE)
        self.assertEqual(self.areas['IOT']['leaves'], ['a-IOT'])
        self.assertFalse(self.paints('GBR', 'a-IOT'))
        if way == 'with MUS':
            self.assertTrue(self.paints('MUS', 'a-IOT'))
            self.assertEqual(self.areas['IOT']['name'], 'Chagos Archipelago')
            self.assertEqual(self.areas['IOT']['parents'][0], 'MUS')
            self.assertEqual(self.areas['MUS']['extent'], self.areas['su-MUS']['extent'])   # the frame of Mauritius stays on Mauritius
            self.assertIn('sub-eastern-africa', self.areas['MUS']['parents'])                # and Mauritius stays filed where it was
            self.assertTrue(self.paints('sub-eastern-africa', 'a-IOT'))                      # the islands go where Mauritius goes
        else:
            self.assertFalse(self.paints('MUS', 'a-IOT'))
            self.assertEqual(self.areas['IOT']['name'], 'British Indian Ocean Territory')
            self.assertEqual(self.areas['IOT']['level'], 'country')
            self.assertFalse(self.paints('sub-eastern-africa', 'a-IOT'))
        self.assertIn('sub-eastern-africa', self.areas['MUS']['parents'])

    def test_case_jammu_and_kashmir(self):
        way = self.way('jammu-and-kashmir', OWN, NE)
        if way == OWN:
            for pt in (JK_INDIAN_SIDE, JK_LADAKH, JK_PAKISTANI_SIDE, SIACHEN):
                self.apart(pt, 'KAS', 'IND', 'su-INX', 'PAK', 'CHN', 'IN-region-north')
            self.one_path(JK_INDIAN_SIDE, JK_PAKISTANI_SIDE)
            self.one_path(JK_INDIAN_SIDE, SIACHEN)
            self.two_paths(JK_INDIAN_SIDE, C_INDIA)
            self.two_paths(JK_PAKISTANI_SIDE, C_PAKISTAN)
            self.assertEqual(self.areas['KAS']['name'], 'Jammu and Kashmir')
            self.assertEqual(self.areas['IN-JK']['parents'], ['KAS'])
            self.assertEqual(self.areas['IN-LA']['parents'], ['KAS'])
            self.assertTrue(self.coloured(JK_INDIAN_SIDE, 'IN-JK'))        # a list can still name the unit
            self.assertTrue(self.coloured(JK_LADAKH, 'IN-LA'))
            self.assertFalse(self.coloured(JK_PAKISTANI_SIDE, 'IN-JK'))
        else:
            self.with_state(JK_INDIAN_SIDE, 'IND', 'PAK', 'KAS')
            self.with_state(JK_PAKISTANI_SIDE, 'PAK', 'IND', 'KAS')
            self.two_paths(JK_INDIAN_SIDE, JK_PAKISTANI_SIDE)
            self.one_path(JK_INDIAN_SIDE, C_INDIA)
            self.assertEqual(self.areas['KAS']['name'], 'Siachen Glacier')
            self.assertEqual(self.areas['IN-JK']['parents'][0], 'IND')

    def test_case_western_sahara(self):
        way = self.way('western-sahara', OWN, NE)
        if way == OWN:
            self.apart(WS_WEST, 'SAH', 'MAR')
            self.apart(WS_EAST, 'SAH', 'MAR')
            self.one_path(WS_WEST, WS_EAST)
            self.two_paths(WS_WEST, C_MOROCCO)
        else:
            self.with_state(WS_WEST, 'MAR', 'SAH')
            self.one_path(WS_WEST, C_MOROCCO)
            self.two_paths(WS_WEST, WS_EAST)
        self.assertEqual(self.areas['SAH']['name'], 'Western Sahara')

    def test_case_aksai_chin(self):
        way = self.way('aksai-chin', OWN, NE)
        if way == OWN:
            for pt in (AKSAI_IN_XINJIANG, AKSAI_IN_XIZANG):
                self.apart(pt, 'B07', 'CHN', 'su-CHI', 'CN-XJ', 'CN-XZ', 'CN-region-northwest-china', 'CN-region-southwest-china', 'IND', 'KAS')
            self.one_path(AKSAI_IN_XINJIANG, AKSAI_IN_XIZANG)
            self.two_paths(AKSAI_IN_XINJIANG, C_CHINA)
            self.two_paths(AKSAI_IN_XINJIANG, JK_LADAKH)
        else:
            self.no_area('B07')
            self.with_state(AKSAI_IN_XINJIANG, 'CHN', 'IND')
            self.assertTrue(self.coloured(AKSAI_IN_XINJIANG, 'CN-XJ'))
            self.assertTrue(self.coloured(AKSAI_IN_XIZANG, 'CN-XZ'))
            self.one_path(AKSAI_IN_XINJIANG, C_CHINA)

    def test_case_arunachal_pradesh(self):
        way = self.way('arunachal-pradesh', OWN, NE)
        self.assertTrue(self.coloured(ARUNACHAL_CELL, 'IN-AR'))            # a list can name the Indian state either way
        self.assertTrue(self.coloured(ARUNACHAL_OUTSIDE_CELL, 'IN-AR'))
        for area in ('IND', 'su-INX', 'sub-southern-asia', 'con-asia', 'world'):   # the state's land outside the cell is India's
            self.assertTrue(self.coloured(ARUNACHAL_OUTSIDE_CELL, area), area)
        if way == OWN:
            self.apart(ARUNACHAL_CELL, 'B00', 'IND', 'su-INX', 'CHN', 'IN-region-northeast')
            self.two_paths(ARUNACHAL_CELL, ASSAM)
            self.two_paths(ARUNACHAL_CELL, ARUNACHAL_OUTSIDE_CELL)
            self.one_path(ARUNACHAL_OUTSIDE_CELL, ASSAM)
            self.assertEqual(self.areas['IN-AR']['parents'], ['B00'])
        else:
            self.no_area('B00')
            self.with_state(ARUNACHAL_CELL, 'IND', 'CHN')
            self.one_path(ARUNACHAL_CELL, ASSAM)
            self.assertEqual(self.areas['IN-AR']['parents'][0], 'IND')

    def test_case_abyei(self):
        way = self.way('abyei', OWN, NE, 'with SDS')
        if way == OWN:
            self.apart(ABYEI, 'B13', 'SDN', 'SDS')
            self.two_paths(ABYEI, C_SUDAN)
            self.two_paths(ABYEI, C_SOUTH_SUDAN)
        elif way == NE:
            self.no_area('B13')
            self.with_state(ABYEI, 'SDN', 'SDS')
            self.one_path(ABYEI, C_SUDAN)
        else:
            self.no_area('B13')
            self.with_state(ABYEI, 'SDS', 'SDN')
            self.one_path(ABYEI, C_SOUTH_SUDAN)

    def test_case_ilemi_triangle(self):
        way = self.way('ilemi-triangle', OWN, NE, 'with SDS')
        if way == OWN:
            self.apart(ILEMI, 'B17', 'KEN', 'SDS', 'ETH')
            self.two_paths(ILEMI, C_KENYA)
            self.two_paths(ILEMI, C_SOUTH_SUDAN)
        elif way == NE:
            self.no_area('B17')
            self.with_state(ILEMI, 'KEN', 'SDS')
            self.one_path(ILEMI, C_KENYA)
        else:
            self.no_area('B17')
            self.with_state(ILEMI, 'SDS', 'KEN')
            self.one_path(ILEMI, C_SOUTH_SUDAN)

    def test_case_falkland_islands(self):
        way = self.way('falkland-islands', OWN, NE)
        self.assertEqual(self.areas['FLK']['level'], 'country')
        self.assertEqual(self.areas['FLK']['leaves'], ['a-FLK'])
        for state in ('ARG', 'GBR'):
            self.assertFalse(self.paints(state, 'a-FLK'), state)
        self.assertEqual(self.areas['FLK']['name'], 'Falkland Islands (Malvinas)' if way == OWN else 'Falkland Islands')

    def test_case_palestine(self):
        way = self.way('palestine', OWN, NE)
        self.assertEqual(self.areas['PSX']['level'], 'country')
        for leaf in self.areas['PSX']['leaves']:
            self.assertFalse(self.paints('ISR', leaf), leaf)
        self.two_paths((35.233, 31.591), C_ISRAEL)
        self.assertEqual(self.areas['PSX']['name'], 'State of Palestine' if way == OWN else 'Palestine')

    def test_case_taiwan(self):
        way = self.way('taiwan', NE, 'with CHN')
        self.assertTrue(self.coloured(TAIWAN, 'TWN'))
        if way == NE:
            self.assertEqual(self.areas['TWN']['level'], 'country')
            self.assertFalse(self.coloured(TAIWAN, 'CHN'))
        else:
            self.assertEqual(self.areas['TWN']['parents'], ['CHN'])
            self.assertTrue(self.coloured(TAIWAN, 'CHN'))

    def test_case_mayotte(self):
        way = self.way('mayotte', NE, 'with COM')
        leaf = self.areas['su-MYT']['leaves']
        self.assertEqual(len(leaf), 1)
        if way == NE:
            self.assertTrue(self.paints('FRA', leaf[0]))
            self.assertFalse(self.paints('COM', leaf[0]))
            self.assertEqual(self.areas['su-MYT']['parents'][0], 'FRA')
        else:
            self.assertTrue(self.paints('COM', leaf[0]))
            self.assertFalse(self.paints('FRA', leaf[0]))
            self.assertEqual(self.areas['su-MYT']['parents'][0], 'COM')

    def test_case_golan_heights(self):
        way = self.way('golan-heights', NE, 'with SYR')
        if way == NE:
            self.with_state(GOLAN, 'ISR', 'SYR')
            self.one_path(GOLAN, C_ISRAEL)
        else:
            self.with_state(GOLAN, 'SYR', 'ISR')
            self.one_path(GOLAN, C_SYRIA)

    def test_case_kuril_islands(self):
        way = self.way('kuril-islands', NE, 'with JPN')
        if way == NE:
            self.with_state(KURILS, 'RUS', 'JPN')
            self.assertTrue(self.coloured(KURILS, 'RU-SAK'))
        else:
            self.with_state(KURILS, 'JPN', 'RUS', 'RU-SAK')
            self.assertEqual(self.land(KURILS), self.land(HOKKAIDO))      # islands: joined to the nearest part of Japan

    def test_case_shaksgam_valley(self):
        way = self.way('shaksgam-valley', NE, OWN)
        if way == NE:
            self.no_area('B06')
            self.with_state(SHAKSGAM, 'CHN', 'PAK', 'KAS')
            self.one_path(SHAKSGAM, C_CHINA)
        else:
            self.apart(SHAKSGAM, 'B06', 'CHN', 'CN-XJ', 'KAS', 'PAK')

    def test_case_courantyne_headwaters(self):
        way = self.way('courantyne-headwaters', NE, 'with SUR')
        if way == NE:
            self.with_state(COURANTYNE, 'GUY', 'SUR')
            self.one_path(COURANTYNE, C_GUYANA)
        else:
            self.with_state(COURANTYNE, 'SUR', 'GUY')
            self.one_path(COURANTYNE, C_SURINAME)

    def test_case_lawa_headwaters(self):
        way = self.way('lawa-headwaters', NE, 'with SUR')
        if way == NE:
            self.with_state(LAWA, 'FRA', 'SUR')
            self.one_path(LAWA, C_FRENCH_GUIANA)
        else:
            self.with_state(LAWA, 'SUR', 'FRA')
            self.one_path(LAWA, C_SURINAME)

    def inside_a_state(self, case, pt, state, code, elsewhere):
        way = self.way(case, NE, OWN)
        if way == NE:
            self.no_area(code)
            self.with_state(pt, state)
            self.one_path(pt, elsewhere)
        else:
            self.apart(pt, code, state)
            self.two_paths(pt, elsewhere)

    def test_case_abkhazia(self):
        self.inside_a_state('abkhazia', ABKHAZIA, 'GEO', 'B35', C_GEORGIA)

    def test_case_south_ossetia(self):
        self.inside_a_state('south-ossetia', S_OSSETIA, 'GEO', 'B37', C_GEORGIA)

    def test_case_transnistria(self):
        self.inside_a_state('transnistria', TRANSNISTRIA, 'MDA', 'B36', C_MOLDOVA)

    def test_case_nagorno_karabakh(self):
        self.inside_a_state('nagorno-karabakh', KARABAKH, 'AZE', 'B38', C_AZERBAIJAN)

    def test_case_donetsk(self):
        self.inside_a_state('donetsk', DONETSK, 'UKR', 'C02', KYIV)

    def test_case_luhansk(self):
        self.inside_a_state('luhansk', LUHANSK, 'UKR', 'C03', KYIV)

    def test_case_north_borneo(self):
        self.inside_a_state('north-borneo', N_BORNEO, 'MYS', 'C04', SARAWAK)

    def test_case_junagadh(self):
        self.inside_a_state('junagadh', JUNAGADH, 'IND', 'C01', E_GUJARAT)
        if self.cases['junagadh']['choice'] == NE:
            self.assertTrue(self.coloured(JUNAGADH, 'IN-GJ'))
        else:
            self.assertFalse(self.coloured(JUNAGADH, 'IN-GJ'))

    def test_case_essequibo(self):
        self.way('essequibo', NE)
        self.with_state(ESSEQUIBO, 'GUY', 'VEN')
        self.one_path(ESSEQUIBO, C_GUYANA)
        self.two_paths(ESSEQUIBO, C_VENEZUELA)

    def test_case_belize(self):
        self.way('belize', NE)
        self.with_state(BELIZE_PIECE, 'BLZ', 'GTM')
        self.assertEqual(self.land(BELIZE_PIECE), 'a-BLZ')
        self.two_paths(BELIZE_PIECE, C_GUATEMALA)

    def test_case_israel(self):
        self.way('israel', NE)
        self.has_area('ISR')
        self.assertEqual(self.areas['ISR']['level'], 'country')
        self.with_state(ISRAEL_PIECE, 'ISR', 'PSX', 'EGY', 'JOR')
        self.assertEqual(self.land(ISRAEL_PIECE), 'a-ISR')

    def test_case_baykonur(self):
        self.way('baykonur', NE)
        self.with_state(BAYKONUR, 'KAZ', 'RUS')
        self.assertEqual(self.land(BAYKONUR), 'a-KAZ')
        self.one_path(BAYKONUR, KAZAKHSTAN)

    def test_case_bhutan_and_china(self):
        # neither piece is an area, and the edge between the two states runs through both
        self.way('bhutan-and-china', NE)
        for code in ('B75', 'B76'):
            self.no_area(code)
        for in_bhutan, in_china in ((BHUTAN_NW_IN_BHUTAN, BHUTAN_NW_IN_CHINA), (CHUMBI_IN_BHUTAN, CHUMBI_IN_CHINA)):
            self.with_state(in_bhutan, 'BTN', 'CHN')
            self.one_path(in_bhutan, C_BHUTAN)
            self.with_state(in_china, 'CHN', 'BTN')
            self.one_path(in_china, C_CHINA)
            self.two_paths(in_bhutan, in_china)

    def test_case_guantanamo_bay(self):
        # no area of its own: where the piece lies on the 1:50m shape of Cuba it is Cuba's land; the rest of it is water
        self.way('guantanamo-bay', NE)
        for code in ('B50', 'USG'):
            self.no_area(code)
        self.with_state(GUANTANAMO_ON_CUBA, 'CUB', 'USA', 'JAM', 'HTI')
        self.assertEqual(self.land(GUANTANAMO_ON_CUBA), 'a-CUB')
        self.one_path(GUANTANAMO_ON_CUBA, C_CUBA)
        self.assertEqual([i for i in self.layer if i != map_build.COAST_ID and self.holds(i, GUANTANAMO_IN_THE_BAY)], [],
                         'the point in the bay lies on land')

    def test_case_southern_patagonian_ice_field(self):
        self.way('southern-patagonian-ice-field', NE)
        self.with_state(ICE_FIELD, 'ARG', 'CHL')
        self.one_path(ICE_FIELD, C_ARGENTINA)
        self.two_paths(ICE_FIELD, C_CHILE)

    def test_case_small_pieces(self):
        # three of the twelve are asked for by a point; the others are smaller than the base's simplification can hold apart
        self.way('small-pieces', NE)
        self.with_state(OLIVENZA, 'ESP', 'PRT')
        self.one_path(OLIVENZA, C_SPAIN)
        self.two_paths(OLIVENZA, C_PORTUGAL)
        self.with_state(ARTIGAS, 'BRA', 'URY')
        self.one_path(ARTIGAS, C_BRAZIL)
        self.two_paths(ARTIGAS, C_URUGUAY)
        self.with_state(OM_PARVAT, 'IND', 'NPL')
        self.two_paths(OM_PARVAT, C_NEPAL)

    def test_case_small_valleys_india_china(self):
        self.way('small-valleys-india-china', NE)
        for code in ('B01', 'B02', 'B03', 'B04'):
            self.no_area(code)
        self.assertEqual(self.land(DEMCHOK), 'a-CHN')
        for pt in (TIRPANI, BARA_HOTII, SAMDU):
            self.assertEqual(self.land(pt), 'a-IND')

    def test_case_halayib_and_bir_tawil(self):
        self.way('halayib-and-bir-tawil', NE)
        self.assertEqual(self.land(HALAYIB), 'a-EGY')
        self.assertEqual(self.land(BIR_TAWIL), 'a-SDN')
        self.one_path(HALAYIB, C_EGYPT)
        self.one_path(BIR_TAWIL, C_SUDAN)

    def two_states_that_meet(self, case, a, area_a, b, area_b):
        """Two countries, each filled as far as the edge between them; and that edge is no line of the map."""
        self.way(case, NE)
        self.two_paths(a, b)
        self.assertTrue(self.coloured(a, area_a))
        self.assertTrue(self.coloured(b, area_b))
        self.assertEqual(self.areas[area_a]['level'], 'country')
        self.assertEqual(self.areas[area_b]['level'], 'country')
        self.assertFalse(self.coloured(a, area_b))
        self.assertFalse(self.coloured(b, area_a))
        # the two paths share an edge, and no path of the coast (the one line of the map) has a piece of it
        shared = self.edges(self.land(a)) & self.edges(self.land(b))
        self.assertTrue(shared, '%s and %s share no edge' % (area_a, area_b))
        drawn = set()
        for i, layer in self.layer.items():
            if layer == 'coast':
                drawn |= self.edges(i)
        self.assertEqual(len(shared & drawn), 0, 'a line is drawn between %s and %s' % (area_a, area_b))
        with open(os.path.join(self.dir, 'base.svg'), encoding='utf-8') as f:
            text = f.read()
        self.assertNotIn('dasharray', text)
        self.assertEqual(text.count('<style>'), 1)

    def edges(self, path_id):
        out = set()
        for r in self.rings[path_id]:
            for k in range(len(r)):
                p, q = r[k], r[(k + 1) % len(r)]
                if p != q:
                    out.add((p, q) if p < q else (q, p))
        return out

    def test_case_sudan_and_south_sudan(self):
        self.two_states_that_meet('sudan-and-south-sudan', C_SUDAN, 'SDN', C_SOUTH_SUDAN, 'SDS')

    def test_case_korea(self):
        self.two_states_that_meet('korea', N_KOREA, 'PRK', S_KOREA, 'KOR')

    def test_case_ethiopia_and_somalia(self):
        self.two_states_that_meet('ethiopia-and-somalia', C_ETHIOPIA, 'ETH', S_SOMALIA, 'SOM')

    def test_case_south_georgia(self):
        self.way('south-georgia', NE)
        self.has_area('SGS')
        self.assertEqual(self.areas['SGS']['level'], 'country')
        self.assertEqual([p for p in self.areas['SGS']['parents'] if not p.startswith(('con-', 'sub-', 'un-'))], [])
        for leaf in self.areas['SGS']['leaves']:
            for state in ('ARG', 'GBR'):
                self.assertFalse(self.paints(state, leaf), state)

    def test_case_antarctica(self):
        self.way('antarctica', NE)
        self.has_area('ATA')
        self.assertEqual(self.areas['ATA']['level'], 'country')
        self.assertTrue(self.coloured(ANTARCTICA_A, 'con-antarctica'))
        self.one_path(ANTARCTICA_A, ANTARCTICA_B)                       # no claim is an area on the mainland
        self.assertTrue(self.coloured(ANTARCTICA_A, 'ATA'))
        states = [i for i, a in self.areas.items() if a['level'] == 'country' and i != 'ATA']
        self.assertGreater(len(states), 200)
        for state in states:
            self.assertFalse(self.coloured(ANTARCTICA_A, state), state)

    # ---- the groupings

    def group_way(self, group, *known):
        ways = {g['group']: g['choice'] for g in self.doc['groups']}
        self.assertIn(group, ways, 'borders.json has no grouping %s' % group)
        self.assertIn(ways[group], known, 'the test of %s does not know the way %r' % (group, ways[group]))
        return ways[group]

    def test_group_russia_in_asia(self):
        way = self.group_way('russia-in-asia', 'no sub-region', NE)
        self.assertTrue(self.coloured(SIBERIA, 'su-RUA'))
        self.assertTrue(self.coloured(SIBERIA, 'con-asia'))
        self.assertTrue(self.coloured(KAZAKHSTAN, 'sub-central-asia'))
        width = map_rule.frames()['sub-central-asia']['box'][2]          # in tenths of a degree of longitude
        if way == 'no sub-region':
            self.assertEqual(self.areas['sub-central-asia']['members'], ['KAZ', 'KGZ', 'TJK', 'TKM', 'UZB'])
            self.assertEqual(self.areas['su-RUA']['parents'], ['RUS', 'con-asia'])
            self.assertFalse(self.coloured(SIBERIA, 'sub-central-asia'))
            self.assertLess(width, 700)                              # the frame of Central Asia is cut for the five
        else:
            self.assertIn('su-RUA', self.areas['sub-central-asia']['members'])
            self.assertTrue(self.coloured(SIBERIA, 'sub-central-asia'))
            self.assertGreater(width, 1000)

    def test_group_chatham_islands(self):
        way = self.group_way('chatham-islands', NE, 'with the rest of New Zealand')
        self.assertEqual(self.areas['su-NZC']['parents'][0], 'NZL')
        if way == NE:
            self.assertIn('su-NZC', self.areas['sub-melanesia']['members'])
            self.assertIn('sub-melanesia', self.areas['su-NZC']['parents'])
        else:
            self.assertNotIn('su-NZC', self.areas['sub-melanesia']['members'])
            self.assertIn('su-NZC', self.areas['sub-australia-and-new-zealand']['members'])
            self.assertIn('sub-australia-and-new-zealand', self.areas['su-NZC']['parents'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
