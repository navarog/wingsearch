#!/usr/bin/env python3
"""red_run_anage.py: the tests of the lines that rest on AnAge (test_anage.py), run on changed copies.

    python3 -I -B dataset/red_run_anage.py --archive <file> --legal <file> --download <file> [--work <folder>] [--keep]
                                           [name of a change …]

Each change is made in a copy of this folder's files (or in a changed copy of the archive, or in a record written
for the run); nothing of the folder itself is touched. A change is answered when the tests, run on that copy, are red
in the one test the change names and in no other. A test that is passed over because the archive was refused is not
red: the test of the pin that refused it is. The same holds for the test of the commands where the command of the
tables makes none because its record does not hold: the test of the record is red. Before the changes the tests run on an unchanged copy and must be green,
with no test passed over. At the end, when every change was run, each test must have been red exactly once.

The changes are of three kinds. Some are made in what lies on the disk (a byte of the archive, a line of a record, a
number of the pin): the tests must see that the thing is no longer the pinned or the recorded one. Some are slips in the rule, as a hand would make them (a column not named, a rating let through, a gate
taken out, a word of a pattern changed): the record the changed rule makes must be refused by the check, which has
its own lists. The rest are slips in the check, in the row finder, in the tables or in what a visitor is shown.

--work names the folder the copies are made in (a new one of the system's when it is not given); the copies are taken
away again unless --keep is given. The exit is 0 only when every change was answered one to one.

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import anage  # noqa: E402
import anage_record  # noqa: E402
import anage_rule  # noqa: E402

FILES = ('anage.py', 'anage.pin.json', 'anage_rule.py', 'anage-words-approved.txt', 'anage-patterns-read.json', 'anage_record.py',
         'anage_stands.py', 'anage_table.py', 'anage_read.py', 'test_anage.py')
RESULT = re.compile(r'^(test\w+) \([^)]*\) \.\.\. (.*)$', re.M)


def copy(work, name):
    """A copy of this folder's files to change, in a folder of its own."""
    top = os.path.join(work, name)
    os.makedirs(os.path.join(top, 'dataset'))
    for f in FILES:
        shutil.copyfile(os.path.join(HERE, f), os.path.join(top, 'dataset', f))
    return top


def take_away(top):
    """The copy's files one by one, then its two folders; a folder that holds anything else is left where it is."""
    for folder in (os.path.join(top, 'dataset'), top):
        for name in sorted(os.listdir(folder)):
            path = os.path.join(folder, name)
            if os.path.isfile(path):
                os.remove(path)
        if not os.listdir(folder):
            os.rmdir(folder)


def edit(top, name, old, new):
    path = os.path.join(top, 'dataset', name)
    with open(path, encoding='utf-8') as f:
        text = f.read()
    if text.count(old) != 1:
        raise SystemExit('the change cannot be made: %s holds %d times what it would change (%s)' % (name, text.count(old), old.strip()[:60]))
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text.replace(old, new))


def pin_change(top, change):
    path = os.path.join(top, 'dataset', 'anage.pin.json')
    with open(path, encoding='utf-8') as f:
        pin = json.load(f)
    change(pin)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(pin, f, ensure_ascii=False, indent=1)


def record_change(top, env, change):
    """The record the rule makes today of every bird of the pinned file, changed in one fact's lines and given to the
    tests in the place of the one they would make."""
    pin = anage.read_pin()
    table = anage.load(env['ANAGE_ARCHIVE'], pin, anage_rule.COLUMNS + anage_rule.QUALIFYING)
    record = anage_record.record_of(table, pin)
    change(record, table)
    path = os.path.join(top, 'record.tsv')
    anage_record.write_tsv(path, record)
    env['ANAGE_RECORD'] = path


