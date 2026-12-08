#!/usr/bin/env python3
"""red_run.py: shows every test of test_sightings.py red, each with a fault planted for it.

    BIRD_MAP_DIR=<the folder with base.svg, areas.json, frames.json> python3 -I red_run.py [-o TEST-RED.txt] [-j 3]

For each fault: the tool is copied into a folder of its own, one piece of its text is changed (the fault), and
the fault's one test is run there. The test must fail. Every test has a fault of its own; some have several.
Then, to end, the whole of the tests is run on an unchanged copy and must pass. The tool's own files are never
changed.

A test without a fault, a test that stays green under a fault of its, or a fault whose text is no longer in the
tool, ends the run with 1.

Standard library only. No request.
"""
import argparse
import concurrent.futures
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from sightings_land import map_dir  # noqa: E402

# (the test, the file, the text as it stands, the text with the fault, what the fault is)
FAULTS = (
    ('TheProjection.test_it_is_the_formula_of_areas_json', 'sightings_grid.py',
     'math.pi / 4.0 + 0.4 * math.radians(lat)', 'math.pi / 4.0 + 0.5 * math.radians(lat)',
     'the y of Mercator in place of Miller\'s'),
    ('TheProjection.test_it_puts_every_frame_where_frames_json_has_it', 'sightings_grid.py',
     'return ((lon - self.central + 180.0) % 360.0 - 180.0) * self.units', 'return ((lon + 180.0) % 360.0 - 180.0) * self.units',
     'Greenwich in the middle of the map, not 11 degrees east'),
    ('TheProjection.test_a_squares_middle', 'sightings_grid.py',
     'self.y(lat_cell * SQUARE + SQUARE / 2.0)', 'self.y(lat_cell * SQUARE)',
     'the square\'s southern edge in place of its middle'),

    ('TheHexagons.test_a_square_falls_into_the_same_hexagon_every_time', 'sightings_rule.py',
     'h = table.get((lat_cell, lon_cell))', 'h = table.get((lon_cell, lat_cell))',
     'the table of squares is asked with the two numbers the wrong way round, so the answer goes by what came before'),
    ('TheHexagons.test_a_squares_middle_lies_in_its_hexagon', 'sightings_grid.py',
     'if dq > dr and dq > ds:', 'if dq > dr and dq < ds:',
     'the rounding to a hexagon is mended in the wrong direction'),
    ('TheHexagons.test_no_middle_lies_on_the_edge_between_two_columns', 'sightings_grid.py',
     'LADDER = (10, 20, 30, 40, 60, 80)', 'LADDER = (10, 15, 30, 40, 60, 80)',
     'a width of one and a half degrees'),
    ('TheHexagons.test_the_six_neighbours_share_a_side_also_across_the_cut', 'sightings_grid.py',
     'return [self.wrapped(c + dc, r + dr) for dc, dr in', 'return [(c + dc, r + dr) for dc, dr in',
     'a neighbour across the cut gets a second name'),
    ('TheHexagons.test_no_hexagon_stays_empty_in_a_region_where_every_square_has_records', 'sightings_grid.py',
     'return (a + SQRT3 * projection.square_height(lat)) / 2.0', 'return (a + projection.square_height(lat)) / 2.0',
     'the least width is worked out for a square hexagon'),
    ('TheHexagons.test_the_size_goes_by_the_frame_alone', 'sightings_grid.py',
     'ACROSS_MOST = 45', 'ACROSS_MOST = 60',
     'sixty hexagons side by side: under 6 pixels each on a phone'),

    ('TheShade.test_the_steps', 'sightings_rule.py',
     'if records >= least:', 'if records > least:',
     'a hexagon with exactly 10 records stays in the step below'),
    ('TheShade.test_a_hexagon_is_drawn_in_the_shade_of_its_records', 'sightings_draw.py',
     "step = step_of(plan['drawn'][h][0])", "step = step_of(plan['drawn'][h][2])",
     'the shade goes by the number of squares, not of records'),
    ('TheShade.test_the_colours_are_one_hue_darker_for_more_and_stand_out_from_land_and_sea', 'sightings_rule.py',
     "SHADES = ('#967961',", "SHADES = ('#a89280',",
     'a lightest shade too near the colour of the land'),

    ('WhatIsNotDrawn.test_a_single_report_far_from_all_others_is_left_out', 'sightings_rule.py',
     'MIN_YEARS = 2', 'MIN_YEARS = 1',
     'one year is enough: every hexagon is drawn'),
    ('WhatIsNotDrawn.test_a_hexagon_beside_a_drawn_one_is_drawn', 'sightings_rule.py',
     '        edge = nxt\n    return ({h: v for h, v in found.items() if h in drawn}', '        edge = []\n    return ({h: v for h, v in found.items() if h in drawn}',
     'only the hexagons right beside a hexagon of two years are drawn, not the ones beside those'),
    ('WhatIsNotDrawn.test_touching_goes_across_the_cut', 'sightings_rule.py',
     'for nb in grid.neighbours(h):\n                if nb in found and nb not in drawn:',
     'for nb in [(h[0] + dc, h[1] + dr) for dc, dr in ((2, 0), (-2, 0), (1, 1), (-1, 1), (1, -1), (-1, -1))]:\n                if nb in found and nb not in drawn:',
     'the neighbours are counted without going round the map'),
    ('WhatIsNotDrawn.test_a_file_without_years_goes_by_records', 'sightings_rule.py',
     'return records >= MIN_RECORDS_WITHOUT_YEARS', 'return True',
     'without the column of years every hexagon is drawn'),
    ('WhatIsNotDrawn.test_a_stray_square_changes_neither_the_hexagons_nor_the_frame', 'sightings_rule.py',
     'frame, box = frame_of([grid.box(h) for h in drawn], land.frames)', 'frame, box = frame_of([grid.box(h) for h in found], land.frames)',
     'the frame is taken round the hexagons that are left out as well'),

    ('TheFrame.test_it_is_the_filled_maps_rule', 'sightings_rule.py',
     "if holds and f.get('cut_for') and not round_the_world:", "if False and holds and f.get('cut_for') and not round_the_world:",
     'a frame need not be about the place: the smallest that is wide enough is taken'),
    ('TheFrame.test_the_frame_holds_every_drawn_hexagon_and_the_width_fits_the_frame', 'sightings_rule.py',
     'if width >= size_for(frame, land.projection):', 'if True:',
     'the least width is taken whatever the frame'),
    ('TheFrame.test_two_birds_with_the_same_hexagons_get_the_same_frame', 'sightings_rule.py',
     'frame, box = frame_of([grid.box(h) for h in drawn], land.frames)',
     'frame, box = frame_of([grid.box(h) for h in drawn if drawn[h][0] >= 10] or [grid.box(h) for h in drawn], land.frames)',
     'the frame is taken round the hexagons with ten records or more: the counts enter the frame'),
    ('TheFrame.test_a_bird_of_several_continents_gets_a_frame_of_the_world', 'sightings_rule.py',
     'for ext in ways[1:]:', 'for ext in ():',
     'no second way to lay the hexagons out is tried'),
    ('TheFrame.test_the_box_is_the_narrowest_way_to_lay_the_hexagons_out_that_a_frame_holds', 'sightings_rule.py',
     'ways = sorted((round(max(', 'ways = list((round(max(',
     'the ways are tried from the west, not from the narrowest'),
    ('TheFrame.test_a_bird_on_both_shores_of_the_cut_is_drawn_in_one_piece', 'sightings_draw.py',
     "        for k in (-1, 0, 1):\n            if x1 + k * PERIOD > fx", "        for k in (0,):\n            if x1 + k * PERIOD > fx",
     'a hexagon is drawn only where the map has it first, not a turn on'),

    ('TheFallback.test_too_few_hexagons_or_too_few_records_give_no_map', 'sightings_rule.py',
     'MIN_HEXAGONS = 8', 'MIN_HEXAGONS = 7',
     'seven hexagons are enough'),
    ('TheFallback.test_the_made_up_bird_with_little_falls_back', 'sightings_rule.py',
     "if len(out['drawn']) < MIN_HEXAGONS:", 'if False:',
     'the number of hexagons is not asked'),

    ('TheReader.test_both_forms_of_the_file_give_the_same_squares', 'sightings_read.py',
     'far_lat, far_lon = q >= 2, q % 2 == 1\n', 'far_lat, far_lon = q % 2 == 1, q >= 2\n',
     'the letters B and C change places when a code is read'),
    ('TheReader.test_the_code_of_a_square', 'sightings_read.py',
     'lat0 = lat_deg if north else -lat_deg - 1', 'lat0 = lat_deg if north else -lat_deg',
     'south of the equator a code is read one degree too far north'),
    ('TheReader.test_it_reads_tolerantly', 'sightings_read.py',
     "name.decode('utf-8', 'replace') if isinstance(name, bytes) else name).lower()", "name.decode('utf-8', 'replace') if isinstance(name, bytes) else name)",
     'a header in capital letters is not known'),
    ('TheReader.test_a_broken_file_is_refused_with_a_plain_message', 'sightings_read.py',
     'twice = bits[n >> 3] & (1 << (n & 7))', 'twice = False',
     'a square that stands twice is let through'),
    ('TheReader.test_every_line_is_joined_to_a_card_or_counted', 'sightings_read.py',
     'if card is None and i_species is not None:', 'if False:',
     'no line is joined by its name'),
    ('TheReader.test_a_made_up_file_says_so', 'sightings_read.py',
     "made_up = made_up or bool(MADE_UP.search(z.comment.decode('utf-8', 'replace')))", 'made_up = made_up or False',
     'the zip\'s comment is not read'),

    ('ThePicture.test_the_command_draws_the_four_maps_and_no_fifth', 'sightings.py',
     """plain.lower().replace("'", '')""", 'plain.lower()',
     'an apostrophe in a bird\'s name becomes a hyphen in its file\'s name'),
    ('ThePicture.test_the_picture_and_the_piece_can_be_made_again_from_the_birds_json_alone', 'sightings.py',
     "'drawn': [[h[0], h[1], plan['drawn'][h][0]] for h in", "'drawn': [[h[0], h[1], plan['drawn'][h][2]] for h in",
     'a bird\'s .json keeps the number of squares of a hexagon in the place of its records'),
    ('ThePicture.test_two_runs_give_the_same_bytes', 'sightings_draw.py',
     "for h in sorted(plan['drawn'], key=lambda h: (h[1], h[0])):", "for h in plan['drawn']:",
     'the hexagons are written in the order the lines came in'),
    ('ThePicture.test_the_picture_holds_the_base_and_hexagons_and_nothing_else', 'sightings_draw.py',
     """    out.append('<g class="hexagons">')\n""",
     """    out.append('<g class="hexagons"><path class="s1" d="M%s %sl%s 0 0 %s %s 0z"/>' % (_n(x), _n(y), _n(w), _n(h), _n(-w)))\n""",
     'a path round the frame is added to the picture'),
    ('ThePicture.test_a_map_from_made_up_counts_says_so_inside_the_picture', 'sightings.py',
     "svg = sightings_draw.svg(plan, land, 'map-%s-seen' % slug, w['alt'], w['stamp'])", "svg = sightings_draw.svg(plan, land, 'map-%s-seen' % slug, w['alt'])",
     'the picture is written without its mark'),
    ('ThePicture.test_a_map_from_a_download_carries_its_credit_and_no_mark', 'sightings.py',
     "may_draw = got['made_up'] or bool(download['doi'])", 'may_draw = True',
     'a map is drawn from a download without its date, DOI and licence'),

    ('TheWords.test_the_line_says_what_the_map_is_and_is_not', 'sightings_words.py',
     'It is not a range map: ', 'It is a range map: ',
     'the line calls the map a range map'),
    ('TheWords.test_the_text_for_a_screen_reader_names_where_the_records_are', 'sightings_land.py',
     "for name in ('over', 'land', 'coast'):", "for name in ('land', 'over', 'coast'):",
     'a point is asked of the countries before the states'),
    ('TheWords.test_how_wide_a_hexagon_is_on_the_ground', 'sightings_words.py',
     "* math.cos(math.radians((ll['north'] + ll['south']) / 2.0))", '',
     'a degree of longitude is taken as long everywhere as on the equator'),

    ('ThePieceOfAPage.test_it_is_made_of_what_the_sites_pages_are_made_of', 'sightings_draw.py',
     """'<p class="kicker seen-head">%s</p>'""", """'<h3 class="kicker seen-head">%s</h3>'""",
     'the heading of the piece is an element no page of the site is made of'),

    ('TheNames.test_a_birds_files_are_named_as_the_sites_pages_are', 'sightings.py',
     "plain = ''.join(ch for ch in unicodedata.normalize('NFKD', name) if not unicodedata.combining(ch))", 'plain = name',
     'a letter with a mark is lost from the name of a bird\'s files'),
    ('TheNames.test_the_sites_own_name_for_a_page_wins_and_is_read_as_a_name_only', 'sightings.py',
     "name = (site or {}).get(c['scientific']) or slug_of(c['name'])", "name = slug_of(c['name'])",
     'the site\'s own name for a bird\'s page is not asked'),

    # ---- more faults: what the command writes, the edges of the world and of the map
    ('TheFrame.test_the_five_birds_get_the_frames_and_the_numbers_the_report_states', 'sightings_rule.py',
     "ext = (ext[0], max(ext[1], wide[1]), ext[2], min(ext[3], wide[1] + wide[3]))", 'ext = tuple(ext)',
     'the box round the hexagons is not cut at the edge where the frames of the world end'),
    ('TheFrame.test_a_hexagon_over_the_maps_northern_edge_is_cut_there_and_the_box_goes_no_further', 'sightings_rule.py',
     "ext = (ext[0], max(ext[1], wide[1]), ext[2], min(ext[3], wide[1] + wide[3]))", 'ext = tuple(ext)',
     'the box round the hexagons is not cut at the edge where the frames of the world end'),
    ('TheFrame.test_every_hexagon_the_words_count_stands_in_the_picture', 'sightings_rule.py',
     "beyond = {h: v for h, v in drawn.items() if grid.box(h)[3] <= edge}", 'beyond = {}',
     'a hexagon that no picture can show is among the drawn ones when the frame is chosen'),
    ('TheFrame.test_every_hexagon_the_words_count_stands_in_the_picture', 'sightings_words.py',
     "    alt.append(beyond_words(plan))\n", '',
     'the text for a screen reader does not say what lies north of the last map'),
    ('WhatIsNotDrawn.test_one_far_place_with_reports_from_two_years_can_take_a_map_away_and_is_named', 'sightings_rule.py',
     'if held and total - held < SMALL_SHARE * total:', 'if False:',
     'the report finds no small far group'),
    ('WhatIsNotDrawn.test_one_far_place_with_reports_from_two_years_can_take_a_map_away_and_is_named', 'sightings.py',
     "    if decided and len(decided) <= 60:", '    if False:',
     'the report leaves out the table of the birds whose map a small far group decides'),
    ('TheReader.test_a_record_on_an_edge_of_the_world_is_read_in_both_forms', 'sightings_read.py',
     'if lon == lon_lo - 1:', 'if False:',
     'a record on 180 degrees west exactly stops the reading of the second form'),
    ('TheReader.test_of_two_tables_in_a_zip_the_larger_is_read', 'sightings_read.py',
     'table = max(tables, key=lambda i: i.file_size)', 'table = tables[0]',
     'of two tables in a zip the first is read, not the larger'),
    ('TheReader.test_the_second_forms_codes_with_zero_degrees_are_counted_and_the_report_says_what_they_show', 'sightings_read.py',
     "cell['zero_south_or_west'] += 1", "cell['zero_south_or_west'] += 0",
     'a code with zero degrees south or west is never counted'),
    ('TheReader.test_slips_of_a_file_and_of_the_command_end_in_a_plain_sentence', 'sightings_read.py',
     'if records > RECORDS_MOST:', 'if False:',
     'a count greater than any count can be is let through'),
    ('TheReader.test_slips_of_a_file_and_of_the_command_end_in_a_plain_sentence', 'sightings_read.py',
     '        if not lines:\n', '        if False:\n',
     'a table with a header and no line is read as a file of no lines'),
    ('TheReport.test_the_command_reports_what_the_file_holds', 'sightings.py',
     "0, 0, '', 'no lines') + ('',) * 15", "0, 0, '', 'map') + ('',) * 15",
     'birds.tsv calls every bird without lines a map'),
    ('TheReport.test_the_command_reports_what_the_file_holds', 'sightings.py',
     "for k, v in sorted(got['no_card'].items(), key=lambda kv: (kv[0] is None, kv[0] or 0))])", 'for k, v in ()])',
     'no-card.tsv is written empty'),
    ('TheReport.test_the_command_reports_what_the_file_holds', 'sightings.py',
     "n(sum(v[1] for v in got['no_card'].values()))", 'n(0)',
     'the report says 0 lines of keys that belong to no card, whatever the file holds'),
    ('TheReport.test_the_command_reports_what_the_file_holds', 'sightings.py',
     "    if back and len(back) <= 60:", '    if False:',
     'the report leaves out the table of the birds that fall back'),
    ('TheReport.test_the_command_reports_what_the_file_holds', 'sightings.py',
     "counts = COUNTS_MADE_UP if got['made_up'] else COUNTS_DOWNLOAD", 'counts = COUNTS_DOWNLOAD',
     'the tables of a made-up file do not say that their numbers are made up'),
    ('TheLand.test_a_shape_that_lies_over_the_maps_cut_is_met_on_both_sides', 'sightings_land.py',
     'for k in (0.0, self.period, -self.period):', 'for k in (0.0,):',
     'a shape that lies over the map\'s cut is not met on its other side'),
    ('ThePicture.test_a_second_run_leaves_nothing_of_the_first_in_the_folder', 'sightings.py',
     '    for name in old:', '    for name in ():',
     'what an earlier run left in the folder stays there'),
    ('ThePicture.test_a_second_run_leaves_nothing_of_the_first_in_the_folder', 'sightings.py',
     '    if foreign:\n', '    if False:\n',
     'a folder that holds what the command did not write is written into'),
    ('ThePicture.test_two_neighbouring_hexagons_stay_two', 'sightings_rule.py',
     'SHRINK = 0.92', 'SHRINK = 1.0',
     'a hexagon is drawn as large as its place: no gap between two neighbours'),
    ('TheWords.test_the_text_for_a_screen_reader_names_where_the_records_are', 'sightings_words.py',
     "'%d%% lie at sea or on small islands the map does not name.'", "'%d%% lie in squares just off a coast.'",
     'records anywhere at sea are said to lie just off a coast'),

    ('TheMadeUpCounts.test_every_count_stands_in_a_land_the_birds_map_fills_or_is_one_of_the_two_kinds_beside', 'made_up.py',
     "inside |= land.squares_of(fill['area'])", "inside |= land.squares_of(land.country_of(fill['area']))",
     'a filled state lets counts into its whole country'),
    ('TheMadeUpCounts.test_the_file_says_what_it_is', 'made_up.py',
     "COMMENT = b'Made-up counts, not data. Written by", "COMMENT = b'Counts. Written by",
     'the zip\'s comment does not say that the counts are made up'),

    # ---- the download's own record, a bird's record, the views, and the words that follow the request
    ('TheDownload.test_the_credit_is_read_from_the_downloads_own_record', 'sightings_download.py',
     "return '%02d %s %d' % (day.day,", "return '%d %s %d' % (day.day,",
     'the day of the citation loses its nought: "8 December 2026"'),
    ('TheDownload.test_the_credit_is_read_from_the_downloads_own_record', 'sightings_download.py',
     "return name, address.strip()", "return name, 'http://%s/legalcode' % plain",
     'the licence\'s address is printed as the tool writes it, not as the record states it'),
    ('TheDownload.test_a_key_the_credit_needs_is_missed_in_one_plain_sentence', 'sightings_download.py',
     "if doc.get(key) in (None, ''):", 'if False:',
     'a key that is missing is not asked for before it is read'),
    ('TheDownload.test_a_key_the_credit_needs_is_missed_in_one_plain_sentence', 'sightings_download.py',
     "    if not _DOI.match(doi):\n        raise Broken('The download\\'s own record", "    if False:\n        raise Broken('The download\\'s own record",
     'whatever the record has as its DOI goes into the credit'),
    ('TheDownload.test_a_licence_it_has_no_name_for_stops_it', 'sightings_download.py',
     'if _plain(address) == plain:', 'if _plain(address).startswith(plain):',
     'an address that only begins like a known licence\'s is taken for it'),
    ('TheDownload.test_the_record_has_to_be_the_zips_own', 'sightings_download.py',
     'if named is not None and named != key:', 'if False:',
     'a record of another download is taken for the file\'s own'),
    ('TheDownload.test_only_a_finished_download_is_read', 'sightings_download.py',
     "if doc['status'] != FINISHED:", 'if False:',
     'the status is not asked'),
    ('TheDownload.test_the_request_is_held_to_what_the_maps_say', 'sightings_download.py',
     'if without_ebird and ebird_counted:', 'if False:',
     'a request that leaves eBird out goes under maps that say nothing of eBird'),
    ('TheDownload.test_the_request_is_held_to_what_the_maps_say', 'sightings_download.py',
     "if not re.search(r'year\"?\\s*>=\\s*%d\\b' % SINCE, sql, re.I):", 'if False:',
     'the year the request counts from is not asked'),
    ('TheDownload.test_the_three_options_do_without_the_record_and_never_beside_it', 'sightings.py',
     '        if meta and options:\n', '        if False:\n',
     'an option that names the download is taken beside its record, and silently loses'),
    ('TheDownload.test_the_three_options_do_without_the_record_and_never_beside_it', 'sightings_download.py',
     "    if known is None:\n        raise Broken('--licence takes", "    if False:\n        raise Broken('--licence takes",
     'a licence that is none of the three is not refused'),
    ('TheDownload.test_a_birds_record_keeps_what_its_map_rests_on', 'sightings.py',
     "'doi': download['doi'], 'date': download['date'],", "'doi': None, 'date': download['date'],",
     'a bird\'s record does not keep the DOI'),
    ('TheDownload.test_a_birds_record_keeps_what_its_map_rests_on', 'sightings.py',
     "'file_sha256': got['sha256'], 'keys': list(c['keys']),", "'file_sha256': got['sha256'], 'keys': [],",
     'a bird\'s record does not keep the keys its lines were asked under'),
    ('TheViews.test_the_command_counts_which_views_the_birds_get', 'sightings.py',
     "has = (c['scientific'] in site, bool(plan and plan['map']))", "has = (c['scientific'] in site, bool(plan))",
     'a bird whose lines give no map is counted as having the view'),
    ('TheWords.test_the_line_says_what_the_map_is_and_is_not', 'sightings_words.py',
     'download=None, ebird_included=True, has_years=True):', 'download=None, ebird_included=False, has_years=True):',
     'a map says that eBird\'s records are not counted, under a request that counts them'),
    ('TheWords.test_the_line_says_what_the_map_is_and_is_not', 'sightings_words.py',
     "'credit': [('credit', sightings_credit(download)), ('label', NON_COMMERCIAL), ", "'credit': [('credit', sightings_credit(download)), ",
     'the credit does not say that the use is not commercial'),
    ('ThePicture.test_a_map_from_a_download_carries_its_credit_and_no_mark', 'sightings_words.py',
     "licence = '%s (%s)' % (d['licence'], d['licence_address'])", "licence = d['licence']",
     'the credit names the licence without its address'),

    ('TheFiles.test_no_file_names_a_place_on_a_machine_or_how_the_work_was_shared_out', 'sightings_words.py',
     'Standard library only. No request.\n"""', 'Standard library only. No request. See ' + '/ho' + 'me/someone/notes.\n"""',
     'a file names a folder of somebody\'s machine'),
)

