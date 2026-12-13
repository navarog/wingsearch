#!/usr/bin/env python3
"""test_map.py: the base, the areas, the frames and the rule that picks a frame.

    python3 -I test_map.py                         all green
    python3 -I map_red_run.py <out file>           the same tests on changed copies of the rule (a wrong rule,
                                                   and the rule as it stood before the second reading): red

Standard library only. Reads the three files that map_build.py wrote.
"""
import hashlib
import json
import math
import os
import re
import sys
import unittest
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import map_build  # noqa: E402
import map_rule   # noqa: E402

SVG = '{http://www.w3.org/2000/svg}'
SAMPLES = {
    'Falco peregrinus': {'bird': 'Falco peregrinus', 'fills': [{'area': 'world', 'kind': 'lives', 'words': 'cosmopolitan'}]},
    'Melanerpes formicivorus': {'bird': 'Melanerpes formicivorus', 'fills': [
        {'area': a, 'kind': 'all-year', 'words': w} for a, w in (
            ('US-TX', 'W. Texas'), ('US-NM', 'New Mexico'), ('US-AZ', 'Arizona'), ('US-CA', 'California'),
            ('US-OR', 'southern Oregon'), ('MEX', 'S. into Mexico'), ('MX-BCN', 'northern Lower California'))]},
    'Anarhynchus frontalis': {'bird': 'Anarhynchus frontalis', 'fills': [
        {'area': 'NZL', 'kind': 'lives', 'words': 'New Zealand'}, {'area': 'NZ-CAN', 'kind': 'breeds', 'words': 'the Plains of Canterbury'}]},
}


def fills(ids, kind='lives'):
    return {'bird': 'test', 'fills': [{'area': i, 'kind': kind, 'words': i} for i in ids]}


def block_hash(svg):
    a, b = svg.index('<!--base-->'), svg.index('<!--/base-->')
    return hashlib.sha256(svg[a:b].encode('utf-8')).hexdigest()


def points(d):
    """The points of a path of base.svg (an absolute start, then steps), in tenths of a unit."""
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