# ---- the changes: each (top of the copy, the tests' environment) ----
def c_a_byte_of_the_archive(top, env):
    data = bytearray(anage.read_bytes(env['ANAGE_ARCHIVE']))
    data[len(data) // 2] ^= 1
    path = os.path.join(top, 'archive-with-one-byte-changed.zip')
    with open(path, 'wb') as f:
        f.write(bytes(data))
    env['ANAGE_ARCHIVE'] = path


def c_a_pin_of_another_release(top, env):
    def change(pin):
        pin['release']['build'] = str(int(pin['release']['build']) - 1)
    pin_change(top, change)


def c_the_pins_number_of_rows(top, env):
    def change(pin):
        pin['table']['rows'] = 4671                       # the release note's “number of entries”, which is not the number of rows
    pin_change(top, change)


def c_the_line_of_the_licence(top, env):
    def change(pin):
        pin['licence']['stated_at']['line'] -= 1
    pin_change(top, change)


def c_the_copyright_of_another_year(top, env):
    def change(pin):
        held = pin['licence']['copyright']
        held['sentences'] = [s.replace('2002', '2003') for s in held['sentences']]
    pin_change(top, change)


def c_a_member_not_held_to_the_pin(top, env):
    edit(top, 'anage.py', "        if len(got[name]) != want['bytes'] or sha256(got[name]) != want['sha256']:\n", "        if False:\n")


def c_a_request_without_its_time(top, env):
    def change(pin):
        del pin['robots']['requested']
    pin_change(top, change)


def c_a_name_of_three_words_is_cut_to_two(top, env):
    edit(top, 'anage.py', "    if len(words) == 3 and all(words):\n        return None, THREE_WORDS\n",
         "    if len(words) == 3 and all(words):\n        words, name = words[:2], ' '.join(words[:2])\n")


def a_weight(record):
    """The first fact of the record that is a weight: (its one line, the row's key)."""
    r = next(r for r in record if r['fact'] == 'anage-weight')
    return r, anage_record.place_of(r['entry'])[2]


def c_another_birds_row(top, env):
    def change(record, table):
        r, key = a_weight(record)
        other = next(anage_record.place_of(x['entry'])[2] for x in record if x['fact'] == 'anage-weight' and x['bird'] != r['bird'])
        r['entry'] = r['entry'].replace(':%s:' % key, ':%s:' % other)
        r['passage'] = r['passage'].replace('entry %s (' % key, 'entry %s (' % other)
        r['book'] = r['book'].replace('entry %s' % key, 'entry %s' % other)
    record_change(top, env, change)


def c_the_columns_of_the_record(top, env):
    edit(top, 'anage_record.py', "COLUMNS = ['bird', 'page', 'section',", "COLUMNS = ['page', 'bird', 'section',")


def c_the_check_does_not_hold_the_release(top, env):
    edit(top, 'anage_record.py',
         "        if place[1] != build or said['build'] != build or r['source_revision'] != build or r['book'] != BOOK % (build, place[2]):\n",
         "        if False:\n")


def c_the_check_passes_a_line_of_another_kind(top, env):
    edit(top, 'anage_record.py',
         "        if r['kind'] != KIND or r['source_kind'] != SOURCE_KIND or r['licence'] != pin['licence']['name'] or r['scan'] != pin['file']['url']:\n"
         "            return 'form', 'not a line of this kind (kind, source_kind, licence or address)'\n", "")


def c_a_recorded_cell(top, env):
    def change(record, table):
        r, key = a_weight(record)
        cell = table.row(key)['Adult weight (g)']
        old = 'Adult weight (g): %s; ' % cell
        if r['passage'].count(old) != 1:
            raise SystemExit('the change cannot be made: the line does not record the weight’s cell')
        r['passage'] = r['passage'].replace(old, 'Adult weight (g): %s1; ' % cell)
    record_change(top, env, change)


def c_a_column_not_named(top, env):
    edit(top, 'anage_rule.py', "('weight', 'size', 'Its size', ('Adult weight (g)',), 'measure', ''),", "('weight', 'size', 'Its size', ('Body mass (g)',), 'measure', ''),")


def c_a_row_of_low_quality(top, env):
    edit(top, 'anage_rule.py', "GOOD_QUALITY = ('acceptable', 'high')\n", "GOOD_QUALITY = ('acceptable', 'high', 'low')\n")


def c_a_fraction_as_a_count(top, env):
    edit(top, 'anage_rule.py', "    if kind == 'count' and not WHOLE.match(cell):\n        return refused('fraction', UNITS[thing][1], cell)\n", "")


def c_an_empty_cell_as_a_cell(top, env):
    edit(top, 'anage_rule.py', "    cells = [(c, row[c]) for c in columns if row[c] != '']\n", "    cells = [(c, row[c]) for c in columns]\n")


def c_an_unknown_origin_in_the_wild(top, env):
    edit(top, 'anage_rule.py', "'least-' if row[SAMPLE] in SMALL_SAMPLES else '', row[ORIGIN])", "'least-' if row[SAMPLE] in SMALL_SAMPLES else '', row[ORIGIN].replace('unknown', 'wild'))")


def c_a_tiny_sample_without_at_least(top, env):
    edit(top, 'anage_rule.py', "'least-' if row[SAMPLE] in SMALL_SAMPLES else ''", "'least-' if row[SAMPLE] == 'small' else ''")


def c_a_figure_without_its_decimals(top, env):
    edit(top, 'anage_rule.py', "    gaps = {'figure': figure(first), ", "    gaps = {'figure': figure(first.partition('.')[0]), ")


def c_kilograms_to_two_digits(top, env):
    edit(top, 'anage_rule.py', "DAYS_IN_A_YEAR, GRAMS_IN_A_KILOGRAM, DIGITS_OF_KILOGRAMS = 365, 1000, 3\n", "DAYS_IN_A_YEAR, GRAMS_IN_A_KILOGRAM, DIGITS_OF_KILOGRAMS = 365, 1000, 2\n")


def c_the_longest_life_among_the_fun_facts(top, env):
    edit(top, 'anage_rule.py', "('life', 'conservation', 'Conservation', ('Maximum longevity (yrs)',), 'measure', 'year'),",
         "('life', 'fun', 'Fun facts', ('Maximum longevity (yrs)',), 'measure', 'year'),")


def c_a_person_written_out(top, env):
    edit(top, 'anage_rule.py', "    return PERSONAL_WORDS if PERSONAL.match(cell) else cell\n", "    return cell\n")


def c_a_word_of_a_pattern(top, env):
    edit(top, 'anage_rule.py', "'clutch': 'AnAge lists a clutch of {figure} {unit}.'", "'clutch': 'AnAge gives a clutch of {figure} {unit}.'")


def c_the_sources_without_the_holder(top, env):
    edit(top, 'anage_rule.py', "    holder = SOURCES_HOLDER.format(holder=pin['licence']['copyright']['holder']) if SOURCES_HOLDER else ''",
         "    holder = ''")


def c_the_box_links_the_file(top, env):
    edit(top, 'anage_rule.py', "            ('link', BOX_LINK, pin['credit']['address']),\n", "            ('link', BOX_LINK, pin['file']['url']),\n")


def c_the_box_is_silent_on_the_references(top, env):
    edit(top, 'anage_rule.py', "            ('references', BOX_REFERENCES, ''),\n", "")


def c_a_verdict_on_other_words(top, env):
    edit(top, 'anage_record.py', " and pattern in anage_rule.PATTERNS and r.get('read_sha256') == words_sha256(pattern)\n", "\n")


def c_a_draw_without_its_seed(top, env):
    edit(top, 'anage_read.py', "    rng = random.Random('%s %s' % (seed, pattern))\n", "    rng = random.Random(pattern)\n")


def c_a_chicks_weight_as_the_adults(top, env):
    edit(top, 'anage_stands.py', "            return [('weight', 'wikidata')] if role in ('', 'adult weight') else []\n", "            return [('weight', 'wikidata')]\n")


def c_a_ducklings_weight_as_the_adults(top, env):
    edit(top, 'anage_stands.py', "r'nestl', r'duckl', r'^wduck$'", "r'nestl', r'^wduck$'")


def c_a_number_of_days_that_nothing_names(top, env):
    edit(top, 'anage_stands.py', "        elif not ID['not-incubation'].search(fid):\n            out.append(('incubation', 'maybe'))\n", "")


def c_a_books_words_on_the_oldest_bird(top, env):
    edit(top, 'anage_stands.py', "    if ID['life'].search(fid) and re.search(r'\\byears?\\b', r['shown']):\n        out.append(('life', 'id'))\n", "")


def c_no_net_for_the_longest_life(top, env):
    edit(top, 'anage_stands.py', "    for kind, (parts, ways) in SENTENCE.items():\n", "    for kind, (parts, ways) in ((k, v) for k, v in SENTENCE.items() if k != 'life'):\n")


def c_no_net_for_an_age_told_by_another_thing(top, env):
    edit(top, 'anage_stands.py', ", r'\\battempts? (?:at|to) (?:nest|breed)'), None)", "), None)")
    edit(top, 'anage_stands.py', "                        (any_of(r'\\bcourt(?:ed|ing|ship)\\b', r'\\bpairs? up\\b', r'\\bbonds?\\b'), any_of(SOME_YEARS, A_YEAR_OF_LIFE, A_FEW)),\n", "")
    edit(top, 'anage_stands.py', "                        (any_of(r'\\bplumage\\b', r'\\bfull(?:y)?[- ]grown\\b', r'\\byoung (?:bird|male|female|duck|drake|cock|hen)s?\\b'),\n"
                                 "                         any_of(SOME_YEARS, A_YEAR_OF_LIFE)))),\n",
         "                        )),\n")


def c_a_note_of_any_kind(top, env):
    edit(top, 'anage_stands.py', "'clutch': re.compile(r'^nf-clutch')", "'clutch': re.compile(r'^nf-')")


def c_kilograms_as_grams(top, env):
    edit(top, 'anage_stands.py', "MASS = {'g': 1.0, 'kg': 1000.0}\n", "MASS = {'g': 1.0, 'kg': 1.0}\n")


def c_the_table_cuts_a_name_to_two_words(top, env):
    edit(top, 'anage_table.py', "        row, why = anage.row_for(table, card['scientific'])\n        line = {c: card[c] for c in CARD_COLUMNS}\n",
         "        row, why = anage.row_for(table, ' '.join(card['scientific'].split(' ')[:2]))\n        line = {c: card[c] for c in CARD_COLUMNS}\n")


def c_the_list_without_what_cannot_be_told(top, env):
    edit(top, 'anage_table.py', "                if decision == anage_stands.MAYBE or r != anage_stands.SAME:\n",
         "                if decision == anage_stands.HAS and r != anage_stands.SAME:\n")


def c_differs_only_when_every_figure_does(top, env):
    edit(top, 'anage_table.py', "'differs': ('yes' if any(r in DIFFERING for r in relations) else 'no')", "'differs': ('yes' if all(r in DIFFERING for r in relations) else 'no')")


def c_the_check_that_always_agrees(top, env):
    edit(top, 'anage_table.py', "    return 1 if bad else 0\n", "    return 0\n")


def c_the_sheet_without_the_counted_things(top, env):
    edit(top, 'anage_table.py', "    for thing, (one, many) in anage_rule.UNITS.items():\n", "    for thing, (one, many) in ():\n")


# (the change's name, what is changed, the one test that must be red, the change)
CHANGES = (
    ('a-byte-of-the-archive', 'one byte of the archive is another', 'test_the_archive_is_the_pinned_archive', c_a_byte_of_the_archive),
    ('a-pin-of-another-release', 'the pin names the build before', 'test_the_release_is_the_pinned_release', c_a_pin_of_another_release),
    ('the-pins-number-of-rows', 'the pin has the release note’s number of entries as its number of rows', 'test_the_table_has_the_shape_the_pin_names', c_the_pins_number_of_rows),
    ('the-line-of-the-licence', 'the pin names the line above the licence’s sentence', 'test_the_terms_stand_where_the_pin_says', c_the_line_of_the_licence),
    ('the-copyright-of-another-year', 'the pin’s sentence on the copyright names another year than the host’s page',
     'test_the_hosts_own_sentences_on_its_copyright_stand_where_the_pin_says', c_the_copyright_of_another_year),
    ('a-member-not-held-to-the-pin', 'the reader does not hold the archive’s two members to the pin',
     'test_the_reader_names_each_thing_that_is_not_the_pinned_one', c_a_member_not_held_to_the_pin),
    ('a-request-without-its-time', 'the pin loses the time of one request', 'test_the_pin_keeps_what_a_data_set_needs', c_a_request_without_its_time),
    ('a-name-of-three-words-cut-to-two', 'the row finder takes the species’ row for a name of three words', 'test_no_row_no_fact', c_a_name_of_three_words_is_cut_to_two),
    ('another-birds-row', 'a line of the record names the key of another bird’s row', 'test_every_line_rests_on_the_row_of_its_bird', c_another_birds_row),
    ('the-columns-of-the-record', 'two columns of the record change places', 'test_the_record_is_in_the_builds_columns', c_the_columns_of_the_record),
    ('the-check-does-not-hold-the-release', 'the check lets a line of another build stand',
     'test_a_line_names_the_pinned_release_and_another_release_refuses_every_line', c_the_check_does_not_hold_the_release),
    ('the-check-passes-a-line-of-another-kind', 'the check lets a line of another kind, licence or address stand',
     'test_the_check_gives_each_fault_of_a_record_its_word', c_the_check_passes_a_line_of_another_kind),
    ('a-recorded-cell', 'a cell in a line of the record is not the file’s', 'test_every_recorded_cell_is_the_cell_of_the_pinned_file', c_a_recorded_cell),
    ('a-column-not-named', 'the weight is read from `Body mass (g)`', 'test_a_line_rests_only_on_the_columns_named', c_a_column_not_named),
    ('a-row-of-low-quality', 'a row rated “low” gives lines', 'test_no_line_from_a_row_rated_low_or_questionable', c_a_row_of_low_quality),
    ('a-fraction-as-a-count', 'a clutch of 4.5 is written as a count', 'test_a_count_with_a_fraction_gives_no_line', c_a_fraction_as_a_count),
    ('an-empty-cell-as-a-cell', 'an empty cell is taken for a cell, so a bird with a figure for one sex alone gets no line',
     'test_a_filled_cell_gives_a_line_and_an_empty_one_gives_none', c_an_empty_cell_as_a_cell),
    ('an-unknown-origin-in-the-wild', 'an origin “unknown” says “in the wild”', 'test_the_longest_life_says_where_only_as_the_origin_cell_says', c_an_unknown_origin_in_the_wild),
    ('a-tiny-sample-without-at-least', 'a sample rated “tiny” does not say “at least”', 'test_a_tiny_or_small_sample_says_at_least', c_a_tiny_sample_without_at_least),
    ('a-figure-without-its-decimals', 'a figure loses the digits after its point', 'test_every_line_is_what_its_pattern_makes_of_its_cells', c_a_figure_without_its_decimals),
    ('kilograms-to-two-digits', 'the kilograms in brackets are cut to two digits that count', 'test_a_second_unit_is_the_fixed_sum_of_its_cell_and_stands_nowhere_else',
     c_kilograms_to_two_digits),
    ('the-longest-life-among-the-fun-facts', 'the rule sets the longest life among the fun facts again',
     'test_each_fact_stands_in_its_part_and_the_longest_life_in_conservation', c_the_longest_life_among_the_fun_facts),
    ('a-person-written-out', 'a `Source` that names a person is written out in the record', 'test_a_person_named_as_a_source_is_not_written_out', c_a_person_written_out),
    ('the-sources-without-the-holder', 'the line of a page’s sources ends without the holder’s name', 'test_the_line_of_the_sources_names_the_holder_as_the_hosts_page_does',
     c_the_sources_without_the_holder),
    ('a-word-of-a-pattern', 'a pattern says “gives” where it said “lists”', 'test_the_fixed_words_are_the_listed_ones_and_each_pattern_is_the_one_kept', c_a_word_of_a_pattern),
    ('the-box-links-the-file', 'the box links the archive and not the data set’s own address',
     'test_the_credit_names_what_the_host_asks_and_links_the_pinned_addresses', c_the_box_links_the_file),
    ('the-box-is-silent-on-the-references', 'the box no longer says that the references were not read',
     'test_the_box_says_that_a_rows_references_are_numbers_which_were_not_read', c_the_box_is_silent_on_the_references),
    ('a-verdict-on-other-words', 'a verdict counts though the pattern’s words have changed since', 'test_a_verdict_counts_only_on_the_words_it_was_given_on',
     c_a_verdict_on_other_words),
    ('a-draw-without-its-seed', 'the lines of a reader’s sheet are drawn without the seed', 'test_a_readers_sheet_holds_the_pattern_its_column_and_ten_drawn_lines_with_their_cells',
     c_a_draw_without_its_seed),
    ('a-chicks-weight-as-the-adults', 'a weight at birth on the page counts as the adult weight', 'test_a_figure_of_the_page_holds_the_line_back', c_a_chicks_weight_as_the_adults),
    ('a-ducklings-weight-as-the-adults', 'a statement named for a duckling counts as a weight of the grown bird',
     'test_the_words_of_an_id_name_the_kind_or_another_thing', c_a_ducklings_weight_as_the_adults),
    ('a-number-of-days-that-nothing-names', 'a number of days that no word of its statement names no longer holds an incubation back',
     'test_a_figure_that_nothing_names_holds_the_line_back_as_well', c_a_number_of_days_that_nothing_names),
    ('a-books-words-on-the-oldest-bird', 'a source’s own words on the oldest bird no longer count as the page’s figure',
     'test_a_sources_own_words_hold_the_line_back', c_a_books_words_on_the_oldest_bird),
    ('no-net-for-the-longest-life', 'no sentence is read for a longest life', 'test_a_sentence_that_may_state_the_thing_holds_the_line_back', c_no_net_for_the_longest_life),
    ('no-net-for-an-age-told-by-another-thing', 'no sentence on tries at nesting, on pairing or on the grown bird’s look is read',
     'test_an_age_told_by_pairing_or_by_the_grown_birds_look_holds_a_maturity_back', c_no_net_for_an_age_told_by_another_thing),
    ('a-note-of-any-kind', 'a page’s note that it found no wingspan counts as a note that it found no clutch',
     'test_the_pages_own_note_that_it_found_none_lets_the_line_stand', c_a_note_of_any_kind),
    ('kilograms-as-grams', 'a page’s kilograms are compared as grams', 'test_how_two_figures_stand_to_each_other', c_kilograms_as_grams),
    ('the-table-cuts-a-name-to-two-words', 'the table of the cards looks up the first two words of a name',
     'test_the_table_of_the_cards_says_what_the_row_finder_and_the_rule_say', c_the_table_cuts_a_name_to_two_words),
    ('the-list-without-what-cannot-be-told', 'the list to read leaves out the figures and sentences of which it cannot be told what they state',
     'test_the_list_to_read_holds_what_differs_and_what_cannot_be_told', c_the_list_without_what_cannot_be_told),
    ('differs-only-when-every-figure-does', 'a line beside two figures of the page is marked as differing only when both differ',
     'test_a_line_with_two_figures_of_the_page_differs_when_one_of_them_does', c_differs_only_when_every_figure_does),
    ('the-check-that-always-agrees', 'the command that checks the tables says yes to a changed table',
     'test_the_commands_say_no_where_they_should', c_the_check_that_always_agrees),
    ('the-sheet-without-the-counted-things', 'the sheet for the translation lacks the counted things', 'test_the_sheet_for_the_translation_holds_every_fixed_word',
     c_the_sheet_without_the_counted_things),
)


def run(top, env):
    """The tests on a copy: ({test: 'ok' | 'red' | 'passed over'}, the whole output, the seconds it took)."""
    began = time.time()
    r = subprocess.run([sys.executable, '-I', '-B', os.path.join(top, 'dataset', 'test_anage.py'), '-v'], env=env, stdout=subprocess.PIPE,
                       stderr=subprocess.STDOUT, universal_newlines=True)
    got = {}
    for name, word in RESULT.findall(r.stdout):
        got[name] = 'ok' if word == 'ok' else 'passed over' if word.startswith('skipped') else 'red'
    return got, r.stdout, time.time() - began


def main(argv):
    def value(flag):
        return argv[argv.index(flag) + 1] if flag in argv and argv.index(flag) + 1 < len(argv) else None

    given = {'ANAGE_ARCHIVE': value('--archive'), 'ANAGE_LEGAL_PAGE': value('--legal'), 'ANAGE_DOWNLOAD_PAGE': value('--download')}
    if not all(given.values()):
        sys.stderr.write(__doc__)
        return 2
    flags = [i for i, a in enumerate(argv) if a in ('--archive', '--legal', '--download', '--work')]
    names = [a for i, a in enumerate(argv) if a != '--keep' and i not in flags and i - 1 not in flags]
    unknown = [n for n in names if n not in [c[0] for c in CHANGES]]
    if unknown:
        print('no change of that name: %s' % ', '.join(unknown))
        return 2
    work = value('--work') or tempfile.mkdtemp(prefix='anage-red-')
    os.makedirs(work, exist_ok=True)
    base = {k: v for k, v in os.environ.items() if not k.startswith('ANAGE_')}
    base.update({k: os.path.abspath(v) for k, v in given.items()})
    base['ANAGE_WORK'] = os.path.abspath(work)
    began, bad = time.time(), 0

    top = copy(work, 'unchanged')
    tests, out, took = run(top, dict(base))
    if not tests or set(tests.values()) != {'ok'}:
        print(out[-3000:])
        print('NOT GREEN  the tests on an unchanged copy: %s' % (', '.join('%s %s' % (t, w) for t, w in sorted(tests.items()) if w != 'ok') or 'no test ran'))
        return 1
    print('green      the %d tests on an unchanged copy, none passed over (%.1f s)' % (len(tests), took))
    if '--keep' not in argv:
        take_away(top)

    red_in = {t: [] for t in tests}
    for name, what, test, change in CHANGES:
        if names and name not in names:
            continue
        top, env = copy(work, name), dict(base)
        change(top, env)
        got, out, took = run(top, env)
        red = sorted(t for t, w in got.items() if w == 'red')
        over = sum(1 for w in got.values() if w == 'passed over')
        for t in red:
            red_in.setdefault(t, []).append(name)
        if set(got) != set(tests):
            bad += 1
            print(out[-3000:])
            print('NOT ANSWERED  %s (%s): the tests did not all run' % (name, what))
        elif red != [test]:
            bad += 1
            print('NOT ANSWERED  %s (%s): red in %s, and the change names %s' % (name, what, ', '.join(red) or 'no test', test))
        else:
            print('answered   %-36s %s: red in %s alone%s (%.1f s)' % (name, what, test, ', %d passed over' % over if over else '', took))
        if '--keep' not in argv:
            take_away(top)

    if not names:
        for t in sorted(tests):
            if len(red_in.get(t, [])) != 1:
                bad += 1
                print('NOT ONE TO ONE  %s was red %d times (%s)' % (t, len(red_in.get(t, [])), ', '.join(red_in.get(t, [])) or 'by no change'))
        if not bad:
            print('one to one: %d changes, %d tests, each test red once and under its own change alone' % (len(CHANGES), len(tests)))
    if '--keep' not in argv and not value('--work') and not os.listdir(work):
        os.rmdir(work)
    print('%s in %.0f s' % ('%d NOT ANSWERED' % bad if bad else 'every change answered', time.time() - began))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