_COPIED = ('.py', '.tsv', '.cjs', '.md')


def copy_of_the_tool(to):
    # (made-up-lists: the lands the made-up counts of the tests are made inside)
    for folder in ('', 'sample', 'made-up-lists'):
        os.makedirs(os.path.join(to, folder), exist_ok=True)
        for name in sorted(os.listdir(os.path.join(HERE, folder))):
            if name.endswith(_COPIED + (('.json',) if folder == 'made-up-lists' else ())) and os.path.isfile(os.path.join(HERE, folder, name)):
                shutil.copy(os.path.join(HERE, folder, name), os.path.join(to, folder, name))
    return to


def run_tests(folder, env, *names):
    return subprocess.run([sys.executable, '-I', os.path.join(folder, 'test_sightings.py')] + list(names),
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True, env=env)


def said(output):
    """The line that says why a test failed, without the place of any file."""
    lines = [l for l in output.splitlines() if re.match(r'^(AssertionError|[A-Za-z_.]*(Error|Exception|Broken|Exit))\b', l)]
    line = lines[0] if lines else ''
    line = re.sub(r'/\S+/', '', line)
    return line[:230] + (' ...' if len(line) > 230 else '')


def one(fault, env):
    test, name, old, new, what = fault
    with tempfile.TemporaryDirectory(prefix='sightings-red-') as folder:
        copy_of_the_tool(folder)
        path = os.path.join(folder, name)
        with open(path, encoding='utf-8') as f:
            text = f.read()
        if text.count(old) != 1:
            return test, name, what, 'NO PLACE', 'the text of the fault stands %d times in %s' % (text.count(old), name)
        with open(path, 'w', encoding='utf-8') as f:
            f.write(text.replace(old, new))
        run = run_tests(folder, env, test)
    ran = re.search(r'^Ran (\d+) tests? in', run.stdout, re.M)
    if not ran or ran.group(1) != '1':
        return test, name, what, 'NOT RUN', said(run.stdout) or run.stdout.strip().splitlines()[-1][:200]
    if run.returncode == 0:
        return test, name, what, 'GREEN', 'the test passed with the fault in place'
    return test, name, what, 'RED', said(run.stdout)