class TheBase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = map_rule.map_dir()
        with open(os.path.join(cls.dir, 'base.svg'), encoding='utf-8') as f:
            cls.text = f.read()
        cls.root = ET.fromstring(cls.text)
        cls.paths = {p.get('id'): p.get('d') for p in cls.root.iter(SVG + 'path')}
        with open(os.path.join(cls.dir, 'areas.json'), encoding='utf-8') as f:
            cls.meta = json.load(f)
        cls.areas = cls.meta['areas']
        cls.frames = map_rule.frames()

    def test_the_base_is_well_formed_and_every_id_stands_once(self):
        ids = [p.get('id') for p in self.root.iter(SVG + 'path')]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreater(len(ids), 600)
        for i in ids:
            self.assertRegex(i, r'^a-[A-Za-z0-9-]+$')

    def test_every_leaf_of_every_area_is_a_path_of_the_base(self):
        for aid, a in self.areas.items():
            self.assertTrue(a['leaves'], aid)
            for leaf in a['leaves']:
                self.assertIn(leaf, self.paths, '%s names %s' % (aid, leaf))

    def test_every_path_belongs_to_an_area(self):
        used = {leaf for a in self.areas.values() for leaf in a['leaves']}
        self.assertEqual(sorted(set(self.paths) - used), [])

    def test_every_area_has_a_name_a_level_an_extent_and_known_parents(self):
        for aid, a in self.areas.items():
            self.assertTrue(a['name'], aid)
            self.assertIn(a['level'], self.meta['levels'], aid)
            self.assertEqual(len(a['extent']), 4, aid)
            self.assertLessEqual(a['extent'][0], a['extent'][2], aid)
            for p in a['parents']:
                self.assertIn(p, self.areas, aid)

    def test_the_shared_block_carries_no_colour_and_no_style(self):
        block = map_rule.base_block()
        self.assertNotIn('<style', block)
        self.assertIsNone(re.search(r'#[0-9a-fA-F]{3,6}\b|rgb\(|fill=|stroke=', block))

    def test_the_inputs_are_named_with_their_hashes(self):
        self.assertEqual(len(self.meta['sources']), 4)
        for s in self.meta['sources']:
            self.assertRegex(s['sha256'], r'^[0-9a-f]{64}$')
            self.assertTrue(s['address'].startswith('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/'))

    def test_the_projection_is_the_one_the_notes_give(self):
        self.assertAlmostEqual(map_build.project(11, 0)[0], 0.0)
        self.assertAlmostEqual(map_build.project(11, 0)[1], 0.0)
        self.assertAlmostEqual(map_build.project(-169, 0)[0], -1800.0)
        self.assertAlmostEqual(map_build.project(190.9, 0)[0], 1799.0, places=6)
        x, y = map_build.project(174.78, -41.29)                       # Wellington
        self.assertAlmostEqual(x, 1637.8, places=6)
        self.assertAlmostEqual(y, 1800 / math.pi * 1.25 * math.log(math.tan(math.pi / 4 + 0.4 * math.radians(41.29))), places=6)
        self.assertAlmostEqual(map_build.y_of(45), -482.9, delta=0.1)   # worked by hand: 716.197 * ln(tan 63 deg)
        for lon, lat in ((174.78, -41.29), (-122.4, 37.8), (0, 51.5), (-169.5, 66), (179.9, -17)):
            x, y = map_build.project(lon, lat)
            self.assertAlmostEqual(map_build.lon_of(x), lon, places=6)
            self.assertAlmostEqual(map_build.lat_of(y), lat, places=6)

    def test_new_zealand_and_california_lie_where_they_should(self):
        for leaf, lon, lat in (('a-NZ-CAN', 171.5, -43.5), ('a-US-CA', -119.5, 37.0), ('a-MX-BCN', -115.0, 30.5), ('a-LKA', 80.7, 7.8)):
            x, y = map_build.project(lon, lat)
            rings = points(self.paths[leaf])
            xs = [p[0] / 10 for r in rings for p in r]
            ys = [p[1] / 10 for r in rings for p in r]
            self.assertTrue(min(xs) < x < max(xs) and min(ys) < y < max(ys), leaf)

    def test_no_line_is_left_on_the_180th_meridian_through_russia(self):
        seam = int(round((180 - map_build.LON0) * map_build.UNIT * 10))
        for leaf in ('a-RUS', 'a-RU-CHU'):
            for ring in points(self.paths[leaf]):
                n = len(ring)
                on = [i for i in range(n) if abs(ring[i][0] - seam) <= 1 and abs(ring[(i + 1) % n][0] - seam) <= 1]
                self.assertEqual(on, [], '%s still has an edge on the seam' % leaf)
        self.assertTrue(any('RUS' in n and 'joined' in n for n in self.meta['stitched']))

    def test_russia_reaches_past_the_180th_meridian_in_one_piece(self):
        xs = [p[0] / 10 for r in points(self.paths['a-RUS']) for p in r]
        self.assertGreater(max(xs), (180 - 11) * 10 + 50)       # Chukotka, east of the old seam
        self.assertLess(max(xs), 1800 + 5)

    def test_a_frame_holds_what_it_is_made_of(self):
        n = 0
        for fid, f in self.frames.items():
            of = f.get('of')
            if not of:
                continue
            for aid in ([of] if isinstance(of, str) else of):
                a = self.areas[aid]
                for m in a.get('members', []) + [aid]:
                    e = self.areas[m]['extent']
                    if aid == 'world' or e[2] - e[0] >= 3600:
                        continue
                    self.assertTrue(map_rule._holds(f['box'], e, tol=1.0), '%s does not hold %s' % (fid, m))
                    n += 1
        self.assertGreater(n, 1000)

    def test_frames_keep_their_shape_and_least_width(self):
        for fid, f in self.frames.items():
            x, y, w, h = f['box']
            self.assertGreaterEqual(w, 140.0 - 0.05, fid)
            self.assertLessEqual(w, 3600.0 + 0.05, fid)
            if not fid.startswith('world'):
                self.assertGreaterEqual(w / h, 1.0 - 0.01, fid)
                self.assertLessEqual(w / h, 2.0 + 0.01, fid)