def main(argv):
    p = argparse.ArgumentParser(description='Every test red once, each with a fault planted for it.')
    p.add_argument('-o', '--out', default=None, help='where the account is written (it is always printed)')
    p.add_argument('-j', '--jobs', type=int, default=3)
    p.add_argument('--map', default=None)
    args = p.parse_args(argv)
    here_map = map_dir(args.map)
    env = dict(os.environ, BIRD_MAP_DIR=here_map)
    env.setdefault('BIRD_MAP_LISTS', os.path.normpath(os.path.join(here_map, '..', 'record', 'map')))
    env.setdefault('BIRD_MAP_RULE', os.path.normpath(os.path.join(here_map, '..', 'build', 'tools')))
    env.setdefault('BIRD_PAGE_CHECK', os.path.normpath(os.path.join(here_map, '..')))
    env.setdefault('BIRD_PAGE_DATA', os.path.normpath(os.path.join(here_map, '..', '..', '..', 'src', 'assets', 'data', 'bird-side')))

    # the tests there are, from the tests' own file
    with open(os.path.join(HERE, 'test_sightings.py'), encoding='utf-8') as f:
        text = f.read()
    tests, cls = [], None
    for line in text.splitlines():
        m = re.match(r'class (\w+)\(unittest\.TestCase\):', line)
        if m:
            cls = m.group(1)
        m = re.match(r'    def (test_\w+)\(self\):', line)
        if m and cls:
            tests.append('%s.%s' % (cls, m.group(1)))
    planted = [f[0] for f in FAULTS]
    out = ['Every test of test_sightings.py, run with each fault planted for it.', '',
           'Python %s. Tests: %d. Faults: %d.' % (sys.version.split()[0], len(tests), len(FAULTS)), '']
    bad = 0
    for missing in [t for t in tests if t not in planted]:
        out.append('NO FAULT  %s' % missing)
        bad += 1
    for unknown in [t for t in planted if t not in tests]:
        out.append('NO TEST   %s' % unknown)
        bad += 1
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, min(4, args.jobs))) as pool:
        results = list(pool.map(lambda fault: one(fault, env), FAULTS))
    red, not_red = 0, set()
    for test, name, what, colour, line in results:
        out += ['%-8s  %s' % (colour, test), '          fault, in %s: %s' % (name, what), '          %s' % line, '']
        if colour == 'RED':
            red += 1
        else:
            bad += 1
            not_red.add(test)
    # and without a fault, everything passes
    with tempfile.TemporaryDirectory(prefix='sightings-red-') as folder:
        copy_of_the_tool(folder)
        run = run_tests(folder, env)
    ran = re.search(r'^Ran (\d+) tests? in', run.stdout, re.M)
    green = run.returncode == 0 and ran and int(ran.group(1)) == len(tests)
    out.append('Faults planted: %d. Each turned its test red: %d.' % (len(FAULTS), red))
    out.append('Seen red with every fault of its own: %d of %d tests.' % (len([t for t in tests if t in planted and t not in not_red]), len(tests)))
    out.append('Without a fault: %s' % ('all %d tests pass.' % len(tests) if green else 'NOT ALL TESTS PASS.'))
    if not green:
        bad += 1
        out += ['', said(run.stdout)]
    account = '\n'.join(out) + '\n'
    sys.stdout.write(account)
    if args.out:
        with open(args.out, 'w', encoding='utf-8', newline='') as f:
            f.write(account)
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