class TheRule(unittest.TestCase):
    def same(self, a, b):
        fa, fb = map_rule.pick_frame(a), map_rule.pick_frame(b)
        self.assertEqual((fa['id'], fa['box']), (fb['id'], fb['box']), '%s and %s' % (a, b))

    def test_same_extent_same_frame(self):
        pairs = [
            (['US-CA', 'US-OR', 'US-AZ'], ['US-CA', 'US-OR', 'US-AZ', 'US-NV']),      # Nevada lies inside the box of the three
            (['NZL'], ['NZL', 'NZ-CAN']),                                              # a region inside its country
            (['MEX', 'US-TX'], ['MEX', 'US-TX', 'MX-COA']),
            (['con-europe'], ['con-europe', 'su-FXX', 'DEU']),
            (['US-AK', 'RUS'], ['US-AK', 'RUS', 'RU-KAM']),                            # across the cut
        ]
        for a, b in pairs:
            with self.subTest(a=a, b=b):
                self.assertEqual(map_rule.extent(a), map_rule.extent(b), 'the test needs two lists of the same extent')
                self.same(a, b)

    def test_the_order_of_the_list_does_not_matter(self):
        a = ['US-TX', 'US-NM', 'US-AZ', 'US-CA', 'US-OR', 'MEX', 'MX-BCN']
        self.same(a, list(reversed(a)))
        self.same(['US-AK', 'RUS'], ['RUS', 'US-AK'])

    def test_the_kind_does_not_matter(self):
        a = map_rule.render(fills(['US-AK', 'RUS'], 'breeds'), 'm')
        b = map_rule.render(fills(['US-AK', 'RUS'], 'winters'), 'm')
        box = lambda s: re.search(r'viewBox="([^"]+)"', s).group(1)
        self.assertEqual(box(a), box(b))

    def test_the_frame_is_one_of_the_fixed_list(self):
        fr = map_rule.frames()
        for ids in (['world'], ['NZL'], ['US-CA'], ['MLT'], ['con-asia', 'con-europe'], ['KIR'], ['FJI', 'TON'], ['BRA', 'ARG']):
            f = map_rule.pick_frame(ids)
            self.assertTrue(f['id'] in fr, '%s got a frame that is not in the list: %s' % (ids, f['id']))
            self.assertEqual(f['box'], fr[f['id']]['box'], ids)

    def test_the_three_birds_get_their_frames_and_render(self):
        want = {'Falco peregrinus': 'world', 'Melanerpes formicivorus': 'pair-MEX-su-USB', 'Anarhynchus frontalis': 'NZL'}
        for name, bird in SAMPLES.items():
            with self.subTest(bird=name):
                r = map_rule.resolved(bird)
                self.assertEqual(r['frame']['id'], want[name])
                svg = map_rule.render(bird, 'map1')
                root = ET.fromstring(svg)
                self.assertEqual(root.get('class'), 'rangemap')
                self.assertEqual(root.get('role'), 'img')
                self.assertTrue(root.get('aria-labelledby'))
                self.assertEqual(root.get('data-frame'), want[name])
                self.assertEqual(len(r['fills']), len(bird['fills']))
                for f in r['fills']:
                    self.assertTrue(f['name'] and f['leaves'])

    def test_the_base_is_the_same_bytes_in_every_map(self):
        hashes = {block_hash(map_rule.render(b, 'map1')) for b in SAMPLES.values()}
        self.assertEqual(len(hashes), 1)
        with open(os.path.join(map_rule.map_dir(), 'base.svg'), encoding='utf-8') as f:
            self.assertEqual(hashes.pop(), block_hash(f.read()))

    def test_a_bird_adds_little(self):
        for name, bird in SAMPLES.items():
            n = map_rule.per_bird_bytes(bird)
            self.assertLess(n['bird_file'], 1500, name)
            self.assertLess(n['markup_without_base'], 1500, name)

    def test_an_extent_across_the_180th_meridian_stays_in_one_frame(self):
        f = map_rule.pick_frame(['FJI'])                    # Fiji lies on both sides of it
        self.assertEqual(f['id'], 'FJI')
        self.assertGreater(f['lonlat']['west'], 0)
        self.assertLess(f['lonlat']['east'], 0)
        self.assertNotIn('<use', map_rule.render(fills(['FJI']), 'm'))    # the base holds the meridian: no second copy

    def test_an_extent_across_the_cut_gets_a_frame_and_the_second_copy(self):
        world = map_rule.frames()['world']['box']
        f = map_rule.pick_frame(['KIR'])                    # Kiribati lies on both sides of 169 W
        self.assertLess(f['box'][2], world[2])
        self.assertGreater(f['box'][0] + f['box'][2], 1800)
        self.assertIn('<use href="#m-b" x="3600"/>', map_rule.render(fills(['KIR']), 'm'))
        g = map_rule.pick_frame(['FJI', 'TON', 'WSM'])      # islands on both sides of the cut: their sub-region's frame, not the world
        self.assertEqual(g['id'], 'sub-polynesia')
        self.assertLess(g['box'][2], world[2])
        self.assertGreater(g['box'][0] + g['box'][2], 1800)
        self.assertIn('<use href="#m-b" x="3600"/>', map_rule.render(fills(['FJI', 'TON', 'WSM']), 'm'))
        k = map_rule.pick_frame(['US-AK', 'RU-KAM', 'RU-CHU'])   # round the Bering Strait nothing smaller than the world holds them: the world, turned
        self.assertEqual(k['id'], 'world-pacific')
        h = map_rule.pick_frame(['NZL', 'CHL'])             # nothing smaller holds both: the world, turned
        self.assertEqual(h['id'], 'world-pacific')
        self.assertIn('<use href="#m-b" x="3600"/>', map_rule.render(fills(['NZL', 'CHL']), 'm'))
        self.assertNotIn('<use', map_rule.render(fills(['NZL']), 'm'))

    def test_no_frame_of_two_regions_is_wider_than_half_the_way_round(self):
        a = map_rule.areas()
        for fid, f in map_rule.frames().items():
            if isinstance(f['of'], list) and a[f['of'][0]]['level'] in ('subregion', 'continent'):
                self.assertLessEqual(f['box'][2], 1800 + 1e-6, fid)
        self.assertEqual(map_rule.pick_frame(['ESP', 'JPN'])['id'], 'world')      # Spain with Japan: the world, not "Asia and Europe"
        self.assertEqual(map_rule.pick_frame(['ESP', 'MAR'])['name'], 'Northern Africa and Southern Europe')

    def test_an_area_too_small_to_see_gets_a_ring(self):
        ids = ['con-europe', 'MLT']
        f = map_rule.pick_frame(ids)
        self.assertEqual(f['id'], 'con-europe')
        marks = map_rule.markers(ids, f)
        self.assertEqual([m['area'] for m in marks], ['MLT'])
        self.assertIn('<circle class="mk winters"', map_rule.render(fills(ids, 'winters'), 'm'))
        self.assertEqual([m['area'] for m in map_rule.markers(['CYP'], map_rule.frames()['world'])], ['CYP'])
        self.assertEqual(map_rule.markers(['CYP'], map_rule.pick_frame(['CYP'])), [])   # in its own frame Cyprus is seen
        isles = map_rule.markers(['su-PAZ'], map_rule.frames()['world'])
        self.assertEqual([m['area'] for m in isles], ['su-PAZ'])    # the Azores: many islands, each too small

    def test_an_area_filled_alone_gets_the_frame_cut_for_it(self):
        fr, a = map_rule.frames(), map_rule.areas()
        n, with_their_land = 0, []
        for aid in sorted(a):
            if aid not in fr:                  # no frame is cut for it (the scattered islands of the "seven seas")
                continue
            f = map_rule.pick_frame([aid])
            if f.get('for_a_part_alone'):      # a small part of a country that stands apart, or an area inside one: drawn with its country
                with_their_land.append(aid)
                part = f['for_a_part_alone']
                self.assertEqual(f['of'][1], part)
                self.assertEqual(a[f['of'][0]]['level'], 'country')
                self.assertIn(f['of'][0], a[part]['parents'])
                self.assertTrue(aid == part or part in a[aid]['parents'] or a[aid]['parents'] == [f['of'][0]], '%s is no area of %s' % (aid, part))
                self.assertTrue(map_rule._holds(f['box'], a[aid]['extent']) and map_rule._holds(f['box'], a[f['of'][0]]['extent']), aid)
                self.assertLessEqual(a[part]['km2'], 0.05 * a[f['of'][0]]['km2'])
                continue
            self.assertEqual(f['box'], fr[aid]['box'], '%s (%s) is shown in the frame of %s' % (aid, a[aid]['name'], f['name']))
            if f['id'] != aid:                 # the same box under another id: two areas of one and the same extent
                self.assertEqual(f['cut_for'], [round(v, 1) for v in a[aid]['extent']], '%s got the frame %s' % (aid, f['id']))
                self.assertIsInstance(f['of'], str, '%s got a frame of two neighbours' % aid)
            n += 1
        self.assertGreater(n + len(with_their_land), 740)     # which areas are drawn with their country: tools/test_fourth.py holds the list

    def test_of_frames_of_one_size_the_nearest_is_taken(self):
        fr = map_rule.frames()
        for ids in (['NZ-BOP', 'NZ-WKO'], ['US-IL', 'US-IN'], ['GTM', 'BLZ', 'SLV'], ['MLT', 'TUN'], ['IN-TN', 'IN-KL', 'LKA']):
            ext = map_rule.extent(ids)
            got = map_rule.pick_frame(ids)
            mid = lambda b: (b[0] + b[2] / 2.0, b[1] + b[3] / 2.0)
            ex, ey = (ext[0] + ext[2]) / 2.0, (ext[1] + ext[3]) / 2.0
            far = lambda b: math.hypot(min(abs(mid(b)[0] - ex + k * 3600) for k in (-1, 0, 1)), mid(b)[1] - ey)
            size = lambda b: round(b[2] * b[3], 1)
            for fid, f in fr.items():
                if map_rule._holds(f['box'], ext):
                    self.assertGreaterEqual(size(f['box']), size(got['box']), '%s: %s is smaller than %s' % (ids, fid, got['id']))
                    if size(f['box']) == size(got['box']):
                        self.assertGreaterEqual(round(far(f['box']), 1), round(far(got['box']), 1),
                                                '%s: %s lies nearer than %s' % (ids, fid, got['id']))

    def test_no_frame_is_cut_for_the_seven_seas(self):
        for fid, f in map_rule.frames().items():
            self.assertNotIn('Seven seas', f['name'], fid)
        for ids in (['ESP', 'MAR'], ['MUS', 'SYC'], ['con-seven-seas-open-ocean']):
            self.assertNotIn('Seven seas', map_rule.pick_frame(ids)['name'], ids)
        self.assertEqual(map_rule.pick_frame(['ESP', 'MAR'])['name'], 'Northern Africa and Southern Europe')

    def test_a_frame_is_about_the_place_it_shows(self):
        # the middle of what is filled lies in what the frame was cut for, not in the margin added for its shape
        for ids in (['ESP', 'MAR'], ['US-AK', 'RUS'], ['GTM', 'BLZ'], ['FJI', 'TON'], ['BRA', 'ARG'], ['NOR', 'ZAF'], ['JPN', 'AUS'],
                    ['GBR', 'USA'], ['US-CA', 'US-OR', 'US-AZ'], ['NZ-BOP', 'NZ-CAN'], ['ISL', 'CAN']):
            ext, f = map_rule.extent(ids), map_rule.pick_frame(ids)
            c = f.get('cut_for')
            if c:
                ex, ey = (ext[0] + ext[2]) / 2.0, (ext[1] + ext[3]) / 2.0
                self.assertTrue(c[1] - 0.6 <= ey <= c[3] + 0.6 and any(c[0] - 0.6 <= ex + k * 3600 <= c[2] + 0.6 for k in (-1, 0, 1)),
                                '%s: the frame %s is cut for another place' % (ids, f['id']))
            else:
                self.assertTrue(f['id'].startswith('world'), ids)
        self.assertEqual(map_rule.pick_frame(['NZ-BOP', 'NZ-CAN'])['id'], 'NZL')
        self.assertEqual(map_rule.pick_frame(['US-CA', 'US-OR', 'US-AZ'])['id'], 'su-USB')

    def test_a_frame_is_named_only_when_its_name_is_true_of_what_is_filled(self):
        # the picture comes from the extent alone; the name is printed only when the areas the frame was cut for hold everything filled
        w = map_rule.frame_words
        self.assertEqual(w(['NZ-BOP', 'NZ-CAN']), 'New Zealand (164° E to 179° W, 34° S to 47° S)')
        self.assertTrue(w(['NZ-region-north-island', 'NZ-region-south-island', 'NZ-CAN', 'NZ-BOP']).startswith('New Zealand ('))
        self.assertTrue(w(['US-TX', 'US-NM', 'US-AZ', 'MEX', 'US-CA', 'US-OR', 'MX-BCN']).startswith('Mexico and United States (main part) ('))
        self.assertTrue(w(['world']).startswith('The world ('))
        self.assertTrue(w(['su-ESX', 'MAR']).startswith('Northern Africa and Southern Europe ('))
        f = map_rule.pick_frame(['ESP', 'MAR'])                 # Spain whole holds the Canary Islands, which “Southern Europe” does not:
        self.assertEqual(f['name'], 'Northern Africa and Southern Europe')        # the frame is the same, and its name is not printed
        self.assertFalse(map_rule.frame_is_true_to_its_name(['ESP', 'MAR'], f))
        self.assertRegex(w(['ESP', 'MAR']), r'^\d+° [EW] to \d+° [EW], \d+° [NS] to \d+° [NS]$')
        f = map_rule.pick_frame(['GBR', 'USA'])                 # the frame cut for the Americas holds them; the United Kingdom is not in the Americas
        self.assertFalse(map_rule.frame_is_true_to_its_name(['GBR', 'USA'], f))
        self.assertNotIn(f['name'], w(['GBR', 'USA']))
        self.assertRegex(w(['GBR', 'USA']), r'^\d+° [EW] to \d+° [EW], \d+° [NS] to \d+° [NS]$')
        f = map_rule.pick_frame(['USA', 'MEX'])                 # whatever it is cut for, "Caribbean" is not printed over Mexico
        self.assertNotIn('Caribbean', w(['USA', 'MEX']))
        for i in sorted(map_rule.areas()):                      # an area alone: its frame's name is true of it, or the frame is a world
            f = map_rule.pick_frame([i])
            self.assertTrue(map_rule.frame_is_true_to_its_name([i], f), i)

    def test_antarctica_is_in_the_picture(self):
        south = map_rule.areas()['ATA']['extent'][3]
        for ids in (['ATA'], ['con-antarctica'], ['ATA', 'CHL'], ['ATA', 'NOR'], ['world', 'ATA']):
            f = map_rule.pick_frame(ids)
            x, y, w, h = f['box']
            self.assertGreaterEqual(y + h + 0.6, south, '%s: the frame %s ends north of Antarctica' % (ids, f['id']))
            self.assertLessEqual(y - 0.6, map_rule.extent(ids)[1], '%s: the frame %s begins south of the north end' % (ids, f['id']))
        self.assertEqual(map_rule.pick_frame(['world'])['id'], 'world')     # the whole world without it stays the world

    def test_the_words_for_a_screen_reader_name_the_places_first_and_end_cleanly(self):
        bird = {'bird': 't', 'fills': [{'area': 'NZL', 'kind': 'lives', 'words': 'New Zealand'}],
                'not_drawn': [{'words': 'universally but irregularly distributed in N. Am.', 'why': 'x'}]}
        t = map_rule.text_alternative(bird)
        self.assertNotIn('..', t)
        self.assertTrue(t.startswith('Map. Lives: New Zealand.'), t)
        self.assertIn('The picture shows: New Zealand (164° E to 179° W, 34° S to 47° S).', t)

    def test_a_state_keeps_its_kind_inside_its_country(self):
        for order in (('MEX', 'MX-BCN'), ('MX-BCN', 'MEX')):
            bird = {'bird': 't', 'fills': [{'area': a, 'kind': 'breeds' if a == 'MX-BCN' else 'all-year'} for a in order]}
            plan = map_rule.paint_plan(bird['fills'])
            self.assertEqual(plan['a-MX-BCN'][0], 'breeds', order)
            self.assertEqual(plan['a-MEX'][0], 'all-year', order)

    def test_a_country_keeps_its_kind_inside_its_continent(self):
        for order in (('con-north-america', 'USA'), ('USA', 'con-north-america')):
            bird = {'bird': 't', 'fills': [{'area': a, 'kind': 'breeds' if a == 'USA' else 'lives'} for a in order]}
            plan = map_rule.paint_plan(bird['fills'])
            self.assertEqual(plan['a-USA'][0], 'breeds', order)
            self.assertNotIn('a-US-TX', plan, order)                # nothing of the continent's fill lies over it
            self.assertEqual(plan['a-CAN'][0], 'lives', order)

    def test_a_phrase_that_maps_to_no_area_cannot_be_drawn(self):
        with self.assertRaises(KeyError):
            map_rule.pick_frame(['Turkestan'])
        with self.assertRaises(KeyError):
            map_rule.render(fills(['the-arctic']), 'm')
        with self.assertRaises(ValueError):
            map_rule.render({'bird': 't', 'fills': [{'area': 'NZL', 'kind': 'summers'}]}, 'm')


if __name__ == '__main__':
    unittest.main(verbosity=2)
