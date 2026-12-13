#!/usr/bin/env python3
"""test_anage.py: the tests of the lines that rest on a row of AnAge.

    ANAGE_ARCHIVE=<the archive> ANAGE_LEGAL_PAGE=<the page that states the licence> ANAGE_DOWNLOAD_PAGE=<the page that
    offers the file> python3 -I -B dataset/test_anage.py            all green, or every failure by name
    python3 -I -B dataset/red_run_anage.py …                        the same tests on changed copies: each must be red

The three files are in no folder of the build; their places are given. Without them the tests that read them fail and
say so: none passes by reading nothing. ANAGE_RECORD=<a file> holds that record (the build's 36 columns) in the place
of the one the rule makes today for every bird of the file.

What is held:

  the pin       the archive is the pinned one, byte for byte, and so is each member; the release note inside it names
                the pinned build and day; the table has the shape the pin names; the licence's sentence and what the
                host asks as a credit stand at the pinned lines of the pinned pages; the pin keeps what a data set needs;
  the rows      a bird's row is the row of its name, letter for letter: no row for a name of three words, of another
                spelling, of another class, under another genus, or with two rows; every line rests on its bird's row;
  the record    it is in the build's 36 columns; every line names the pinned build, and a pin of another build refuses
                every line; every recorded cell is the cell of the file, read anew; a line rests only on the columns its
                fact names, and the rule reads no other; no line from a row rated “low” or “questionable”; no number of
                eggs, clutches or days with a fraction; the longest life says “in the wild” or “in captivity” only as
                `Specimen origin` does, and “at least” exactly with a sample rated “tiny” or “small”; every line is
                what its pattern makes of its cells: the cell's own number, every digit, the column's unit; a second
                unit stands in brackets exactly where one of the two fixed sums gives it, and is that sum; each fact
                stands in its part, the longest life in Conservation; a `Source` that names a person is not written
                out;
  the words     the fixed words are the lines of the approved list, each pattern is the pattern whose SHA-256 the file
                of the readings keeps, and no pattern says more than a cell does; a reader's verdict counts on the
                words it was given on and on no others; a reader's sheet holds the pattern, its column and ten drawn
                lines with their cells; the credit names what the host asks and links the pinned addresses; the box
                behind a line's “i” says that the row's references are numbers and that they were not read;
  where a fact stands
                a figure of that kind on the page holds AnAge's line back, a figure of another kind does not, and what
                cannot be told holds it back too, unless the page says itself that it found no such figure; an age
                told by pairing or by the grown bird's look holds a maturity back; how two figures stand to each other;
  the tables    the table of the cards says for each card what the row finder and the rule say, a lead is never used, a
                line with two figures of the page differs when one of them does, and the sheet for the translation
                holds every fixed word.

Each fault has one name here: when the archive is refused, the tests that would read it are passed over and say so,
and the test of the pin that refused it is the one that is red.

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import contextlib
import copy
import fractions
import hashlib
import io
import json
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import anage  # noqa: E402
import anage_read  # noqa: E402
import anage_record  # noqa: E402
import anage_rule  # noqa: E402
import anage_stands  # noqa: E402
import anage_table  # noqa: E402

PIN = anage.read_pin()
WORDS = os.path.join(HERE, 'anage-words-approved.txt')
HOST = 'genomics.senescence.info'

# What this file holds on its own account, apart from the rule's and the record's lists.
THE_36 = ('bird page section fact kind shown passage_no entry passage differences book printed_page leaf text_layer_file text_layer_sha256 '
          'page_picture page_picture_sha256 scan whose proved read_on_the_picture second_reading note part source_kind source_revision licence '
          'sentence_sha256 sentence_words longest_shared_run shared_run_words share_in_runs share_in_order close_to_wikipedia shown_as '
          'second_reader').split()
THE_COLUMNS = ('Adult weight (g)', 'Maximum longevity (yrs)', 'Litter/Clutch size', 'Gestation/Incubation (days)', 'Litters/Clutches per year',
               'Female maturity (days)', 'Male maturity (days)')
THE_QUALIFYING = ('Specimen origin', 'Sample size', 'Data quality', 'Source', 'References')
THE_PARTS = {'weight': ('size', 'Its size'), 'life': ('conservation', 'Conservation'), 'clutch': ('nesting', 'Nesting'), 'incubation': ('nesting', 'Nesting'),
             'clutches': ('nesting', 'Nesting'), 'maturity': ('nesting', 'Nesting')}
# The facts whose figure may be followed by a second unit in brackets, and what the brackets hold for some cells: worked
# out by hand, here and nowhere else ('' where no sum gives a second unit).
WITH_A_SECOND_UNIT = ('weight', 'maturity')
SECOND_UNITS = (
    ('weight', '38925', '(about 38.9 kg)'), ('weight', '1000', '(about 1 kg)'), ('weight', '999.9', ''), ('weight', '999', ''), ('weight', '392', ''),
    ('weight', '1004.9', '(about 1 kg)'), ('weight', '1005', '(about 1.01 kg)'), ('weight', '1094.8', '(about 1.09 kg)'), ('weight', '2500', '(about 2.5 kg)'),
    ('weight', '2745.5', '(about 2.75 kg)'), ('weight', '2806.65', '(about 2.81 kg)'), ('weight', '9994.9', '(about 9.99 kg)'), ('weight', '9995', '(about 10 kg)'),
    ('weight', '10050', '(about 10.1 kg)'), ('weight', '99949', '(about 99.9 kg)'), ('weight', '99950', '(about 100 kg)'), ('weight', '111000', '(about 111 kg)'),
    ('weight', '1234567', '(about 1,230 kg)'), ('weight', '1235000', '(about 1,240 kg)'),
    ('maturity', '365', '(1 year)'), ('maturity', '730', '(2 years)'), ('maturity', '1095', '(3 years)'), ('maturity', '3650', '(10 years)'),
    ('maturity', '365000', '(1,000 years)'), ('maturity', '364', ''), ('maturity', '366', ''), ('maturity', '727', ''), ('maturity', '1', ''),
    ('incubation', '365', ''), ('incubation', '730', ''), ('clutch', '365', ''), ('clutches', '730', ''), ('life', '365', ''), ('life', '1000', ''),
)
A_PERSONAL_SOURCE = re.compile(r'pers\. comm\.\Z')
NEVER_SAID = ('average', 'usually', 'about', 'typical', 'normal', 'often', 'around', 'roughly', 'nearly', 'almost', 'up to', 'over ', 'approximately',
              'mean', 'sits', 'sat on', 'brood', 'breed', 'lives', 'adults')

_held = {}


def given(test, name, what):
    path = os.environ.get(name)
    if not path:
        test.fail('%s is not given: set %s to its place (it is in no folder of the build)' % (what, name))
    if not os.path.isfile(path):
        test.fail('%s: no file at the place %s names' % (what, name))
    return path


def a_folder(test):
    """A new folder for a test's own files, in the place ANAGE_WORK names or, without it, in the system's; it is taken
    away file by file when the test ends."""
    top = tempfile.mkdtemp(prefix='anage-test-', dir=os.environ.get('ANAGE_WORK') or None)

    def away():
        for folder, _, files in os.walk(top, topdown=False):
            for name in files:
                os.remove(os.path.join(folder, name))
            os.rmdir(folder)
    test.addCleanup(away)
    return top


def the_archive(test):
    if 'archive' not in _held:
        _held['archive'] = anage.read_bytes(given(test, 'ANAGE_ARCHIVE', 'the archive'))
    return _held['archive']


def the_members(test):
    """The archive's members; a test that needs them is passed over when the archive is not the pinned one."""
    data = the_archive(test)
    if 'members' not in _held:
        try:
            if anage.bytes_problems(data, PIN):
                raise anage.Refused('; '.join(anage.bytes_problems(data, PIN)))
            _held['members'] = anage.members(data, PIN)
        except anage.Refused as e:
            _held['members'] = e
    if isinstance(_held['members'], Exception):
        test.skipTest('the archive is not the pinned one, so nothing is read in it (test_the_archive_is_the_pinned_archive says why)')
    return _held['members']


def the_table(test):
    """The pinned table; a test that needs it is passed over when the archive is refused."""
    path = given(test, 'ANAGE_ARCHIVE', 'the archive')
    if 'table' not in _held:
        try:
            _held['table'] = anage.load(path, PIN, anage_rule.COLUMNS + anage_rule.QUALIFYING)
        except anage.Refused as e:
            _held['table'] = e
    if isinstance(_held['table'], Exception):
        test.skipTest('the archive is refused, so no line is read against it (the tests of the pin say why): %s' % str(_held['table'])[:200])
    return _held['table']


def the_record(test):
    """(the columns, the lines) of the record that is held: the file ANAGE_RECORD names, or what the rule makes today."""
    table = the_table(test)
    if 'record' not in _held:
        if os.environ.get('ANAGE_RECORD'):
            _held['record'] = anage_record.read_tsv(given(test, 'ANAGE_RECORD', 'the record'))
        else:
            _held['record'] = (list(anage_record.COLUMNS), anage_record.record_of(table, PIN))
    return _held['record']


def the_faults(test, word):
    """The facts of the record whose one fault has this word."""
    table = the_table(test)
    _, record = the_record(test)
    if 'faults' not in _held:
        _held['faults'] = anage_record.problems(record, table, PIN)
    return [f for f in _held['faults'] if f['word'] == word]


def said(faults, most=5):
    return '%d: %s' % (len(faults), '; '.join('%s, %s: %s' % (f['bird'], f['fact'], f['says']) for f in faults[:most]))


class OneRow:
    """A table of one bird's row, as the check of the record asks a table."""
    def __init__(self, row):
        self.birds = [row]

    def row(self, key):
        return self.birds[0] if key == self.birds[0][PIN['table']['key']] else None


def cell_of(line):
    """The fact's own cell as a line of the record keeps it."""
    column = line['entry'].split(':', 4)[4]
    return anage_record.cells_of(line['passage'], column)['cells'][column]


def own_second_unit(fid, cell):
    """What stands in the brackets after a cell's number, by sums of whole numbers made here; '' where no sum gives any."""
    if fid == 'maturity' and cell.isdigit() and int(cell) > 0 and int(cell) % 365 == 0:
        years = int(cell) // 365
        return '%s year%s' % ('{:,}'.format(years), '' if years == 1 else 's')
    if fid == 'weight' and fractions.Fraction(cell) >= 1000:
        kg = fractions.Fraction(cell) / 1000
        places = 2                                   # the digits after the point that three digits that count leave
        while kg * 10 ** places >= 1000:
            places -= 1
        n = (kg * 10 ** places + fractions.Fraction(1, 2)).__floor__()
        if places <= 0:
            return 'about %s kg' % '{:,}'.format(n * 10 ** -places)
        digits = str(n).rjust(places + 1, '0')
        return 'about %s kg' % ('{:,}'.format(int(digits[:-places])) + ('.' + digits[-places:]).rstrip('0').rstrip('.'))
    return ''


def said_by(main, *argv):
    """(the exit, what was printed) of a command of this folder."""
    words = io.StringIO()
    with contextlib.redirect_stdout(words), contextlib.redirect_stderr(words):
        code = main(list(argv))
    return code, words.getvalue()


class ThePin(unittest.TestCase):
    def test_the_archive_is_the_pinned_archive(self):
        data = the_archive(self)
        self.assertEqual(anage.bytes_problems(data, PIN), [])
        self.assertEqual(sorted(anage.members(data, PIN)), sorted(PIN['members']))

    def test_the_release_is_the_pinned_release(self):
        got = the_members(self)
        self.assertEqual(anage.release_problems(got[PIN['release']['read_in']], PIN), [])

    def test_the_table_has_the_shape_the_pin_names(self):
        got = the_members(self)
        table = anage.parse(got[PIN['table']['member']], PIN)
        self.assertEqual(anage.shape_problems(table, PIN, THE_COLUMNS + THE_QUALIFYING), [])
        self.assertEqual(table.header[0], 'HAGRID')
        self.assertTrue(all(re.fullmatch(r'[0-9]{5}', r['HAGRID']) for r in table.rows), 'a key is not five figures')

    def test_the_terms_stand_where_the_pin_says(self):
        legal = anage.read_bytes(given(self, 'ANAGE_LEGAL_PAGE', 'the page that states the licence'))
        download = anage.read_bytes(given(self, 'ANAGE_DOWNLOAD_PAGE', 'the page that offers the file'))
        self.assertEqual(anage.terms_problems(PIN, legal, download), [])
        self.assertIn('Creative Commons Attribution 3.0', PIN['licence']['stated_at']['sentence'])
        self.assertEqual((PIN['licence']['name'], PIN['licence']['full_name']), ('CC BY 3.0', 'Creative Commons Attribution 3.0 Unported'))

    def test_the_hosts_own_sentences_on_its_copyright_stand_where_the_pin_says(self):
        legal = anage.read_bytes(given(self, 'ANAGE_LEGAL_PAGE', 'the page that states the licence'))
        self.assertEqual(anage.copyright_problems(PIN, legal), [])
        held = PIN['licence']['copyright']
        self.assertTrue(any('copyrighted' in s and 'AnAge' in s for s in held['sentences']), 'no sentence that says the data sheets of AnAge are copyrighted')
        self.assertTrue(any(s.startswith('Copyright') and held['holder'] in s for s in held['sentences']), 'no sentence that names the holder')
        self.assertTrue(any('Creative Commons' in s for s in held['sentences']), 'no sentence that sends to the licence')
        self.assertEqual(anage.copyright_problems(dict(PIN, licence={k: v for k, v in PIN['licence'].items() if k != 'copyright'}), legal),
                         ['the pin does not keep the host’s sentences on its copyright'])

    def test_the_reader_names_each_thing_that_is_not_the_pinned_one(self):
        data, got = the_archive(self), the_members(self)
        path = given(self, 'ANAGE_ARCHIVE', 'the archive')
        legal = anage.read_bytes(given(self, 'ANAGE_LEGAL_PAGE', 'the host’s page on its terms'))
        download = anage.read_bytes(given(self, 'ANAGE_DOWNLOAD_PAGE', 'the host’s page of its files'))
        note, member = got[PIN['release']['read_in']], got[PIN['table']['member']]
        table = the_table(self)
        if (anage.bytes_problems(data, PIN) or anage.release_problems(note, PIN) or anage.shape_problems(table, PIN)
                or anage.terms_problems(PIN, legal, download) or anage.copyright_problems(PIN, legal)):
            self.skipTest('the pin and the files given do not agree as they are (the other tests of the pin say where)')

        def pin(*path, to):
            """The pin with one thing of it changed."""
            changed = copy.deepcopy(PIN)
            at = changed
            for k in path[:-1]:
                at = at[k]
            at[path[-1]] = to(at[path[-1]]) if callable(to) else to
            return changed

        def refused(what, *given):
            with self.assertRaises(anage.Refused) as no:
                what(*given)
            return str(no.exception)

        def more(n):
            return n + 1
        # the archive and its members
        for said, begins in ((anage.bytes_problems(data, pin('file', 'bytes', to=more)), 'the archive has '),
                             (anage.bytes_problems(data, pin('file', 'sha256', to='0' * 64)), 'the archive’s SHA-256 is '),
                             (anage.bytes_problems(data + b' ', PIN)[:1], 'the archive has ')):
            self.assertEqual([s[:len(begins)] for s in said], [begins])
        table_member = PIN['table']['member']
        self.assertIn('the pin names', refused(anage.members, data, pin('members', to=lambda m: dict(m, **{'another.txt': m[table_member]}))))
        self.assertIn('is not the pinned one', refused(anage.members, data, pin('members', table_member, 'bytes', to=more)))
        self.assertIn('is not the pinned one', refused(anage.members, data, pin('members', table_member, 'sha256', to='0' * 64)))
        self.assertIn('cannot be read', refused(anage.members, b'no archive', PIN))
        # the release
        for mine, n in (('title_there', 1), ('name', 1), ('build', 1), ('date_as_given', 2), ('entries_as_given', 1), ('day', 1), ('says_of_the_keys', 1)):
            said = anage.release_problems(note, pin('release', mine, to=lambda v: v + ' and more'))
            self.assertEqual(len(said), n, 'the release: %s: %s' % (mine, said))
        self.assertEqual(anage.release_of(b'<html><body>nothing</body></html>'), {'title': '', 'name': '', 'build': '', 'date': '', 'entries': '', 'text': 'nothing'})
        self.assertEqual([anage.day_of(d) for d in ('July 3, 2023', 'Quintember 3, 2023', '3 July 2023', 'December 31, 1999')], ['2023-07-03', '', '', '1999-12-31'])
        self.assertIn('the pin’s day', refused(anage.load, path, pin('release', 'day', to='2000-01-01')))
        # the table
        sep, end = PIN['table']['separator'], PIN['table']['line_end']
        self.assertEqual((anage.parse(b'', PIN).header, anage.parse(b'', PIN).rows), ([], []))
        self.assertIn('line 3 of the table has 1 cells, its first line 2', refused(anage.parse, ('a%sb%sc%sd%se%s' % (sep, end, sep, end, end)).encode('ascii'), PIN))
        for said, begins in ((anage.shape_problems(table, pin('table', 'columns', to=more)), 'the table has %d columns' % len(table.header)),
                             (anage.shape_problems(table, pin('table', 'key', to='Another key')), 'the first column is not Another key'),
                             (anage.shape_problems(table, pin('table', 'rows', to=more)), 'the table has %d rows, the pin says' % len(table.rows)),
                             (anage.shape_problems(table, pin('table', 'birds', 'rows', to=more)), 'the table has %d rows of Class Aves' % len(table.birds)),
                             (anage.shape_problems(table, PIN, ['No such column']), 'the table has no column “No such column”')):
            self.assertEqual([s[:len(begins)] for s in said], [begins])
        lines = member.split(end.encode('ascii'))
        twice = anage.shape_problems(anage.parse(end.encode('ascii').join(lines[:2] + lines[1:]), PIN), PIN)
        self.assertIn('1 keys stand in more than one row (the first: %s)' % table.rows[0][PIN['table']['key']], twice)
        self.assertIn('rows of Class Aves, the pin says', refused(anage.load, path, pin('table', 'birds', 'rows', to=more)))
        bird = table.birds[0]
        self.assertIs(table.row(bird[PIN['table']['key']]), bird)
        self.assertIsNone(table.row('no such key'))
        # the two pages
        self.assertEqual([s[:54] for s in anage.terms_problems(PIN, legal + b' ', download)], ['the page that states the licence is not the pinned pag'])
        self.assertEqual([s[:52] for s in anage.terms_problems(PIN, legal, download + b' ')], ['the page that offers the file is not the pinned page'])
        for changed, holds in ((pin('licence', 'stated_at', 'line', to=99999), 'line 99999 does not hold the pinned sentence'),
                               (pin('credit', 'the_host_asks', 'url', to='https://example.org/'), 'the pin reads the host’s wish for a credit on another page than the licence'),
                               (pin('credit', 'the_host_asks', 'line', to=more), 'does not hold the pinned sentence'),
                               (pin('licence', 'stated_at', 'links_there', to='https://example.org/licence'), 'the licence’s line does not link https://example.org/licence'),
                               (pin('offered_by', 'sentences', to=['no such sentence']), 'the page that offers the file: line')):
            said = anage.terms_problems(changed, legal, download)
            self.assertTrue(said and all(holds in s for s in said), 'the terms: %s: %s' % (holds, said))
        for changed, says in ((pin('licence', 'copyright', 'url', to='https://example.org/'), 'the pin reads the host’s copyright on another page than the licence'),
                              (pin('licence', 'copyright', 'holder', to='Another holder'), 'the holder the pin names is in none of the sentences it keeps'),
                              (pin('licence', 'copyright', 'holder', to=''), 'the holder the pin names is in none of the sentences it keeps'),
                              (pin('licence', 'copyright', to=None), 'the pin does not keep the host’s sentences on its copyright')):
            self.assertEqual(anage.copyright_problems(changed, legal), [says])

    def test_the_pin_keeps_what_a_data_set_needs(self):
        time, digest, day = r'20[0-9]{2}-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z', r'[0-9a-f]{64}', r'20[0-9]{2}-[01][0-9]-[0-3][0-9]'
        fetched = {'the file': PIN['file'], 'the page that offers it': PIN['offered_by'], 'the page that states the licence': PIN['licence']['stated_at']}
        for what, f in fetched.items():
            self.assertTrue(f.get('url', '').startswith('https://%s/' % HOST), '%s: no address on the host' % what)
            self.assertRegex(f.get('requested', ''), time + r'\Z', '%s: no time of its request' % what)
            self.assertIsInstance(f.get('bytes'), int, '%s: no number of bytes' % what)
            self.assertRegex(f.get('sha256', ''), digest + r'\Z', '%s: no SHA-256' % what)
        self.assertRegex(PIN['robots'].get('requested', ''), time + r'\Z', 'the robots file: no time of its request')
        for name, m in PIN['members'].items():
            self.assertIsInstance(m.get('bytes'), int, name)
            self.assertRegex(m.get('sha256', ''), digest + r'\Z', name)
        for key in ('name', 'build', 'date_as_given', 'day', 'read_in'):
            self.assertTrue(PIN['release'].get(key), 'the release: no %s' % key)
        self.assertIn(PIN['release']['read_in'], PIN['members'])
        self.assertIn(PIN['table']['member'], PIN['members'])
        lic = PIN['licence']
        self.assertTrue(lic['name'] and lic['stated_at'].get('sentence') and isinstance(lic['stated_at'].get('line'), int))
        self.assertTrue(lic['deed'].startswith('https://creativecommons.org/licenses/'))
        self.assertRegex(lic.get('terms_read', ''), day + r'\Z', 'the day the terms were read')
        asks = PIN['credit']['the_host_asks']
        self.assertTrue(asks.get('sentences') and isinstance(asks.get('line'), int) and asks['url'] == lic['stated_at']['url'])
        self.assertTrue(PIN['credit']['address'].startswith('https://%s/' % HOST))
        self.assertTrue(PIN['offered_by'].get('sentences') and isinstance(PIN['offered_by'].get('line'), int))


class TheRows(unittest.TestCase):
    def test_no_row_no_fact(self):
        table = the_table(self)
        some = next(r for r in table.birds if r['Genus'] == 'Podiceps' and r['Species'] == 'nigricollis')
        self.assertEqual(anage.row_for(table, 'Podiceps nigricollis'), (some, anage.FOUND))
        pheasant = anage.row_for(table, 'Phasianus colchicus')[0]
        self.assertIsNotNone(pheasant, 'the species of the name of three words has a row, which makes the next line a test')
        self.assertEqual(anage.name_of(anage.row_for(table, 'Chen caerulescens')[0]), 'Chen caerulescens')
        for name, why in (('Phasianus colchicus versicolor', anage.THREE_WORDS), ('Anser caerulescens atlanticus', anage.THREE_WORDS),
                          ('Anser caerulescens', anage.NO_ROW), ('Podiceps Nigricollis', anage.NO_ROW), ('podiceps nigricollis', anage.NO_ROW),
                          ('Podiceps  nigricollis', anage.NOT_A_NAME), ('Podiceps nigricollis ', anage.NOT_A_NAME), ('Podiceps', anage.NOT_A_NAME),
                          ('Podicipes nigricollis', anage.NO_ROW), ('Xus nigricollis', anage.NO_ROW), ('Podiceps nigricolli', anage.NO_ROW)):
            self.assertEqual(anage.row_for(table, name), (None, why), name)
        other = next(r for r in table.rows if r['Class'] == 'Mammalia')
        self.assertEqual(anage.row_for(table, anage.name_of(other)), (None, anage.NO_ROW), 'a row of another class is taken for a bird’s')
        twice = anage.Table(table.header, table.rows + [dict(some, HAGRID='99999')], PIN)
        self.assertEqual(anage.row_for(twice, 'Podiceps nigricollis'), (None, anage.TWO_ROWS))
        lead = anage.nearest(table, 'Phasianus colchicus versicolor')
        self.assertEqual((lead['key'], lead['name']), (pheasant['HAGRID'], 'Phasianus colchicus'), 'the lead of a name of three words is its species’ row')
        self.assertEqual(anage.nearest(table, 'Anser caerulescens')['name'], 'Chen caerulescens', 'the lead of a name under another genus')

    def test_every_line_rests_on_the_row_of_its_bird(self):
        _, record = the_record(self)
        self.assertTrue(record, 'the record holds no line')
        self.assertEqual(the_faults(self, 'row'), [], said(the_faults(self, 'row')))


class TheRecord(unittest.TestCase):
    def test_the_record_is_in_the_builds_columns(self):
        head, record = the_record(self)
        self.assertEqual(list(head), THE_36)
        self.assertTrue(all(set(r) == set(THE_36) for r in record))
        self.assertEqual(the_faults(self, 'form'), [], said(the_faults(self, 'form')))
        self.assertEqual({r['kind'] for r in record}, {'ds'})
        self.assertEqual({r['source_kind'] for r in record}, {'dataset'})
        table = the_table(self)
        row = next(r for r in table.birds if anage_rule.write('weight', r)['line'])
        made = anage_rule.write('weight', row)
        self.assertEqual([r['second_reader'] for r in anage_record.rows_of(made, row, PIN, read={})], ['the pattern “weight”: not read yet'])
        # without `read` the record says what the build's own file of readings holds for the pattern today
        self.assertEqual([r['second_reader'] for r in anage_record.rows_of(made, row, PIN)], [anage_record.read_words('weight', anage_record.readings())])
        on_these_words = {'round': '7', 'read_sha256': hashlib.sha256(anage_rule.PATTERNS['weight'].encode('utf-8')).hexdigest()}
        self.assertEqual([r['second_reader'] for r in anage_record.rows_of(made, row, PIN, read={'weight': dict(on_these_words, verdict='true')})],
                         ['the pattern “weight”: true (round 7)'])
        self.assertEqual([r['second_reader'] for r in anage_record.rows_of(made, row, PIN, read={'weight': dict(on_these_words, verdict='false')})],
                         ['the pattern “weight”: not read yet'], 'a pattern that was read and not found true counts as read')
        self.assertEqual(anage_record.cells_words([('Source', ''), ('References', '12')]), 'Source: (empty); References: 12')
        named = anage_record.record_of(table, PIN, names=['Qqqqqqqq zzzzzzzz', anage.name_of(row)], read={'weight': dict(on_these_words, verdict='true')})
        self.assertEqual({r['bird'] for r in named}, {anage.name_of(row)}, 'the record of the birds named is the record of other birds, or of a name without a row')
        self.assertEqual({r['second_reader'] for r in named if r['fact'] == 'anage-weight'}, {'the pattern “weight”: true (round 7)'})

    def test_a_line_names_the_pinned_release_and_another_release_refuses_every_line(self):
        table = the_table(self)
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'release'), [], said(the_faults(self, 'release')))
        other = copy.deepcopy(PIN)
        other['release']['build'] = str(int(PIN['release']['build']) + 1)
        refused = anage_record.problems(record, table, other)
        facts = {(r['bird'], r['fact']) for r in record}
        self.assertEqual(len(refused), len(facts), 'a pin of another build lets %d of %d facts stand' % (len(facts) - len(refused), len(facts)))
        self.assertEqual({f['word'] for f in refused}, {'release'})

    def test_every_recorded_cell_is_the_cell_of_the_pinned_file(self):
        self.assertEqual(the_faults(self, 'cell'), [], said(the_faults(self, 'cell')))

    def test_the_check_gives_each_fault_of_a_record_its_word(self):
        table = the_table(self)
        W, CLUTCH, HEN, COCK, LIFE = 'Adult weight (g)', 'Litter/Clutch size', 'Female maturity (days)', 'Male maturity (days)', 'Maximum longevity (yrs)'
        whole, many = re.compile(r'[1-9][0-9]*\Z'), ('medium', 'large', 'huge')

        def a_row(want):
            return next(r for r in table.birds if r['Data quality'] in ('acceptable', 'high') and want(r))

        def lines_of(fid, row, in_file=None, cells=None):
            """The record of a fact as the rule writes it of `row`, with the cells of `in_file` in its passages."""
            made, in_file = anage_rule.write(fid, row), in_file or row
            if made['line'] is None:
                self.skipTest('the rule writes no line for a bird of this test (the tests of the rule say why)')
            made = dict(made, cells=cells or [(c, in_file[c]) for c, _ in made['cells']],
                        qualifying=[(c, 'a personal communication' if c == 'Source' and A_PERSONAL_SOURCE.search(in_file[c]) else in_file[c]) for c, _ in made['qualifying']])
            return anage_record.rows_of(made, in_file, PIN, read={})

        def with_(lines, n=None, **cells):
            return [dict(r, **cells) if n in (None, i) else dict(r) for i, r in enumerate(lines)]

        def swap(lines, column, old, new, n=None):
            for i, r in enumerate(lines):
                if n in (None, i):
                    self.assertIn(old, r[column], 'a case of this test changes nothing')
            return [dict(r, **{column: r[column].replace(old, new)}) if n in (None, i) else dict(r) for i, r in enumerate(lines)]

        def faults(lines, row):
            return [(f['fact'], f['word']) for f in anage_record.problems(lines, OneRow(row), PIN, read={})]

        full = a_row(lambda r: r[W] and r[LIFE] and r['Specimen origin'] == 'wild' and r['Sample size'] in many and whole.match(r[CLUTCH]) and r[CLUTCH] != '1'
                     and whole.match(r[HEN]) and whole.match(r[COCK]) and r[HEN] != r[COCK])
        same = a_row(lambda r: whole.match(r[HEN]) and r[HEN] == r[COCK])
        hen = a_row(lambda r: whole.match(r[HEN]) and r[COCK] == '')
        one_egg = a_row(lambda r: r[CLUTCH] == '1')
        nowhere = a_row(lambda r: r[LIFE] and r['Specimen origin'] == 'unknown' and r['Sample size'] in many)
        caged = a_row(lambda r: r[LIFE] and r['Specimen origin'] == 'captivity' and r['Sample size'] in many)
        few = a_row(lambda r: r[LIFE] and r['Specimen origin'] == 'wild' and r['Sample size'] in ('tiny', 'small'))
        # a second unit: a bird of 1,000 g or more and one under it, a hen of whole years and one of other days; a source that is a person
        heavy = a_row(lambda r: whole.match(r[W]) and int(r[W]) >= 2000)
        light = a_row(lambda r: whole.match(r[W]) and int(r[W]) < 1000)
        in_years = a_row(lambda r: whole.match(r[HEN]) and r[COCK] == '' and int(r[HEN]) % 365 == 0)
        in_days = a_row(lambda r: whole.match(r[HEN]) and r[COCK] == '' and int(r[HEN]) % 365 != 0)
        told_by_a_person = a_row(lambda r: A_PERSONAL_SOURCE.search(r['Source']) and r[W])
        key, name = full[PIN['table']['key']], anage.name_of(full)
        weight, life, clutch, both = (lines_of(fid, full) for fid in ('weight', 'life', 'clutch', 'maturity'))
        for lines, row in ((weight + life + clutch + both, full), (lines_of('maturity', same), same), (lines_of('maturity', hen), hen),
                           (lines_of('clutch', one_egg), one_egg), (lines_of('life', nowhere), nowhere), (lines_of('life', caged), caged), (lines_of('life', few), few),
                           (lines_of('weight', heavy), heavy), (lines_of('weight', light), light), (lines_of('maturity', in_years), in_years),
                           (lines_of('maturity', in_days), in_days), (lines_of('weight', told_by_a_person), told_by_a_person), (lines_of('incubation', full), full)):
            if faults(lines, row):
                self.skipTest('the record the rule makes of a bird of this test does not hold (the tests of the record say why)')
        self.assertEqual((len(weight), len(both)), (1, 2))

        def brackets(lines):
            """The first second unit of a line as it stands there: a space, and the brackets with what they hold."""
            found = re.search(r' \([^()]*\)', lines[0]['shown'])
            self.assertTrue(found, 'a line of this test has no second unit, and a case of this test changes nothing')
            return found.group(0)

        def of(row, **cells):
            return dict(row, **{c.replace('_', ' '): v for c, v in cells.items()})
        cock_only = dict(hen, **{HEN: '', COCK: hen[HEN]})
        for what, lines, row, word in (
                # the form of a line
                ('another kind', with_(weight, kind='fig'), full, 'form'),
                ('another kind of source', with_(weight, source_kind='wikipedia'), full, 'form'),
                ('another licence', with_(weight, licence='CC0'), full, 'form'),
                ('another address', with_(weight, scan='https://example.org/dataset.zip'), full, 'form'),
                ('two lines of one fact that say two things', with_(both, 1, shown=both[1]['shown'] + ' '), full, 'form'),
                ('an entry that is no place', with_(weight, entry='anage:15:%s:%s' % (key, W)), full, 'form'),
                ('an entry of another data set', swap(weight, 'entry', 'ds:anage:', 'ds:another:'), full, 'form'),
                ('a passage of another form', with_(weight, passage='AnAge says so.'), full, 'form'),
                ('a passage that begins with another column', swap(weight, 'passage', '%s: ' % W, 'Weight: '), full, 'form'),
                ('a passage without a qualifying cell', swap(weight, 'passage', '; Sample size: ', '; Sample: '), full, 'form'),
                ('another file’s SHA-256', with_(weight, text_layer_sha256='0' * 64), full, 'form'),
                ('two lines numbered alike', with_(both, 1, passage_no='1 of 2'), full, 'form'),
                ('one line numbered as the second', with_(weight, passage_no='2 of 1'), full, 'form'),
                ('no word on the pattern', with_(weight, note='a line'), full, 'form'),
                ('a reading that was not made', with_(weight, second_reader='the pattern “weight”: true (round 1)'), full, 'form'),
                ('no word on the pinned file', with_(weight, proved=''), full, 'form'),
                # the row
                ('a key the file does not have', swap(swap(swap(weight, 'entry', ':%s:' % key, ':99999:'), 'passage', 'entry %s ' % key, 'entry 99999 '),
                                                      'book', 'entry %s' % key, 'entry 99999'), full, 'row'),
                ('a line said of another bird', with_(weight, bird='Another bird'), full, 'row'),
                ('a passage that names another bird', swap(weight, 'passage', '(%s)' % name, '(Another bird)'), full, 'row'),
                ('a passage of another key than the entry’s', swap(weight, 'passage', 'entry %s ' % key, 'entry 99999 '), full, 'row'),
                # the columns and the part
                ('a column that is not named', swap(swap(weight, 'entry', W, 'Body mass (g)'), 'passage', '%s: ' % W, 'Body mass (g): '), full, 'column'),
                ('one column twice', swap(swap(both, 'entry', COCK, HEN, 1), 'passage', '%s: ' % COCK, '%s: ' % HEN, 1), full, 'column'),
                ('another part of the page', with_(weight, part='fun'), full, 'part'),
                ('the longest life among the fun facts', with_(life, part='fun'), full, 'part'),
                # a person named as the source
                ('a person’s name in the record', swap(lines_of('weight', told_by_a_person), 'passage', 'Source: a personal communication',
                                                      'Source: %s' % told_by_a_person['Source']), told_by_a_person, 'person'),
                ('“a personal communication” where the file names none', swap(weight, 'passage', '; Source: %s; ' % (full['Source'] or '(empty)'),
                                                                             '; Source: a personal communication; '), full, 'cell'),
                # the cells
                ('a qualifying cell that is not the file’s', swap(weight, 'passage', 'Data quality: %s' % full['Data quality'], 'Data quality: low'), full, 'cell'),
                ('a cell that is not the file’s', weight, of(full, **{W: full[W] + '1'}), 'cell'),
                ('one line where the row has two figures', with_(both[:1], passage_no='1 of 1'), full, 'cell'),
                # the rating, the count, the place, the hedge
                ('a row rated low', lines_of('weight', full, of(full, Data_quality='low')), of(full, Data_quality='low'), 'quality'),
                ('a row rated questionable', lines_of('life', full, of(full, Data_quality='questionable')), of(full, Data_quality='questionable'), 'quality'),
                ('a count with a fraction', lines_of('clutch', full, of(full, **{CLUTCH: '4.5'})), of(full, **{CLUTCH: '4.5'}), 'count'),
                ('“in the wild” of a captive bird', lines_of('life', full, of(full, Specimen_origin='captivity')), of(full, Specimen_origin='captivity'), 'origin'),
                ('“in the wild” of an unknown origin', lines_of('life', full, of(full, Specimen_origin='unknown')), of(full, Specimen_origin='unknown'), 'origin'),
                ('no place of a wild bird', lines_of('life', nowhere, of(nowhere, Specimen_origin='wild')), of(nowhere, Specimen_origin='wild'), 'origin'),
                ('“in captivity” of an unknown origin', lines_of('life', caged, of(caged, Specimen_origin='unknown')), of(caged, Specimen_origin='unknown'), 'origin'),
                ('no “at least” of a tiny sample', lines_of('life', full, of(full, Sample_size='tiny')), of(full, Sample_size='tiny'), 'hedge'),
                ('“at least” of a large sample', lines_of('life', few, of(few, Sample_size='large')), of(few, Sample_size='large'), 'hedge'),
                # the line itself
                ('words of no pattern', with_(weight, shown='AnAge says 5 g.'), full, 'line'),
                ('an origin no pattern is for', lines_of('life', nowhere, of(nowhere, Specimen_origin='zoo')), of(nowhere, Specimen_origin='zoo'), 'line'),
                ('a sample no pattern is for', lines_of('life', nowhere, of(nowhere, Sample_size='vast')), of(nowhere, Sample_size='vast'), 'line'),
                ('a cell of nought', lines_of('weight', full, of(full, **{W: '0'})), of(full, **{W: '0'}), 'line'),
                ('a cell that is no number', lines_of('weight', full, of(full, **{W: 'about 5'})), of(full, **{W: 'about 5'}), 'line'),
                ('one figure for two that differ', lines_of('maturity', same, of(same, **{COCK: same[COCK] + '1'})), of(same, **{COCK: same[COCK] + '1'}), 'line'),
                ('two figures for two that are one', lines_of('maturity', full, of(full, **{COCK: full[HEN]})), of(full, **{COCK: full[HEN]}), 'line'),
                ('the hen’s line for the cock’s figure', lines_of('maturity', hen, cock_only, cells=[(COCK, cock_only[COCK])]), cock_only, 'line'),
                ('another figure than the cell’s', lines_of('weight', full, of(full, **{W: '1' + full[W]})), of(full, **{W: '1' + full[W]}), 'line'),
                ('“eggs” of one egg', swap(lines_of('clutch', one_egg), 'shown', ' egg.', ' eggs.'), one_egg, 'line'),
                ('a second unit after a fact that has none', swap(lines_of('incubation', full), 'shown', '.', ' (1 year).'), full, 'line'),
                # the second unit
                ('kilograms of another sum', swap(lines_of('weight', heavy), 'shown', ' (about ', ' (about 1'), heavy, 'second'),
                ('kilograms without “about”', swap(lines_of('weight', heavy), 'shown', ' (about ', ' ('), heavy, 'second'),
                ('grams in the brackets', swap(lines_of('weight', heavy), 'shown', ' kg).', ' g).'), heavy, 'second'),
                ('no kilograms of a heavy bird', swap(lines_of('weight', heavy), 'shown', brackets(lines_of('weight', heavy)), ''), heavy, 'second'),
                ('kilograms of a light bird', swap(lines_of('weight', light), 'shown', ' g.', ' g (about 1 kg).'), light, 'second'),
                ('years of another sum', swap(lines_of('maturity', in_years), 'shown', ' (', ' (1'), in_years, 'second'),
                ('“about” before whole years', swap(lines_of('maturity', in_years), 'shown', ' (', ' (about '), in_years, 'second'),
                ('no years of whole years', swap(lines_of('maturity', in_years), 'shown', brackets(lines_of('maturity', in_years)), ''), in_years, 'second'),
                ('years of days that are no whole years', swap(lines_of('maturity', in_days), 'shown', ' for females', ' (%d years) for females' % (int(in_days[HEN]) // 365 + 2)),
                 in_days, 'second')):
            self.assertEqual(faults(lines, row), [(lines[0]['fact'], word)], 'the check does not name the fault of %s' % what)
        self.assertIn('; Source: a personal communication; ', lines_of('weight', told_by_a_person)[0]['passage'])
        self.assertEqual(anage_record.ORDER, ('form', 'release', 'row', 'column', 'part', 'person', 'cell', 'quality', 'count', 'origin', 'hedge', 'line', 'second'))
        self.assertEqual(faults(with_(weight, fact='anage-wingspan'), full), [('anage-wingspan', 'column')], 'a fact that is none of the six')
        self.assertEqual(anage_record.one_fault(with_(both, 1, bird='Another bird'), OneRow(full), PIN, {})[0], 'form', 'two lines of one fact, of two birds')
        self.assertEqual(anage_record.place_of('ds:anage:15:00001:A column: of two'), ('anage', '15', '00001', 'A column: of two'))
        for entry in ('fig:anage:15:00001:x', 'ds:anage:15:00001', 'ds:anage::00001:x', ''):
            self.assertIsNone(anage_record.place_of(entry), entry)
        self.assertEqual(anage_record.cells_of(weight[0]['passage'], W),
                         {'build': str(PIN['release']['build']), 'key': key, 'name': name, 'cells': {c: full[c] for c in (W,) + anage_record.QUALIFYING}})

    def test_a_line_rests_only_on_the_columns_named(self):
        table = the_table(self)
        self.assertEqual(the_faults(self, 'column'), [], said(the_faults(self, 'column')))
        self.assertEqual(tuple(anage_rule.COLUMNS), THE_COLUMNS)
        self.assertEqual(tuple(anage_rule.QUALIFYING), THE_QUALIFYING)
        # the rule is given rows that hold the named columns and no other: it must write what it writes of the whole rows
        for row in table.birds:
            only = {c: row[c] for c in THE_COLUMNS + THE_QUALIFYING}
            try:
                narrow = [(f, m['line']) for f, m in anage_rule.lines(only)]
            except KeyError as e:
                self.fail('the rule reads the column %s, which is not one of the named' % e)
            self.assertEqual(narrow, [(f, m['line']) for f, m in anage_rule.lines(row)], row['HAGRID'])

    def test_no_line_from_a_row_rated_low_or_questionable(self):
        table = the_table(self)
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'quality'), [], said(the_faults(self, 'quality')))
        rated = {q: {r['HAGRID'] for r in table.birds if r['Data quality'] == q} for q in ('low', 'questionable')}
        self.assertTrue(rated['low'] and rated['questionable'], 'the file has no row of such a rating, and this test holds nothing')
        used = {r['entry'].split(':')[3] for r in record}
        self.assertEqual(sorted(used & (rated['low'] | rated['questionable'])), [])

    def test_a_filled_cell_gives_a_line_and_an_empty_one_gives_none(self):
        table = the_table(self)
        counted, seen = ('clutch', 'incubation', 'clutches', 'maturity'), set()
        for row in table.birds:
            if row['Data quality'] not in ('acceptable', 'high'):
                continue
            for fid in anage_rule.FACT_IDS:
                columns = anage_rule.fact(fid)[3]
                filled = [(c, row[c]) for c in columns if row[c] != '']
                if fid in counted and any('.' in cell for _, cell in filled):
                    continue        # a count with a fraction: the test of fractions holds it
                made = anage_rule.write(fid, row)
                if not filled:
                    self.assertEqual((made['line'], made['why'], made['detail'], made['says']), (None, 'empty', '', 'the cell is empty'), '%s %s' % (anage.name_of(row), fid))
                else:
                    self.assertTrue(made['line'], 'no line though a cell is filled: %s %s' % (anage.name_of(row), fid))
                    self.assertEqual(made['cells'], filled, 'the line does not rest on the filled cells, each once: %s %s' % (anage.name_of(row), fid))
                seen.add('none' if not filled else 'all' if len(filled) == len(columns) else 'one of two')
        self.assertEqual(seen, {'none', 'all', 'one of two'}, 'the file has no bird of each sort, and this test holds less than it says')
        # what the pinned file does not have: a cell that is no plain number above nought, a word the rule does not know
        good = next(r for r in table.birds if all(anage_rule.write(fid, r)['line'] for fid in anage_rule.FACT_IDS))
        weight = anage_rule.fact('weight')[3][0]
        for cell in ('about 5', '0', '0.0', '-3', '1e3', '05', '.5', '5 g'):
            made = anage_rule.write('weight', dict(good, **{weight: cell}))
            self.assertEqual((made['line'], made['why'], made['detail']), (None, 'shape', cell))
        for column, word, why in (('Specimen origin', 'zoo', 'origin'), ('Sample size', 'vast', 'sample')):
            made = anage_rule.write('life', dict(good, **{column: word}))
            self.assertEqual((made['line'], made['why'], made['detail']), (None, why, word))
            self.assertTrue(anage_rule.write('weight', dict(good, **{column: word}))['line'], '“%s” is asked of a fact it does not shape' % column)

    def test_a_count_with_a_fraction_gives_no_line(self):
        table = the_table(self)
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'count'), [], said(the_faults(self, 'count')))
        with_fraction = [r for r in table.birds if '.' in r['Litter/Clutch size'] or '.' in r['Litters/Clutches per year']]
        self.assertTrue(with_fraction, 'the file has no count with a fraction, and this test holds nothing')
        for r in record:
            if r['fact'] in ('anage-clutch', 'anage-clutches', 'anage-incubation', 'anage-maturity'):
                self.assertRegex(cell_of(r), r'\A[0-9]+\Z', '%s %s' % (r['bird'], r['fact']))
        told = 0
        for r in with_fraction:
            for fid, column in (('clutch', 'Litter/Clutch size'), ('clutches', 'Litters/Clutches per year')):
                if '.' in r[column] and r['Data quality'] in ('acceptable', 'high'):
                    made = anage_rule.write(fid, r)
                    self.assertEqual((made['line'], made['why'], made['detail']), (None, 'fraction', r[column]), 'the reason does not keep the cell (%s)' % anage.name_of(r))
                    self.assertIn('(%s)' % r[column], made['says'])
                    told += 1
        self.assertTrue(told, 'no row that may give a line has a count with a fraction, and the reason is held by nothing')

    def test_the_longest_life_says_where_only_as_the_origin_cell_says(self):
        table = the_table(self)
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'origin'), [], said(the_faults(self, 'origin')))
        seen = set()
        for r in record:
            origin = table.row(r['entry'].split(':')[3])['Specimen origin'] if table.row(r['entry'].split(':')[3]) else ''
            if r['fact'] == 'anage-life':
                seen.add(origin)
        self.assertEqual(seen, {'wild', 'captivity', 'unknown'}, 'the record has no longest life of each origin, and this test holds less than it says')

    def test_a_tiny_or_small_sample_says_at_least(self):
        table = the_table(self)
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'hedge'), [], said(the_faults(self, 'hedge')))
        samples = {table.row(r['entry'].split(':')[3])['Sample size'] for r in record if r['fact'] == 'anage-life' and table.row(r['entry'].split(':')[3])}
        self.assertTrue({'tiny', 'small', 'medium', 'large'} <= samples, 'the record has no longest life of each sample, and this test holds less than it says')

    def test_every_line_is_what_its_pattern_makes_of_its_cells(self):
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'line'), [], said(the_faults(self, 'line')))
        self.assertEqual({r['fact'] for r in record}, {'anage-%s' % f for f in anage_rule.FACT_IDS}, 'not each of the six facts has a line')

    def test_a_second_unit_is_the_fixed_sum_of_its_cell_and_stands_nowhere_else(self):
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'second'), [], said(the_faults(self, 'second')))
        for fid, cell, want in SECOND_UNITS:
            self.assertEqual(anage_rule.also(fid, cell), (' ' + want) if want else '', 'the second unit of %s as a %s' % (cell, fid))
            self.assertEqual(anage_record.second_of('anage-' + fid, cell), want[1:-1], 'the check’s own sum of %s as a %s' % (cell, fid))
            self.assertEqual(own_second_unit(fid, cell), want[1:-1], 'this file’s own sum of %s as a %s' % (cell, fid))
        self.assertEqual((anage_rule.ALSO, anage_rule.DAYS_IN_A_YEAR, anage_rule.GRAMS_IN_A_KILOGRAM, anage_rule.DIGITS_OF_KILOGRAMS),
                         ({'weight': 'kilograms', 'maturity': 'years'}, 365, 1000, 3))
        self.assertEqual(tuple(sorted(anage_rule.ALSO)), tuple(sorted(WITH_A_SECOND_UNIT)))
        # every line of the record against the sums made here: what stands in brackets, figure by figure, and nothing in brackets elsewhere
        facts, seen = {}, set()
        for r in record:
            facts.setdefault((r['bird'], r['fact']), []).append(r)
        for (bird, fact), lines in facts.items():
            fid, cells = fact[len('anage-'):], [cell_of(r) for r in lines]
            if len(cells) == 2 and cells[0] == cells[1]:
                cells = cells[:1]                    # one figure for both sexes
            want = [own_second_unit(fid, cell) for cell in cells]
            self.assertEqual(re.findall(r' \(([^()]*)\)', lines[0]['shown']), [w for w in want if w], '%s, %s: %s' % (bird, fact, lines[0]['shown']))
            self.assertEqual(lines[0]['shown'].count('('), len([w for w in want if w]), '%s, %s' % (bird, fact))
            seen |= {(fid, bool(w)) for w in want}
            if fid not in WITH_A_SECOND_UNIT:
                self.assertNotIn('(', lines[0]['shown'], 'a second unit after a fact that has none (%s, %s)' % (bird, fact))
        self.assertTrue({('weight', True), ('weight', False), ('maturity', True), ('maturity', False)} <= seen,
                        'the record has no weight and no maturity with a second unit and without one, and this test holds less than it says')

    def test_each_fact_stands_in_its_part_and_the_longest_life_in_conservation(self):
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'part'), [], said(the_faults(self, 'part')))
        self.assertEqual({f[0]: (f[1], f[2]) for f in anage_rule.FACTS}, THE_PARTS)
        self.assertEqual({fid: anage_rule.fact(fid)[1] for fid in anage_rule.FACT_IDS}, {fid: part for fid, (part, _) in THE_PARTS.items()})
        self.assertEqual({fact: part for fact, (_, part) in anage_record.NAMED.items()}, {'anage-' + fid: part for fid, (part, _) in THE_PARTS.items()},
                         'the check’s own list of the parts')
        self.assertEqual({(r['fact'], r['part'], r['section']) for r in record}, {('anage-' + fid, part, title) for fid, (part, title) in THE_PARTS.items()})
        self.assertNotIn('fun', {r['part'] for r in record}, 'a record is not a fun fact by itself: the longest life stands in Conservation')

    def test_a_person_named_as_a_source_is_not_written_out(self):
        table = the_table(self)
        _, record = the_record(self)
        self.assertEqual(the_faults(self, 'person'), [], said(the_faults(self, 'person')))
        named = {r['HAGRID']: r for r in table.birds if A_PERSONAL_SOURCE.search(r['Source'])}
        told = [r for r in record if r['entry'].split(':')[3] in named]
        self.assertTrue(named and told, 'the file has no row whose source is a person, or no line rests on one, and this test holds nothing')
        for r in record:
            row = named.get(r['entry'].split(':')[3])
            self.assertEqual('; Source: a personal communication; ' in r['passage'], row is not None, '%s, %s' % (r['bird'], r['fact']))
            if row is not None:
                self.assertNotIn(row['Source'], ' '.join(str(v) for v in r.values()), 'a line of the record names the person (%s, %s)' % (r['bird'], r['fact']))
                self.assertNotIn(row['Source'].split(',')[0], ' '.join(str(v) for v in r.values()), 'a line of the record names the person (%s, %s)' % (r['bird'], r['fact']))
        self.assertEqual([anage_rule.source_words(c) for c in ('', '12', '12,345', 'A. Person, pers. comm.', 'website feedback')],
                         ['', '12', '12,345', 'a personal communication', 'website feedback'])
        # the forms the cell has in the pinned file, in a row that may give a line: empty, numbers of references, a person
        for r in table.birds:
            if r['Data quality'] in ('acceptable', 'high'):
                self.assertRegex(r['Source'], r'\A(?:|[0-9]+(?:,[0-9]+)*|.+, pers\. comm\.)\Z', 'a `Source` of a form this rule does not know (%s)' % anage.name_of(r))
        # neither the box of such a line nor the table of the cards names the person
        boxes = 0
        for row in named.values():
            for fid, made in anage_rule.lines(row):
                if made['line'] is not None:
                    boxes += 1
                    self.assertNotIn(row['Source'].split(',')[0], ' '.join(text for _, text, _ in anage_rule.box(made, row, PIN)), fid)
        self.assertTrue(boxes)
        row = next(r for r in named.values() if anage.row_for(table, anage.name_of(r))[0] is r)
        facts, _ = anage_table.facts_table(table, [card(1, 'A bird', anage.name_of(row))])
        self.assertEqual(facts[0]['source'], 'a personal communication')


class TheHolder(unittest.TestCase):
    def test_the_line_of_the_sources_names_the_holder_as_the_hosts_page_does(self):
        # CC BY 3.0 asks who passes a work on for the name of its author where it is supplied (section 4(b), read in the
        # licence's own text on 10 Dec 2026). The host's page on its terms supplies it, in the sentence on its copyright
        # that the pin keeps: the line of a page's sources ends with that name, letter for letter, and the words around
        # it are fixed words, listed and on the sheet for the translation line. (No docstring: the run of the planted
        # changes reads each test's name and its result on one line.)
        holder = PIN['licence']['copyright']['holder']
        self.assertTrue(holder and any(s.startswith('Copyright') and s.endswith('by %s.' % holder) for s in PIN['licence']['copyright']['sentences']),
                        'the pin’s holder is not the name in the host’s sentence on its copyright')
        self.assertEqual(anage_rule.SOURCES_HOLDER, ' © {holder}.')
        text, links = anage_rule.sources_line(PIN)
        self.assertTrue(text.endswith('worked out by this site. © %s.' % holder), text[-120:])
        self.assertEqual(text.count(holder), 1)
        self.assertIn(' © {holder}.', anage_rule.fixed_words())
        self.assertEqual([r['text'] for r in anage_table.texts_table() if r['key'] == 'anage:sources:holder'], [' © {holder}.'])
        # with the place empty the line is the same line without the name, and the sheet has no row for it
        held = anage_rule.SOURCES_HOLDER
        anage_rule.SOURCES_HOLDER = ''
        try:
            bare, same = anage_rule.sources_line(PIN)
            self.assertEqual((bare + ' © %s.' % holder, same), (text, links))
            self.assertNotIn(holder, bare)
            self.assertEqual([r for r in anage_table.texts_table() if r['key'] == 'anage:sources:holder'], [])
        finally:
            anage_rule.SOURCES_HOLDER = held


class TheWords(unittest.TestCase):
    def test_the_fixed_words_are_the_listed_ones_and_each_pattern_is_the_one_kept(self):
        with open(WORDS, encoding='utf-8') as f:
            listed = [l for l in f.read().split('\n') if l]
        self.assertEqual(len(listed), len(set(listed)), 'a fixed word is listed twice')
        self.assertEqual(sorted(set(anage_rule.fixed_words())), sorted(listed))
        kept = anage_record.readings()
        self.assertEqual(sorted(kept), sorted(anage_rule.PATTERNS))
        for name, text in anage_rule.PATTERNS.items():
            self.assertEqual(kept[name]['line'], text, name)
            self.assertEqual(kept[name]['sha256'], hashlib.sha256(text.encode('utf-8')).hexdigest(), 'the pattern “%s” is not the one the file of the readings keeps' % name)
            self.assertIn(kept[name]['verdict'], ('true', 'false', 'not read yet'), name)
            self.assertTrue(text.startswith('AnAge lists '), 'the pattern “%s” does not name AnAge' % name)
            for word in NEVER_SAID:
                self.assertNotIn(word, text.lower(), 'the pattern “%s” says “%s”, which no cell says' % (name, word.strip()))
            self.assertEqual('male' in text, name.startswith('maturity'), 'a sex is named only where a column names one (%s)' % name)
            self.assertEqual(' at least ' in text, name.startswith('life-least'), name)
            self.assertEqual(', in the wild' in text, name.startswith('life') and name.endswith('-wild'), name)
            self.assertEqual(', in captivity' in text, name.startswith('life') and name.endswith('-captivity'), name)
            self.assertEqual(sorted(set(re.findall(r'\{([a-z0-9]+)\}', text)) - {'figure', 'unit', 'figure2', 'unit2', 'also', 'also2'}), [], name)
            self.assertEqual('{also}' in text, name.split('-')[0] in WITH_A_SECOND_UNIT, 'a place for a second unit only where a fact has one (%s)' % name)
            if '{also}' in text:
                self.assertEqual(text.count('{also'), text.count('{figure'), 'a place for a second unit after each figure of the pattern, or after none (%s)' % name)
            self.assertNotIn('(', text, 'a pattern has no brackets of its own (%s)' % name)

    def test_the_credit_names_what_the_host_asks_and_links_the_pinned_addresses(self):
        table = the_table(self)
        asks = ' '.join(PIN['credit']['the_host_asks']['sentences'])
        self.assertIn('provided you mention the use of HAGR', asks)
        self.assertIn('referring the URL might be enough in some cases (e.g., teaching and websites)', asks)
        self.assertEqual(PIN['credit']['body_short'], 'HAGR', 'the host asks that the use of HAGR is mentioned')
        text, links = anage_rule.sources_line(PIN)
        for word in ('AnAge', 'Build %s' % PIN['release']['build'], anage_rule.day_words(PIN['release']['day']), PIN['credit']['body'],
                     PIN['credit']['body_short'], PIN['licence']['name']):
            self.assertIn(word, text)
        self.assertEqual([a for _, a in links], [PIN['credit']['address'], PIN['licence']['deed']])
        self.assertIn('a figure in brackets is the same number in a second unit, worked out by this site', text)
        for word in ('not rounded', 'not converted'):
            self.assertNotIn(word, text, 'the line says of every figure what does not hold for a figure in brackets')
        self.assertEqual(anage_rule.day_words('2023-07-03'), '3 July 2023')
        self.assertEqual(anage.day_of(PIN['release']['date_as_given']), PIN['release']['day'])
        row, boxes = anage.row_for(table, 'Podiceps nigricollis')[0], 0
        for fid, made in anage_rule.lines(row):
            if made['line'] is None:
                continue
            boxes += 1
            box = anage_rule.box(made, row, PIN)
            self.assertEqual(box[0], ('title', anage_rule.BOX_TITLE, ''))
            self.assertEqual([a for what, _, a in box if what == 'link'], [PIN['credit']['address'], PIN['licence']['deed']], fid)
            cells = [t for what, t, _ in box if what == 'cells']
            self.assertEqual(len(cells), 1, fid)
            self.assertIn('Build %s, entry %s (Podiceps nigricollis)' % (PIN['release']['build'], row['HAGRID']), cells[0])
            with_them = ('Specimen origin', 'Sample size', 'Data quality') if fid == 'life' else ('Data quality',)
            for column, cell in made['cells'] + [(c, row[c]) for c in with_them]:
                self.assertIn('%s: %s' % (column, cell), cells[0])
            source = [t for what, t, _ in box if what == 'source']
            self.assertEqual(len(source), 1, fid)
            for word in ('AnAge', 'Build %s' % PIN['release']['build'], anage_rule.day_words(PIN['release']['day']), PIN['licence']['name']):
                self.assertIn(word, source[0])
        self.assertGreaterEqual(boxes, 3, 'the bird of this test has too few lines, and the test holds less than it says')

    def test_the_box_says_that_a_rows_references_are_numbers_which_were_not_read(self):
        table = the_table(self)
        _, record = the_record(self)
        self.assertIn('References are cited by number according to AnAge\'s Bibliographical Database.', PIN['offered_by']['sentences'])
        self.assertTrue(all(re.fullmatch(r'[0-9]+(,[0-9]+)*', r['References']) for r in table.birds),
                        'a bird’s row cites no reference by number, and the box says of every row that AnAge does')
        self.assertIn('by number', anage_rule.BOX_REFERENCES)
        self.assertIn('has not read them', anage_rule.BOX_REFERENCES)
        boxes = 0
        for row in table.birds:
            for fid, made in anage_rule.lines(row):
                if made['line'] is None:
                    continue
                box = anage_rule.box(made, row, PIN)
                whats = [what for what, _, _ in box]
                self.assertEqual(whats.count('references'), 1, 'the box of %s, %s does not say once that the references were not read' % (anage.name_of(row), fid))
                self.assertEqual(box[whats.index('cells') + 1], ('references', anage_rule.BOX_REFERENCES, ''), 'the sentence on the references follows the cells')
                with_them = ['Specimen origin', 'Sample size', 'Data quality'] if fid == 'life' else ['Data quality']
                self.assertEqual(anage_rule.shown_cells(made), made['cells'] + [(c, row[c]) for c in with_them], 'the cells the box of %s shows' % fid)
                boxes += 1
        self.assertTrue(boxes)
        self.assertEqual(anage_rule.cells_words([('Specimen origin', ''), ('Data quality', 'high')]), 'Specimen origin: (empty); Data quality: high')
        self.assertTrue(all(r['note'].endswith('what AnAge cites for them was not read') and '; References: ' in r['passage'] for r in record),
                        'a line of the record does not keep the row’s references, or does not say that they were not read')


    def test_a_verdict_counts_only_on_the_words_it_was_given_on(self):
        path = os.path.join(a_folder(self), 'read.json')
        with open(anage_record.READINGS, encoding='utf-8') as f:
            handed = json.load(f)
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(dict(handed, patterns=[dict(p, verdict='not read yet', read_sha256='', round='', note='', seed='') for p in handed['patterns']]), f)
        sha = hashlib.sha256(anage_rule.PATTERNS['weight'].encode('utf-8')).hexdigest()
        self.assertEqual(said_by(anage_read.main, 'take', 'weight', 'yes', '--reason', 'Each line says  what its cell says.', '--round', '3', '--seed', '11', '--file', path),
                         (0, 'the pattern “weight”: true (round 3), on the words it has today\n'))
        read = anage_record.readings(path)
        self.assertEqual({k: read['weight'][k] for k in ('line', 'sha256', 'verdict', 'round', 'note', 'read_sha256', 'seed')},
                         {'line': anage_rule.PATTERNS['weight'], 'sha256': sha, 'verdict': 'true', 'round': '3', 'note': 'Each line says what its cell says.',
                          'read_sha256': sha, 'seed': '11'})
        self.assertEqual((anage_record.read_true('weight', read), anage_record.read_words('weight', read)), (True, 'the pattern “weight”: true (round 3)'))
        self.assertEqual((anage_record.read_true('clutch', read), anage_record.read_words('clutch', read)), (False, 'the pattern “clutch”: not read yet'))
        self.assertEqual({p['verdict'] for p in anage_read.read_file(path)['patterns'] if p['pattern'] != 'weight'}, {'not read yet'}, 'an answer for one pattern is taken for another')
        # the same verdict, given on other words than the pattern has today, is no verdict
        on_other_words = hashlib.sha256('AnAge gives an adult weight of {figure} g.'.encode('utf-8')).hexdigest()
        other = dict(read, weight=dict(read['weight'], read_sha256=on_other_words))
        self.assertEqual((anage_record.read_true('weight', other), anage_record.read_words('weight', other)), (False, 'the pattern “weight”: not read yet'),
                         'a verdict that was given on other words counts')
        for lacking in ({'verdict': 'true'}, {'verdict': 'true', 'read_sha256': ''}, {'verdict': 'false', 'read_sha256': sha}, {'verdict': 'not read yet', 'read_sha256': sha}, {}):
            self.assertFalse(anage_record.read_true('weight', {'weight': lacking}), lacking)
        self.assertFalse(anage_record.read_true('no-such-pattern', {'no-such-pattern': {'verdict': 'true', 'read_sha256': sha}}))
        kept = anage_read.read_file(path)
        changed = dict(kept, patterns=[dict(p, read_sha256=on_other_words) if p['pattern'] == 'weight' else p for p in kept['patterns']])
        self.assertEqual(anage_read.counts_as('weight', kept), 'true')
        self.assertEqual(anage_read.counts_as('weight', changed), 'not read yet')
        again = {p['pattern']: p for p in anage_read.fresh(changed)['patterns']}
        self.assertEqual({k: again['weight'][k] for k in ('line', 'sha256', 'verdict', 'round', 'note', 'read_sha256', 'seed')},
                         {'line': anage_rule.PATTERNS['weight'], 'sha256': sha, 'verdict': 'not read yet', 'round': '', 'note': '', 'read_sha256': '', 'seed': ''},
                         'the file made again keeps a verdict whose words have changed')
        self.assertEqual(anage_read.fresh(kept), kept, 'the file made again changes a verdict that stands on the present words')
        # “no” is the verdict “false”, which lets no line stand as read
        self.assertEqual(said_by(anage_read.main, 'take', 'clutch', 'no', '--reason', 'It says more than the cell.', '--round', '3', '--file', path),
                         (0, 'the pattern “clutch”: false (round 3), on the words it has today\n'))
        read = anage_record.readings(path)
        self.assertEqual((anage_read.counts_as('clutch', anage_read.read_file(path)), anage_record.read_true('clutch', read), anage_record.read_true('weight', read)),
                         ('false', False, True))
        code, words = said_by(anage_read.main, 'show', '--file', path)
        self.assertEqual((code, words.split('\n')[-2]), (0, '%d patterns: 1 true, 1 false, %d not read yet' % (len(anage_rule.PATTERNS), len(anage_rule.PATTERNS) - 2)))
        self.assertEqual(said_by(anage_read.main, 'fresh', '--file', path), (code, words), 'the file made again loses a verdict on the present words')
        # what the command refuses
        code, words = said_by(anage_read.main, 'take', 'no-such-pattern', 'yes', '--reason', 'a reason', '--round', '1', '--file', path)
        self.assertEqual((code, words[:52]), (1, 'refused: the rule has no pattern “no-such-pattern”; '))
        for argv in ((), ('again',), ('take', 'weight'), ('take', 'weight', 'perhaps', '--reason', 'a reason', '--round', '1'), ('take', 'weight', 'yes', '--round', '1'),
                     ('take', 'weight', 'yes', '--reason', ' ', '--round', '1'), ('take', 'weight', 'yes', '--reason', 'a reason'), ('show', 'more'), ('hand',),
                     ('hand', '--archive', 'a file'), ('hand', '--archive', 'a file', '--out', 'a folder', '--seed', 'seven')):
            self.assertEqual(said_by(anage_read.main, *(argv + ('--file', path)))[0], 2, 'a command that says too little is run: %s' % ' '.join(argv))
        self.assertEqual({p['pattern']: p['verdict'] for p in anage_read.read_file(path)['patterns'] if p['verdict'] != 'not read yet'}, {'weight': 'true', 'clutch': 'false'},
                         'a command that was refused wrote a verdict')

    def test_a_readers_sheet_holds_the_pattern_its_column_and_ten_drawn_lines_with_their_cells(self):
        table = the_table(self)
        made_by = {name: {} for name in anage_rule.PATTERNS}        # pattern -> {line: the cells in words, of every row that gives the line}
        for row in table.birds:
            for fid, made in anage_rule.lines(row):
                if made['line'] is not None:
                    with_them = (('Specimen origin', 'Sample size') if fid == 'life' else ()) + ('Data quality',)
                    cells = '; '.join('%s: %s' % (c, row[c] if row[c] != '' else '(empty)') for c in anage_rule.fact(fid)[3] + with_them)
                    made_by[made['pattern']].setdefault(made['line'], set()).add(cells)
        # the column a sheet names: the fact's, as the rule has it; both sexes' for a maturity, but for a line of one sex that sex's alone
        columns = {name: ', '.join(anage_rule.fact(name.split('-')[0])[3]) for name in anage_rule.PATTERNS}
        columns.update({'maturity-female': anage_rule.fact('maturity')[3][0], 'maturity-male': anage_rule.fact('maturity')[3][1]})
        self.assertEqual((columns['maturity-female'][:6], columns['maturity-male'][:4], columns['maturity-both'].count(', ')), ('Female', 'Male', 1))
        one, same, other = anage_read.sheets(table, '7'), anage_read.sheets(table, '7'), anage_read.sheets(table, '8')
        self.assertEqual(sorted(one), sorted(anage_rule.PATTERNS))
        self.assertEqual(one, same, 'one seed draws two sets of lines')
        self.assertNotEqual(one['weight'], other['weight'], 'another seed draws the same lines')
        words = ('No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten')
        for name, text in one.items():
            lines = re.findall(r'^ *([0-9]+)\. (.*)\n     (.*)$', text, re.M)
            self.assertEqual(len(lines), min(10, len(made_by[name])), 'the sheet of “%s” has not ten lines, or not all the file gives' % name)
            self.assertEqual(len({line for _, line, _ in lines}), len(lines), 'a line stands twice on the sheet of “%s”' % name)
            for _, line, cells in lines:
                self.assertIn(line, made_by[name], 'the sheet of “%s” has a line that the rule does not make by that pattern' % name)
                self.assertIn(cells, made_by[name][line], 'a line of the sheet of “%s” is not shown with the cells it is made of' % name)
            column = columns[name]
            # nothing else: the sheet is the pattern, its column and these lines, letter for letter
            body = ('%s line%s made by the pattern, each with the cells it is made of\n\n' % (words[len(lines)], '' if len(lines) == 1 else 's')
                    + '\n'.join('%3d. %s\n     %s' % (n, line, cells) for n, (_, line, cells) in enumerate(lines, 1))) if lines else (
                'No line: the pinned file has no bird’s row of which the rule makes a line by this pattern.')
            self.assertEqual(text, 'The pattern\n\n    %s\n\nThe column%s\n\n    %s\n\n%s\n' % (anage_rule.PATTERNS[name], 's' if ', ' in column else '', column, body))
            with_brackets = sum(1 for line in made_by[name] if '(' in line)
            if '{also}' in anage_rule.PATTERNS[name] and with_brackets >= 5 and len(made_by[name]) - with_brackets >= 5:
                self.assertEqual(sum(1 for _, line, _ in lines if '(' in line), 5, 'the sheet of “%s” does not show five lines with a second unit and five without' % name)
        self.assertEqual(len(re.findall(r'^ *[0-9]+\. ', one['weight'], re.M)), 10)
        # the command writes these sheets, and says by which seed
        archive, top = given(self, 'ANAGE_ARCHIVE', 'the archive'), a_folder(self)
        out = os.path.join(top, 'sheets')
        code, said_ = said_by(anage_read.main, 'hand', '--archive', archive, '--out', out, '--seed', '7')
        self.assertEqual((code, said_.split('\n')[-2]), (0, 'seed 7: %d sheets in %s' % (len(anage_rule.PATTERNS), out)))
        self.assertEqual(sorted(os.listdir(out)), sorted('%s.txt' % name for name in anage_rule.PATTERNS))
        for name in anage_rule.PATTERNS:
            with open(os.path.join(out, '%s.txt' % name), encoding='utf-8') as f:
                self.assertEqual(f.read(), one[name], name)
        code, said_ = said_by(anage_read.main, 'hand', '--archive', archive, '--out', out)
        self.assertEqual(code, 0)
        self.assertRegex(said_.split('\n')[-2], r'\Aseed [0-9]+: %d sheets in ' % len(anage_rule.PATTERNS), 'the command does not print the seed it drew by')
        changed = os.path.join(top, 'another.zip')
        with open(changed, 'wb') as f:
            f.write(the_archive(self) + b' ')
        self.assertEqual(said_by(anage_read.main, 'hand', '--archive', changed, '--out', out)[1][:9], 'refused: ', 'sheets are made of an archive that is not the pinned one')


def page_line(fact, kind, shown, part, source_kind='wikipedia', passage='', entry='wp:x/p1/s1'):
    r = dict.fromkeys(THE_36, '')
    r.update(fact=fact, kind=kind, shown=shown, part=part, source_kind=source_kind, passage=passage, entry=entry, book='a source')
    return r


def found_in(lines):
    """[(kind, statement, how it was told)] of what the reading finds in some lines of a page's record."""
    return sorted((k, f['fact'], f['told']) for k, v in anage_stands.page_has(lines).items() for f in v)


WD = 'Wikidata’s item of the bird (Q1) says: %s. Wikidata names its source: stated in: a work.'

# The words of a statement's id, one for each word the reading knows: (the list, the figure such a statement has, its
# part, what the reading must find, the ids).
IDS = (
    ('weight', '10 g', 'behaviour', [('weight', 'id')], ('weight', 'wt', 'w-1', 'wm', 'body-mass', 'heavy', 'adult')),
    ('not-weight', '10 g', 'size', [], ('egg', 'hatchling', 'chick', 'young', 'birth', 'newborn', 'nestling', 'duckling', 'wduck', 'juv', 'fledged', 'w-10d', 'prey',
                                         'food', 'eaten', 'fish', 'load', 'carry', 'meal', 'seed', 'bird2', 'yolk', 'store', 'cache', 'fat', 'gain', 'lose', 'loss', 'daily',
                                         'leaving', 'weight-egg', 'w-chick')),
    ('life', '20 years', 'behaviour', [('life', 'id')], ('life', 'lived', 'oldest', 'longevity', 'captive', 'record', 'survival', 'age-max')),
    ('maturity', '2 years', 'behaviour', [('maturity', 'id')], ('maturity', 'mat-f', 'firstbreed', 'first-breed', 'age-breed', 'breed-age', 'adult', 'pairage')),
    ('maturity', '300 days', 'nesting', [('maturity', 'id')], ('maturity', 'mat-f', 'firstbreed')),
    ('clutch', '4 eggs', 'fun', [('clutch', 'id')], ('clutch', 'eggs', 'egg-1', 'laying')),
    ('not-clutch', '4 eggs', 'nesting', [('clutch', 'maybe')], ('eggs-par', 'parasite', 'cuckoo', 'cowbird', 'dump', 'eggs-year', 'eggs-season', 'total', 'eggs-life',
                                                                'record')),
    ('incubation', '20 days', 'nesting', [('incubation', 'id')], ('incub', 'hatch', 'hatch2', 'hatchtime')),
    ('not-incubation', '20 days', 'nesting', [], ('fledge', 'fly', 'flight', 'nestling', 'nestdays', 'nest-days', 'leave', 'left', 'indep', 'depend', 'care', 'fed', 'feed',
                                                  'build', 'lay', 'guard', 'tend', 'age', 'grow', 'g-1', 'again', 'second', 'replace', 'prep', 'rw-1', 'brood', 'moult',
                                                  'molt', 'strong', 'own', 'climb', 'mem', 'mig', 'spring', 'autumn', 'trip', 'lesson')),
    ('clutches', '2 broods', 'nesting', [('clutches', 'id')], ('broods', 'clutches')),
)
# Sentences of a page that may state a thing: (the kind, the part, the sentence). Each word of each net has its own.
STATES = (
    ('life', 'conservation', 'Life expectancy is given as up to 14 years, on average, for wild birds, and as much as 30 years or more in captivity.'),
    ('life', 'behaviour', 'A captive bird can reach 24 years of age, or more.'),
    ('life', 'conservation', 'Only one or two adults in every 300 were seven years old or more.'),
    ('life', 'conservation', 'At least 9 years and 2 months is the greatest age known so far for one of its forms.'),
    ('life', 'fun', 'One bird was 12 years old.'), ('life', 'fun', 'It has been found at 15 years of age.'), ('life', 'fun', 'Its lifetime is about 10 years.'),
    ('life', 'fun', 'It lives for 8 to 10 years.'), ('life', 'fun', 'A longevity of 21 years has been noted.'), ('life', 'fun', 'One survived 19 years.'),
    ('life', 'fun', 'The record is 34 years.'), ('life', 'fun', 'It can reach 24 years.'), ('life', 'fun', 'The expectancy at the start is 3 years.'),
    ('life', 'fun', 'Most die within 2 years.'), ('life', 'fun', 'Death comes within 3 years for most.'), ('life', 'fun', 'In captivity 40 years is possible.'),
    ('life', 'fun', 'One in a zoo was kept for 31 years.'), ('life', 'fun', 'A ringed bird was found 22 years later.'), ('life', 'fun', 'A banded bird was found 22 years later.'),
    ('life', 'fun', 'One was recaptured after 17 years.'), ('life', 'fun', 'One was recovered after 17 years.'), ('life', 'fun', 'It attains 20 years.'),
    ('life', 'fun', 'The maximum is 20 years.'), ('life', 'fun', 'The greatest is two decades.'), ('life', 'fun', 'One was twelve and a half years old.'),
    ('clutches', 'nesting', 'A female with a mate lays a single bluish-white egg, and only every second year.'),
    ('clutches', 'nesting', 'There are probably two broods a year.'), ('clutches', 'nesting', 'The eggs are white with reddish spots. Normally two broods are raised.'),
    ('clutches', 'nesting', 'A brood is raised each year.'), ('clutches', 'nesting', 'The brood of a season is small.'), ('clutches', 'nesting', 'A second brood follows in July.'),
    ('clutches', 'nesting', 'A third brood is rare.'), ('clutches', 'behaviour', 'It broods twice.'), ('clutches', 'nesting', 'After a lost clutch the pair lays again.'),
    ('clutches', 'nesting', 'A double brood is the rule.'), ('clutches', 'fun', 'Some of the young stay close by the nest and help with the next brood.'),
    ('clutches', 'nesting', 'After a loss another clutch is started.'), ('clutches', 'nesting', 'A further brood is rare.'),
    ('clutches', 'behaviour', 'Single birds often move on between one breeding attempt and the next.'), ('clutches', 'nesting', 'The female lays once a year.'), ('clutches', 'nesting', 'It has laid twice in a season.'),
    ('clutches', 'nesting', 'There are eggs twice a year.'), ('clutches', 'nesting', 'It nests every second year.'), ('clutches', 'nesting', 'It breeds only in alternate years.'),
    ('clutches', 'nesting', 'It has bred three times a year in warm places.'), ('clutches', 'nesting', 'A pair raises a family, but not every year.'),
    ('clutches', 'nesting', 'Some pairs rear a second family.'), ('clutches', 'nesting', 'Young are seen from two sets a year.'), ('clutches', 'nesting', 'Chicks come every other year.'),
    ('incubation', 'nesting', 'Reports from the west put the time on the eggs at about a month.'), ('incubation', 'nesting', 'Incubation takes 16 to 18 days.'),
    ('incubation', 'nesting', 'The eggs hatch after about a month.'), ('incubation', 'nesting', 'The eggs are sat on for 16 to 18 days.'),
    ('incubation', 'nesting', 'Incubation lasts nearly two months.'), ('incubation', 'nesting', 'How long incubation lasts is not known.'),
    ('incubation', 'nesting', 'The time to hatching is unknown.'),
    ('maturity', 'behaviour', 'It is 2–3 years old when it first breeds.'), ('maturity', 'behaviour', 'It breeds for the first time in its third year.'),
    ('maturity', 'behaviour', 'A female begins to breed in her second year.'), ('maturity', 'behaviour', 'Breeding from two years on is the rule.'),
    ('maturity', 'behaviour', 'It matures at three years.'), ('maturity', 'behaviour', 'It pairs up from two years on.'),
    ('maturity', 'behaviour', 'At two years it is old enough to breed.'), ('maturity', 'behaviour', 'Breeding age is three years.'),
    ('maturity', 'size', 'The full adult plumage is not complete until the bird is between five and a half and six and a half years old.'),
    ('maturity', 'size', 'A young male gets his adult feathers only in the fall of his second year.'), ('maturity', 'nesting', 'It needs two years to grow an adult’s full plumage.'),
    ('weight', 'size', 'A male weighs more than a female.'), ('weight', 'lead', 'At 280 g it is the largest of its kind.'), ('weight', 'fun', 'It is a matter of a few grams.'),
    ('clutch', 'nesting', 'The clutch is large.'), ('clutch', 'lead', 'She lays one egg.'), ('clutch', 'fun', 'A year brings one to three eggs, typically two.'),
)
# Sentences that state none of it: (the kind they must not be taken for, the part, the sentence).
STATES_NOT = (
    ('life', 'nesting', 'A nest may serve for several years.'), ('life', 'habitat', 'The colony has stood for 40 years.'),
    ('life', 'behaviour', 'A pair keeps its ground for 3 years.'), ('life', 'fun', 'It is the oldest of its family.'),
    ('clutches', 'nesting', 'The clutch is four eggs.'), ('clutches', 'nesting', 'It nests in the same tree every year.'), ('clutches', 'nesting', 'It lays once the nest is lined.'),
    ('incubation', 'nesting', 'Often the females then go away once more, for two to three weeks, before the egg is laid in early May.'),
    ('incubation', 'fun', 'Its nest and eggs remained unknown until 1886.'), ('incubation', 'nesting', 'The chicks hatch blind and naked.'),
    ('maturity', 'behaviour', 'Some pairs stay with each other for several years.'), ('maturity', 'nesting', 'It breeds from April to July.'),
    ('maturity', 'nesting', 'A nest may serve for 10 years.'),
    ('weight', 'behaviour', 'A male weighs more than a female.'), ('weight', 'size', 'The bill is long and heavy.'),
    ('clutch', 'nesting', 'The eggs are white with reddish spots.'), ('clutch', 'behaviour', 'The female lays three to five eggs.'),
)


# Sentences that tell the thing by another: a try at nesting for a clutch; for the age of first breeding, when a bird
# courts, pairs or bonds, and when a young bird gets the grown bird's look. Each word of the wider nets has its own.
STATES_BY_ANOTHER_THING = (
    ('clutches', 'nesting', 'A pair may make as many as three attempts at nesting in one summer.'),
    ('clutches', 'behaviour', 'After a failure there are further attempts to breed.'),
    ('maturity', 'behaviour', 'Courting begins in the first winter of a duck’s life.'),
    ('maturity', 'behaviour', 'Courtship is seen in birds of two years.'),
    ('maturity', 'behaviour', 'A male courted for the first time in his second summer.'),
    ('maturity', 'behaviour', 'Young of the year pair up only a few weeks after they leave the nest.'),
    ('maturity', 'behaviour', 'A male seldom keeps a bond before his fourth winter.'),
    ('maturity', 'size', 'The bright plumage comes in the second year.'),
    ('maturity', 'lead', 'The train is not fully grown until the male is four years old.'),
    ('maturity', 'size', 'A young bird stays brown until its fifth year.'),
    ('maturity', 'size', 'A young male looks like a female for 10 months.'),
)
STATES_NOT_BY_ANOTHER_THING = (
    ('maturity', 'fun', 'A colony by the tennis courts has stood for some years.'),
    ('maturity', 'lead', 'A young bird can fly far only a few days out of the nest.'),
    ('maturity', 'behaviour', 'A pair keeps its bond.'), ('maturity', 'size', 'The plumage is grey.'),
    ('clutches', 'behaviour', 'An attempt to drive it off fails.'),
)


class WhereAFactStands(unittest.TestCase):
    def test_a_figure_of_the_page_holds_the_line_back(self):
        S = anage_stands
        page = [
            page_line('weight', 'fig', '275–420 g', 'size'),
            page_line('weight-wd', 'wd', '316 g', 'size', 'wikidata', WD % 'mass: 316 gram; marked: object of statement has role: adult weight', 'wd:P2067:2'),
            page_line('m-wd', 'wd', '320 g', 'size', 'wikidata', WD % 'mass: 320 gram', 'wd:P2067:3'),
            page_line('hatch-w', 'wd', '1.9 g', 'nesting', 'wikidata', WD % 'mass: 1.9 gram; marked: object of statement has role: birth weight', 'wd:P2067:1'),
            page_line('egg-g', 'fig', '262–347 g', 'nesting'),
            page_line('bulk', 'number', '300 g', 'lead', 'book', entry='b1'),
            page_line('clutch', 'fig', 'about 3–5 eggs', 'nesting'),
            page_line('clutch-wd', 'wd', '2 ', 'nesting', 'wikidata', WD % 'litter size: 2', 'wd:P7725'),
            page_line('four', 'fig', '4 eggs', 'nesting'),
            page_line('clutch-book', 'word', 'four to six', 'nesting', 'book', entry='eggs'),
            page_line('incub', 'fig', '23–25 days', 'nesting'),
            page_line('sit-wd', 'wd', '24 days', 'nesting', 'wikidata', WD % 'egg incubation period: 24 day', 'wd:P7770'),
            page_line('fledge', 'fig', '4–5 weeks', 'nesting'),
            page_line('life', 'fig', 'usually 9–15 years', 'conservation'),
            page_line('firstbreed', 'fig', '3–4 years', 'behaviour'),
            page_line('mat-days', 'fig', '300 days', 'nesting'),
            page_line('broods', 'fig', '2–3 broods', 'nesting'),
            page_line('often', 'fig', '2 clutches', 'nesting'),
            page_line('said-wd', 'say', 'Grown birds are put at 316 g.', 'size', 'wikidata', WD % 'mass: 316 gram', 'wd:P2067:4'),
            page_line('len', 'fig', '40–51 cm', 'size'),
            page_line('wing-wd', 'wd', '90 cm', 'size', 'wikidata', WD % 'wingspan: 90 centimetre', 'wd:P2050'),
            page_line('nf-thing', 'none', 'a thing.', 'sources', 'wikidata', WD % 'mass: 1 gram', 'wd:P2067:9'),
            page_line('nest1', 'say', 'The nest is a scrape on the ground, lined with grass.', 'nesting'),
        ]
        has = S.page_has(page)
        self.assertEqual({k: sorted((f['fact'], f['told']) for f in v) for k, v in has.items()}, {
            'weight': [('bulk', 'part'), ('m-wd', 'wikidata'), ('said-wd', 'wikidata'), ('weight', 'id'), ('weight-wd', 'wikidata')],
            'clutch': [('clutch', 'id'), ('clutch-book', 'id'), ('clutch-wd', 'wikidata'), ('four', 'part')],
            'incubation': [('incub', 'id'), ('sit-wd', 'wikidata')],
            'life': [('life', 'id')],
            'maturity': [('firstbreed', 'id'), ('mat-days', 'id')],
            'clutches': [('broods', 'id'), ('often', 'part')],
        })
        for kind in anage_rule.FACT_IDS:
            self.assertEqual(S.decide(kind, has.get(kind, []))[0], S.HAS, kind)
            self.assertEqual(S.decide(kind, S.page_has(page[-4:]).get(kind, [])), (S.STANDS, []), kind)
        for shown, fid, want in (('1 egg', 'clutch', ('clutch', 'id')), ('1 brood', 'broods', ('clutches', 'id')), ('1 clutch', 'broods', ('clutches', 'id')),
                                 ('1 day', 'incub', ('incubation', 'id')), ('1 week', 'incub', ('incubation', 'id')), ('1 year', 'life', ('life', 'id')),
                                 ('1 month', 'firstbreed', ('maturity', 'id')), ('1 kg', 'weight', ('weight', 'id'))):
            self.assertEqual([(k, t) for k, _, t in found_in([page_line(fid, 'fig', shown, 'nesting')])], [want], 'a figure of one: %s' % shown)
        for line, told in ((page[0], 'id'), (page[1], 'wikidata'), (page[5], 'part')):
            alone = S.page_has([line])['weight']
            self.assertEqual(([f['told'] for f in alone], S.decide('weight', alone)), ([told], (S.HAS, alone)), 'one figure told by “%s” holds the line back' % told)
        self.assertEqual(S.wikidata_says('nothing of the kind'), ('', ''))
        twice = S.page_has([page_line('weight', 'fig', '275–420 g', 'size', entry='wp:x/p1/s1'), page_line('weight', 'fig', '275–420 g', 'size', entry='wp:x/p1/s2')])
        self.assertEqual([f['entry'] for f in twice['weight']], ['wp:x/p1/s1'], 'a statement that rests on two sentences counts once')

    def test_the_words_of_an_id_name_the_kind_or_another_thing(self):
        S = anage_stands
        for name, shown, part, want, ids in IDS:
            self.assertEqual(len(ids), len(set(ids)), name)
            for fid in ids:
                got = [(k, t) for k, _, t in found_in([page_line(fid, 'fig', shown, part)])]
                self.assertEqual(got, want, 'a statement “%s” that shows %s (%s)' % (fid, shown, name))
        self.assertEqual(found_in([page_line('thing', 'fig', '2 broods', 'nesting')]), [('clutches', 'thing', 'part')])
        self.assertEqual(found_in([page_line('thing', 'fig', '10 g', 'size')]), [('weight', 'thing', 'part')])
        self.assertEqual(found_in([page_line('eggs-year', 'fig', '4 eggs', 'nesting')]), [('clutch', 'eggs-year', 'maybe')],
                         'the eggs of a year count as a clutch, or as nothing')

    def test_a_figure_that_nothing_names_holds_the_line_back_as_well(self):
        S = anage_stands
        for line, want in (
                (page_line('thing', 'fig', '15.8 years', 'behaviour'), [('life', 'maybe'), ('maturity', 'maybe')]),
                (page_line('thing', 'fig', '18 days', 'nesting'), [('incubation', 'maybe')]),
                (page_line('thing', 'fig', '3 weeks', 'behaviour'), [('incubation', 'maybe')]),
                (page_line('thing', 'fig', '6 eggs', 'fun'), [('clutch', 'maybe')]),
                (page_line('thing', 'fig', '90 g', 'behaviour'), [('weight', 'maybe')]),
                (page_line('thing', 'fig', '14 months', 'nesting'), [('maturity', 'maybe')]),
                (page_line('span-wd', 'wd', '20 years', 'fun', 'wikidata', WD % 'highest observed lifespan: 20 year', 'wd:P4214'), [('life', 'maybe'), ('maturity', 'maybe')]),
                (page_line('odd-wd', 'wd', '5 g', 'behaviour', 'wikidata', 'Wikidata’s item of the bird (Q1).', 'wd:P1'), [('weight', 'maybe')]),
                (page_line('thing', 'fig', '14 months', 'behaviour'), []),
                (page_line('life', 'fig', '14 months', 'behaviour'), []),
                (page_line('thing', 'fig', '40–51 cm', 'size'), []),
                (page_line('thing', 'say', 'It is common.', 'size'), []),
                (page_line('thing', 'fig', 'a great many', 'size'), [])):
            got = S.page_has([line])
            self.assertEqual(sorted((k, f['told']) for k, v in got.items() for f in v), want, '%s in “%s”' % (line['shown'], line['part']))
            for kind, _ in want:
                self.assertEqual(S.decide(kind, got[kind]), (S.MAYBE, got[kind]), kind)

    def test_a_sources_own_words_hold_the_line_back(self):
        for line, want in (
                (page_line('clutch-book', 'word', 'four to six', 'nesting', 'book', entry='eggs'), [('clutch', 'id')]),
                (page_line('incub-q', 'quote', 'the hen sits close for near three weeks', 'nesting', 'book'), [('incubation', 'id')]),
                (page_line('weight-book', 'wpw', '3 oz. 4 dr. to 4 oz. 3 dr.', 'size'), [('weight', 'id')]),
                (page_line('weight-q', 'quote', 'a stout bird for its length', 'size', 'book'), []),
                (page_line('oldest', 'wpq', 'had been ringed 27 years before', 'fun'), [('life', 'id')]),
                (page_line('oldest', 'wpq', 'the first of them all', 'fun'), []),
                (page_line('eggs-par', 'word', 'two or three', 'nesting', 'book'), []),
                (page_line('egg-weight', 'wpw', 'about 40 g', 'nesting'), []),
                (page_line('call', 'quote', 'a loud ringing note', 'behaviour', 'book'), []),
                (page_line('said', 'quote', 'of its mass he says nothing', 'behaviour', 'book', passage='The book says: mass: nothing.'), []),
                (page_line('thing', 'wpw', '12 g', 'size'), [('weight', 'sentence')]),
                (page_line('clutch', 'say', 'It is large.', 'nesting'), []),
                (page_line('call', 'quote', 'a second brood is reared in July', 'nesting', 'book'), [('clutches', 'sentence')])):
            self.assertEqual([(k, t) for k, _, t in found_in([line])], want, '“%s”: %s' % (line['fact'], line['shown']))

    def test_a_sentence_that_may_state_the_thing_holds_the_line_back(self):
        S = anage_stands
        self.assertEqual({k for k, _, _ in STATES}, set(anage_rule.FACT_IDS), 'a kind has no sentence here, and this test holds less than it says')
        for kind, part, sentence in STATES:
            got = S.page_has([page_line('s1', 'say', sentence, part)])
            self.assertIn(kind, got, 'not taken for a statement of the %s: %s' % (kind, sentence))
            self.assertEqual([f['told'] for f in got[kind]], ['sentence'])
            self.assertEqual(S.decide(kind, got[kind])[0], S.MAYBE, sentence)
            self.assertNotIn(kind, S.page_has([page_line('s1', 'fig', sentence, part)]), 'a figure is read as a sentence')
        for kind, part, sentence in STATES_NOT:
            self.assertNotIn(kind, S.page_has([page_line('s1', 'say', sentence, part)]), 'taken for a statement of the %s: %s' % (kind, sentence))

    def test_an_age_told_by_pairing_or_by_the_grown_birds_look_holds_a_maturity_back(self):
        S = anage_stands
        self.assertEqual({k for k, _, _ in STATES_BY_ANOTHER_THING}, {'clutches', 'maturity'})
        for kind, part, sentence in STATES_BY_ANOTHER_THING:
            got = S.page_has([page_line('s1', 'say', sentence, part)])
            self.assertIn(kind, got, 'not taken for a sentence that may tell the %s: %s' % (kind, sentence))
            self.assertEqual([f['told'] for f in got[kind]], ['sentence'])
            self.assertEqual(S.decide(kind, got[kind])[0], S.MAYBE, sentence)
        for kind, part, sentence in STATES_NOT_BY_ANOTHER_THING:
            self.assertNotIn(kind, S.page_has([page_line('s1', 'say', sentence, part)]), 'taken for a sentence that may tell the %s: %s' % (kind, sentence))

    def test_the_pages_own_note_that_it_found_none_lets_the_line_stand(self):
        S = anage_stands
        notes = S.says_not_found([page_line('nf-clutch', 'say', 'Nobody has counted the eggs.', 'nesting'), page_line('nf-span', 'none', 'a wingspan.', 'sources', 'none'),
                                  page_line('nf-weight', 'none', 'a weight of the grown bird.', 'sources', 'none'),
                                  page_line('nf-clutch', 'none', 'the number  of eggs.', 'sources', 'none'), page_line('nf-weight-2', 'none', 'another weight.', 'sources', 'none')])
        self.assertEqual(notes, {'weight': 'a weight of the grown bird.', 'clutch': 'the number of eggs.'})
        unsure = S.page_has([page_line('thing', 'fig', '90 g', 'behaviour')])['weight']
        sure = S.page_has([page_line('weight', 'fig', '275–420 g', 'size')])['weight']
        self.assertEqual(S.decide('weight', unsure)[0], S.MAYBE)
        self.assertEqual(S.decide('weight', unsure, notes['weight']), (S.STANDS, []), 'the page says itself that it found no weight, and no figure is found for certain')
        self.assertEqual(S.decide('weight', [], notes['weight']), (S.STANDS, []))
        self.assertEqual(S.decide('weight', sure + unsure, notes['weight']), (S.HAS, sure), 'a figure found for certain is not set aside by a note')
        self.assertEqual(S.decide('weight', []), (S.STANDS, []))

    def test_how_two_figures_stand_to_each_other(self):
        S = anage_stands
        for shown, kind, cells, want in (
                ('275–420 g', 'weight', ['316'], S.INSIDE), ('85 g', 'weight', ['81'], S.OTHER), ('85 g', 'weight', ['85'], S.SAME),
                ('1.7–2.5 kg', 'weight', ['2100'], S.INSIDE), ('1.7–2.5 kg', 'weight', ['3000'], S.OUTSIDE), ('1,290 g', 'weight', ['1290'], S.SAME),
                ('about 2 weeks', 'incubation', ['14'], S.SAME), ('23–25 days', 'incubation', ['21'], S.OUTSIDE), ('23–25 days', 'incubation', ['23'], S.INSIDE),
                ('up to 15 years', 'life', ['13.1'], S.INSIDE), ('up to 15 years', 'life', ['15.5'], S.OUTSIDE), ('under 15 years', 'life', ['13'], S.INSIDE),
                ('less than 15 years', 'life', ['16'], S.OUTSIDE), ('over 10 years', 'life', ['9'], S.OUTSIDE), ('over 10 years', 'life', ['11'], S.INSIDE),
                ('at least 10 years', 'life', ['12'], S.INSIDE), ('more than 10 years', 'life', ['9.5'], S.OUTSIDE), ('22 years', 'life', ['22.9'], S.OTHER),
                ('14 months', 'life', ['1.2'], S.NOT_COMPARED), ('4 eggs', 'clutch', ['4'], S.SAME), ('about 3–5 eggs', 'clutch', ['6'], S.OUTSIDE),
                ('2–3 broods', 'clutches', ['2'], S.INSIDE), ('3–4 years', 'maturity', ['1095', '1460'], S.INSIDE), ('3–4 years', 'maturity', ['730'], S.OUTSIDE),
                ('3–4 years', 'maturity', ['1095', '1500'], S.OUTSIDE), ('2 years', 'maturity', ['730'], S.SAME), ('2 years', 'maturity', ['730', '731'], S.OTHER),
                ('52 weeks', 'maturity', ['364'], S.SAME), ('10–14 months', 'maturity', ['365'], S.INSIDE), ('from 3–3½ lbs.', 'weight', ['1094.8'], S.NOT_COMPARED),
                ('a great many', 'weight', ['10'], S.NOT_COMPARED), ('2 kg', 'weight', ['2000'], S.SAME), ('1,100–1,300 g', 'weight', ['1290'], S.INSIDE),
                ('1 day', 'incubation', ['1'], S.SAME), ('1 week', 'incubation', ['7'], S.SAME), ('1 year', 'life', ['1'], S.SAME),
                ('1 year', 'maturity', ['365'], S.SAME), ('1 month', 'maturity', ['30.4375'], S.SAME), ('12 months', 'maturity', ['365.25'], S.SAME)):
            self.assertEqual(S.relation(page_line('x', 'fig', shown, 'size'), kind, cells), want, '%s against %s' % (shown, cells))
        self.assertEqual(S.relation(page_line('clutch', 'word', 'four to six', 'nesting', 'book'), 'clutch', ['4']), S.NOT_COMPARED)
        self.assertEqual(S.relation(page_line('s1', 'say', 'It weighs 85 g', 'size'), 'weight', ['85']), S.NOT_COMPARED, 'a sentence is not compared')
        self.assertEqual(S.read_shown('about 3–5 eggs'), {'hedge': 'about', 'lo': 3.0, 'hi': 5.0, 'unit': 'eggs'})
        self.assertEqual(S.read_shown('2 '), {'hedge': '', 'lo': 2.0, 'hi': 2.0, 'unit': ''})
        self.assertEqual((S.SAME, S.INSIDE, S.OUTSIDE, S.OTHER, S.NOT_COMPARED),
                         ('the same number', 'inside the page’s span', 'outside the page’s span', 'another number', 'not compared'), 'the words the tables use')
        self.assertEqual((S.STANDS, S.HAS, S.MAYBE),
                         ('stands', 'held back: the page has the figure', 'held back: it cannot be told whether the page has the figure'), 'the words the tables use')


def card(n, name, scientific, page='', parts_missing=''):
    return {'id': str(n), 'kind': 'bird', 'set': 'core', 'name': name, 'scientific': scientific, 'page': page, 'parts_missing': parts_missing}


class TheTables(unittest.TestCase):
    def test_the_table_of_the_cards_says_what_the_row_finder_and_the_rule_say(self):
        table = the_table(self)
        low = next(r for r in table.birds if r['Data quality'] == 'low')
        cards = [card(1, 'A grebe', 'Podiceps nigricollis'), card(2, 'A pheasant of three words', 'Phasianus colchicus versicolor'),
                 card(3, 'A bird of no row', 'Qqqqqqqq zzzzzzzz'), card(4, 'A bird of a low row', anage.name_of(low), 'a-bird-of-a-low-row', 'nesting'),
                 card(5, 'A pheasant', 'Phasianus colchicus', 'a-pheasant', 'habitat, nesting'), card(6, 'A goose under another genus', 'Anser caerulescens', 'a-goose')]
        fewer = next(r for r in table.birds if r['Data quality'] == 'acceptable' and r['Maximum longevity (yrs)'] != '' and r['Litters/Clutches per year'] == ''
                     and anage.name_of(r) != 'Podiceps nigricollis' and len(table.by_name[anage.name_of(r)]) == 1)
        cards.append(card(7, 'A bird with a page and an empty cell', anage.name_of(fewer), 'a-bird-with-an-empty-cell'))
        found = {c['id']: anage.row_for(table, c['scientific']) for c in cards}
        writes = {c['id']: [fid for fid in anage_rule.FACT_IDS if found[c['id']][0] is not None and anage_rule.write(fid, found[c['id']][0])['line']] for c in cards}
        self.assertTrue(found['1'][0] is not None and found['5'][0] is not None and found['3'][0] is None and found['6'][0] is None,
                        'the cards of this test are not a card with a row and a card without, and the test holds less than it says')
        facts, made_of = anage_table.facts_table(table, cards)
        self.assertEqual([list(f) for f in facts], [anage_table.FACTS_HEAD] * len(cards))
        for c, f in zip(cards, facts):
            row, why = found[c['id']]
            self.assertEqual((f['id'], f['scientific'], f['page'], f['parts_missing'], f['row']), (c['id'], c['scientific'], c['page'], c['parts_missing'], why))
            self.assertEqual(f['hagrid'], row['HAGRID'] if row else '', 'a card without a row is given a key: a lead was used (%s)' % c['scientific'])
            for fid in anage_rule.FACT_IDS:
                made = anage_rule.write(fid, row) if row else None
                self.assertEqual(f['%s_line' % fid], (made['line'] or '') if made else '', '%s %s' % (c['scientific'], fid))
                self.assertEqual(f['%s_why_none' % fid] == '', bool(made and made['line']), '%s %s' % (c['scientific'], fid))
                if made and not made['line']:
                    self.assertEqual(f['%s_why_none' % fid], made['why'] + (': %s' % made['detail'] if made['detail'] else ''), '%s %s' % (c['scientific'], fid))
                if row is None:
                    self.assertEqual((f['%s_cells' % fid], f['%s_why_none' % fid]), ('', why))
                else:
                    self.assertEqual(f['%s_cells' % fid], '; '.join('%s=%s' % (col, row[col]) for col in anage_rule.fact(fid)[3]))
                self.assertEqual(f['%s_page_lacks_the_part' % fid], '' if not c['page'] else 'yes' if anage_rule.fact(fid)[1] in c['parts_missing'] else 'no')
        missing = anage_table.not_found_table(table, cards)
        self.assertEqual([(m['id'], m['why']) for m in missing], [(c['id'], found[c['id']][1]) for c in cards if found[c['id']][0] is None])
        by_id = {c['id']: c for c in cards}
        for m in missing:
            lead = anage.nearest(table, by_id[m['id']]['scientific'])
            self.assertEqual((m['lead_hagrid'], m['lead_name']), (lead['key'], lead['name']) if lead else ('', ''), m['scientific'])
        self.assertEqual({m['id']: m['lead_name'] for m in missing}.get('6'), 'Chen caerulescens', 'the goose’s lead is its row under the other genus')
        for name, lead, how in (
                ('Phasianus colchicus versicolor', 'Phasianus colchicus', 'the row of the first two words of the name'),
                ('Anser caerulescens atlanticus', 'Chen caerulescens', 'the same species word under another genus (the first of 3)'),
                ('Tachymarptis melba', 'Apus melba', 'the same species word under another genus'),
                ('Mareca americana', 'Anas americana', 'the same species word under another genus (the first of 11)'),
                ('Threskiornis moluccus', 'Threskiornis molucca', 'the same genus, the species word with another ending'),
                ('Nettapus pulchellus', 'Neophema pulchella', 'another genus, the species word with another ending'),
                ('Tigrisoma lineatum', 'Acanthiza lineata', 'another genus, the species word with another ending (the first of 2)'),
                ('Chloroceryle amazona', 'Chloroceryle americana', 'the nearest spelling (0.86 of the letters shared)'),
                ('Cyanistes cyanus', 'Cyanistes caeruleus', 'the nearest spelling (0.80 of the letters shared)'),
                ('Papasula abbotti', None, ''), ('Qqqqqqqq zzzzzzzz', None, ''), ('Podiceps', None, ''), ('A name of four words', None, '')):
            got = anage.nearest(table, name)
            self.assertEqual((got['name'], got['how']) if got else (None, ''), (lead, how), 'the lead for %s' % name)
            if got:
                self.assertEqual((got['key'], got['common']), (table.by_name[lead][0]['HAGRID'], table.by_name[lead][0]['Common name']))
        self.assertEqual([anage.stem(w) for w in ('caeruleus', 'caerulea', 'canadensis', 'alba', 'ibis', 'oca', 'ater')],
                         ['caerule', 'caerule', 'canad', 'alb', 'ibis', 'oca', 'ater'])
        record = anage_table.record_table(table, made_of, PIN)
        want, got = {}, {}
        for c in cards:
            if writes[c['id']]:
                want.setdefault(anage.name_of(found[c['id']][0]), set()).add('sections/%s.html' % c['page'] if c['page'] else '')
        for r in record:
            got.setdefault(r['bird'], set()).add(r['page'])
        self.assertEqual(got, want, 'the record has a line for a card without a row, or lacks one for a card with a row')
        self.assertNotIn('Chen caerulescens', got, 'a lead was used')
        lines, pairs = anage_table.on_the_pages(made_of, lambda page: [page_line('life', 'fig', '1 years', 'fun')])
        on_pages = sorted((c['page'], fid) for c in cards if c['page'] for fid in writes[c['id']])
        self.assertEqual(sorted((l['page'], l['fact']) for l in lines), on_pages)
        self.assertTrue(any(f == 'life' for _, f in on_pages) and any(f != 'life' for _, f in on_pages),
                        'the cards with a page have no line for the longest life and another, and the next lines hold nothing')
        for l in lines:
            self.assertEqual(l['decision'], anage_stands.HAS if l['fact'] == 'life' else anage_stands.STANDS, '%s %s' % (l['page'], l['fact']))
        self.assertEqual(sorted((p['page'], p['fact']) for p in pairs), [x for x in on_pages if x[1] == 'life'])
        self.assertEqual({p['relation'] for p in pairs}, {anage_stands.OTHER})
        counted = anage_table.counts(table, cards, facts, missing, record, lines, pairs)
        self.assertEqual((counted['cards'], counted['cards_with_a_row'], counted['cards_with_a_page']),
                         (len(cards), sum(1 for c in cards if found[c['id']][0] is not None), sum(1 for c in cards if c['page'])))
        self.assertEqual(counted['all_facts']['lines'], sum(len(w) for w in writes.values()))
        self.assertEqual(counted['all_facts']['lines_for_cards_without_a_page'], sum(len(writes[c['id']]) for c in cards if not c['page']))
        self.assertEqual(counted['on_the_pages']['held_back_the_page_has_the_figure'], sum(1 for x in on_pages if x[1] == 'life'))
        # every other number of the sheet of counts, counted again from the cards and the rows
        def tally(words):
            return {w: words.count(w) for w in set(words)}
        with_row = [c for c in cards if found[c['id']][0] is not None]
        self.assertEqual((counted['release'], counted['rows'], counted['bird_rows'], counted['record_lines']),
                         (PIN['release']['name'], len(table.rows), len(table.birds), len(record)))
        self.assertEqual(counted['bird_rows_by_quality'], tally([r['Data quality'] for r in table.birds]))
        self.assertEqual(counted['cards_with_a_row_and_no_page'], sum(1 for c in with_row if not c['page']))
        self.assertEqual(counted['cards_without_a_row'], tally([found[c['id']][1] for c in cards if found[c['id']][0] is None]))
        self.assertEqual(counted['cards_with_a_row_by_quality'], tally([found[c['id']][0]['Data quality'] for c in with_row]))
        total = dict.fromkeys(('lines', 'lines_for_cards_without_a_page', 'lines_for_cards_with_a_page', 'lines_where_the_page_lacks_the_part'), 0)
        for fid in anage_rule.FACT_IDS:
            part, columns = anage_rule.fact(fid)[1], anage_rule.fact(fid)[3]
            filled = [c for c in with_row if any(found[c['id']][0][col] != '' for col in columns)]
            with_line = [c for c in cards if fid in writes[c['id']]]
            want = {'part': part, 'cards_with_a_filled_cell': len(filled), 'cards_with_a_filled_cell_and_no_page': sum(1 for c in filled if not c['page']),
                    'lines': len(with_line), 'lines_for_cards_without_a_page': sum(1 for c in with_line if not c['page']),
                    'lines_for_cards_with_a_page': sum(1 for c in with_line if c['page']),
                    'lines_where_the_page_lacks_the_part': sum(1 for c in with_line if c['page'] and part in c['parts_missing'].split(', ')),
                    'no_line_though_a_row': tally([anage_rule.write(fid, found[c['id']][0])['why'] for c in with_row if fid not in writes[c['id']]])}
            self.assertEqual(counted['facts'][fid], want, fid)
            for k in total:
                total[k] += want[k]
        self.assertEqual(counted['all_facts'], total)
        self.assertTrue(total['lines_where_the_page_lacks_the_part'] and total['lines_for_cards_without_a_page'] and total['lines_for_cards_with_a_page']
                        and found['4'][0]['Data quality'] == 'low'
                        and any(all(found[c['id']][0][col] == '' for col in anage_rule.fact(fid)[3]) for c in with_row for fid in anage_rule.FACT_IDS),
                        'the cards of this test are not of every sort the sheet counts, and the test holds less than it says')

    def test_the_list_to_read_holds_what_differs_and_what_cannot_be_told(self):
        S = anage_stands
        table = the_table(self)
        row, other = [r for r in table.birds if r['Data quality'] in ('acceptable', 'high')
                      and all(anage_rule.write(fid, r)['line'] for fid in anage_rule.FACT_IDS)][:2]
        cell = {fid: anage_rule.write(fid, row)['cells'][0][1] for fid in anage_rule.FACT_IDS}
        cards = [card(1, 'A bird', anage.name_of(row), 'a-bird'), card(2, 'Another bird', anage.name_of(other), 'another-bird')]
        facts, made_of = anage_table.facts_table(table, cards)
        pages = {'a-bird': [page_line('weight', 'fig', '%s g' % cell['weight'], 'size'),
                            page_line('incub', 'fig', '%d days' % (int(cell['incubation']) + 1), 'nesting'),
                            page_line('thing', 'fig', '%s eggs' % cell['clutch'], 'fun'),
                            page_line('young1', 'say', 'Normally two broods are raised.', 'nesting'),
                            page_line('nest1', 'say', 'The nest is a scrape on the ground, lined with grass.', 'nesting')],
                 'another-bird': [page_line('nf-weight', 'none', 'a weight of the grown bird.', 'sources', 'none'),
                                  page_line('thing', 'fig', '90 g', 'behaviour'),
                                  page_line('clutch-book', 'word', 'four to six', 'nesting', 'book', entry='eggs'),
                                  page_line('life', 'fig', 'up to %d years' % (int(float(anage_rule.write('life', other)['cells'][0][1])) + 1), 'fun')]}
        lines, pairs = anage_table.on_the_pages(made_of, lambda address: pages[address])
        self.assertEqual({(l['page'], l['fact']): l['decision'] for l in lines},
                         {('a-bird', 'weight'): S.HAS, ('a-bird', 'incubation'): S.HAS, ('a-bird', 'clutch'): S.MAYBE, ('a-bird', 'clutches'): S.MAYBE,
                          ('a-bird', 'life'): S.STANDS, ('a-bird', 'maturity'): S.STANDS,
                          ('another-bird', 'weight'): S.STANDS, ('another-bird', 'clutch'): S.HAS, ('another-bird', 'life'): S.HAS,
                          ('another-bird', 'incubation'): S.STANDS, ('another-bird', 'clutches'): S.STANDS, ('another-bird', 'maturity'): S.STANDS})
        self.assertEqual({(l['page'], l['fact']): l['differs'] for l in lines if l['differs']},
                         {('a-bird', 'weight'): 'no', ('a-bird', 'incubation'): 'yes', ('another-bird', 'clutch'): 'no', ('another-bird', 'life'): 'no'})
        self.assertEqual({l['page']: l['the_page_says_it_found_none'] for l in lines if l['fact'] == 'weight'},
                         {'a-bird': '', 'another-bird': 'a weight of the grown bird.'})
        self.assertEqual([list(p) for p in pairs], [anage_table.DIFFERS_HEAD] * len(pairs))
        self.assertEqual(sorted((p['page'], p['fact'], p['page_statement'], p['told'], p['relation'], p['decision']) for p in pairs),
                         [('a-bird', 'clutch', 'thing', 'maybe', S.SAME, S.MAYBE), ('a-bird', 'clutches', 'young1', 'sentence', S.NOT_COMPARED, S.MAYBE),
                          ('a-bird', 'incubation', 'incub', 'id', S.OTHER, S.HAS),
                          ('another-bird', 'clutch', 'clutch-book', 'id', S.NOT_COMPARED, S.HAS), ('another-bird', 'life', 'life', 'id', S.INSIDE, S.HAS)],
                         'the list lacks a pair to read, or holds a pair of one number that the page has for certain')
        none = {'stands': 0, 'held_back_the_page_has_the_figure': 0, 'held_back_cannot_be_told': 0, 'differs': 0}
        self.assertEqual(anage_table.counts(table, cards, facts, [], [], lines, pairs)['on_the_pages'], {
            'lines': 12, 'stands': 6, 'stands_where_the_page_says_it_found_none': 1, 'held_back_the_page_has_the_figure': 4, 'held_back_cannot_be_told': 2,
            'of_those_the_page_has': {'differs': 1, 'the_same_or_inside_the_span': 2, 'not_compared': 1}, 'pairs_listed': 5,
            'by_fact': {'weight': dict(none, stands=1, held_back_the_page_has_the_figure=1), 'life': dict(none, stands=1, held_back_the_page_has_the_figure=1),
                        'clutch': dict(none, held_back_the_page_has_the_figure=1, held_back_cannot_be_told=1),
                        'incubation': dict(none, stands=1, held_back_the_page_has_the_figure=1, differs=1),
                        'clutches': dict(none, stands=1, held_back_cannot_be_told=1), 'maturity': dict(none, stands=2)},
            'pairs_where_the_page_has_the_figure': 3, 'pairs_where_it_cannot_be_told': 2,
            'pairs_by_relation': {S.OTHER: 1, S.NOT_COMPARED: 1, S.INSIDE: 1}, 'pairs_that_cannot_be_told_by_how_they_were_found': {'maybe': 1, 'sentence': 1}})
        self.assertNotIn('on_the_pages', anage_table.counts(table, cards, facts, [], []), 'without the pages’ records the sheet counts no page')

    def test_a_line_with_two_figures_of_the_page_differs_when_one_of_them_does(self):
        S = anage_stands
        table = the_table(self)
        row = next(r for r in table.birds if anage_rule.write('weight', r)['line'] and re.fullmatch(r'[1-9][0-9]*', anage_rule.write('weight', r)['cells'][0][1])
                   and len(table.by_name[anage.name_of(r)]) == 1)
        cell = anage_rule.write('weight', row)['cells'][0][1]
        cards = [card(1, 'A bird', anage.name_of(row), 'a-bird'), card(2, 'The same bird on another page', anage.name_of(row), 'the-same-bird')]
        facts, made_of = anage_table.facts_table(table, cards)
        pages = {'a-bird': [page_line('weight', 'fig', '%s g' % cell, 'size'), page_line('weight-2', 'fig', '%d g' % (int(cell) + 1), 'size', entry='wp:x/p1/s2')],
                 'the-same-bird': [page_line('weight', 'fig', '%s g' % cell, 'size'), page_line('weight-2', 'fig', '%s g' % cell, 'size', entry='wp:x/p1/s2')]}
        lines, pairs = anage_table.on_the_pages(made_of, lambda address: pages[address])
        self.assertEqual({l['page']: (l['decision'], l['relations'], l['differs']) for l in lines if l['fact'] == 'weight'},
                         {'a-bird': (S.HAS, '%s | %s' % (S.SAME, S.OTHER), 'yes'), 'the-same-bird': (S.HAS, '%s | %s' % (S.SAME, S.SAME), 'no')},
                         'a line beside two figures of the page, one of them another number, is not marked as differing')
        self.assertEqual(anage_table.counts(table, cards, facts, [], [], lines, pairs)['on_the_pages']['of_those_the_page_has'],
                         {'differs': 1, 'the_same_or_inside_the_span': 1, 'not_compared': 0})
        self.assertEqual([(p['page'], p['page_statement'], p['relation']) for p in pairs if p['fact'] == 'weight'], [('a-bird', 'weight-2', S.OTHER)])

    def test_the_commands_say_no_where_they_should(self):
        archive, legal = given(self, 'ANAGE_ARCHIVE', 'the archive'), given(self, 'ANAGE_LEGAL_PAGE', 'the host’s page on its terms')
        download = given(self, 'ANAGE_DOWNLOAD_PAGE', 'the host’s page of its files')
        table = the_table(self)
        row = next(r for r in table.birds if all(anage_rule.write(fid, r)['line'] for fid in anage_rule.FACT_IDS))
        top = a_folder(self)
        cards = [card(1, 'A bird', anage.name_of(row), 'a-bird'), card(2, 'A bird of no row', 'Qqqqqqqq zzzzzzzz')]
        coverage, records, out = os.path.join(top, 'cards.tsv'), os.path.join(top, 'records'), os.path.join(top, 'tables')
        os.mkdir(records)
        for path, head, rows in ((coverage, list(cards[0]), cards),
                                 (os.path.join(records, 'a-bird.tsv'), THE_36, [page_line('weight', 'fig', '1 g', 'size')])):
            with open(path, 'w', encoding='utf-8', newline='') as f:
                f.write('\t'.join(head) + '\n' + ''.join('\t'.join(r[c] for c in head) + '\n' for r in rows))

        def run(main, *argv):
            words = io.StringIO()
            try:
                with contextlib.redirect_stdout(words), contextlib.redirect_stderr(words):
                    code = main(list(argv))
            except SystemExit as e:
                if not str(e).startswith('the record this command makes does not hold'):
                    raise
                self.skipTest('the command of the tables makes none, for the record it would make does not hold (the tests of the record say why): %s' % str(e)[:200])
            return code, words.getvalue()
        # the command of the tables
        where = ('--archive', archive, '--coverage', coverage, '--out', out)
        code, words = run(anage_table.main, 'make', *where)
        self.assertEqual((code, sorted(os.listdir(out))), (0, ['ANAGE-FACTS.tsv', 'ANAGE-RECORD.tsv', 'COUNTS.json', 'NOT-FOUND.tsv', 'TEXTS-TO-TRANSLATE.tsv']), words)
        self.assertEqual(run(anage_table.main, 'check', *where), (0, 'the 5 tables are what this command makes today\n'))
        where += ('--records', records)
        code, words = run(anage_table.main, 'check', *where)
        self.assertEqual((code, words.split('\n')[1:]), (1, ['missing: DIFFERS.tsv', 'missing: ON-THE-PAGES.tsv', '3 of the 7 tables are not what this command makes today', '']))
        self.assertTrue(words.startswith('differs: COUNTS.json, first at line '), 'with the pages’ records the sheet of counts says more: %s' % words)
        self.assertEqual(run(anage_table.main, 'make', *where)[0], 0)
        self.assertEqual(run(anage_table.main, 'check', *where), (0, 'the 7 tables are what this command makes today\n'))
        with open(os.path.join(out, 'DIFFERS.tsv'), encoding='utf-8', newline='') as f:
            self.assertEqual([l.split('\t')[:6] for l in f.read().split('\n')[1:-1]], [['1', 'A bird', anage.name_of(row), 'a-bird', 'weight', 'weight']])
        path = os.path.join(out, 'ANAGE-FACTS.tsv')
        with open(path, encoding='utf-8', newline='') as f:
            text = f.read()
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(text.replace('\tA bird\t', '\tA bird?\t'))
        self.assertEqual(run(anage_table.main, 'check', *where),
                         (1, 'differs: ANAGE-FACTS.tsv, first at line 2\n1 of the 7 tables are not what this command makes today\n'), 'a changed table is passed')
        other = os.path.join(top, 'another.zip')
        with open(other, 'wb') as f:
            f.write(the_archive(self) + b' ')
        code, words = run(anage_table.main, 'check', '--archive', other, '--coverage', coverage, '--out', out)
        self.assertEqual((code, words[:9]), (1, 'refused: '), 'tables are made of an archive that is not the pinned one')
        for argv in ((), ('again',) + where, ('make', '--archive', archive, '--coverage', coverage), ('check', '--archive', archive, '--out')):
            self.assertEqual(run(anage_table.main, *argv)[0], 2, 'a command that says too little is run: %s' % ' '.join(argv))
        for text, lacks in (('id\tname\n1\tA bird\n', 'kind, set, scientific, page, parts_missing'), ('\t'.join(cards[0]) + '\n', 'every line')):
            with open(os.path.join(top, 'no-cards.tsv'), 'w', encoding='utf-8', newline='') as f:
                f.write(text)
            with self.assertRaises(SystemExit) as no:
                anage_table.main(['make', '--archive', archive, '--coverage', os.path.join(top, 'no-cards.tsv'), '--out', out])
            self.assertTrue(str(no.exception).endswith('is no table of cards: it lacks %s' % lacks), str(no.exception))
        for cell in ('two\tcells', 'two\nlines'):
            with self.assertRaises(SystemExit):
                anage_table.tsv(['a'], [{'a': cell}])
        held = anage_record.problems
        anage_record.problems = lambda *given: [{'says': 'a fault made up for this test', 'bird': 'A bird'}]
        try:
            with self.assertRaises(SystemExit) as no:
                anage_table.make(archive, coverage)
        finally:
            anage_record.problems = held
        self.assertEqual(str(no.exception), 'the record this command makes does not hold: a fault made up for this test (A bird)')
        # the command of the pin
        more = anage.terms_problems(PIN, anage.read_bytes(legal), anage.read_bytes(download)) + anage.copyright_problems(PIN, anage.read_bytes(legal))
        code, words = run(anage.main, 'check', '--archive', archive, '--legal', legal, '--download', download)
        self.assertEqual((code, words.split('\n')[1:-1]), (1, ['refused: %s' % m for m in more]) if more else (
            0, ['the licence and what the host asks as a credit stand where the pin says (%s, read on %s)' % (PIN['licence']['name'], PIN['licence']['terms_read'])]),
            'the command does not say of the terms what the two checks of the terms say')
        self.assertEqual(words.split('\n')[0], 'the archive is the pinned one: %d bytes, %s, %d rows, %d of them birds' % (
            PIN['file']['bytes'], PIN['release']['name'], len(table.rows), len(table.birds)))
        self.assertEqual(run(anage.main, 'check', '--archive', archive)[1].count('\n'), 1, 'without the two pages the terms are not said to stand')
        code, words = run(anage.main, 'check', '--archive', other, '--legal', download, '--download', legal)
        self.assertEqual(code, 1)
        self.assertTrue(words.count('refused: ') >= 3 and 'stand where the pin says' not in words and 'is the pinned one' not in words, words)
        code, words = run(anage.main, 'check', '--archive', archive, '--legal', legal)
        self.assertEqual((code, words.split('\n')[1:]), (1, ['refused: give both pages or neither (--legal, --download)', '']))
        code, words = run(anage.main, 'row', '--archive', archive, anage.name_of(row))
        self.assertEqual((code, words.split('\n')[:-1]), (0, ['%-34s %s' % (c, row[c]) for c in table.header]))
        self.assertEqual(run(anage.main, 'row', '--archive', archive, 'Qqqqqqqq zzzzzzzz'), (1, 'Qqqqqqqq zzzzzzzz: %s\n' % anage.row_for(table, 'Qqqqqqqq zzzzzzzz')[1]))
        self.assertEqual(run(anage.main, 'row', '--archive', other, anage.name_of(row))[0], 1)
        for argv in ((), ('rows', '--archive', archive), ('check',), ('check', '--archive')):
            self.assertEqual(run(anage.main, *argv)[0], 2, 'a command that says too little is run: %s' % ' '.join(argv))

    def test_the_sheet_for_the_translation_holds_every_fixed_word(self):
        sheet = anage_table.texts_table()
        self.assertEqual([list(r) for r in sheet], [anage_table.TEXTS_HEAD] * len(sheet))
        self.assertEqual(sorted(r['text'] for r in sheet), sorted(set(anage_rule.fixed_words())))
        self.assertEqual(len({r['key'] for r in sheet}), len(sheet))
        self.assertTrue(all(r['translate'] in ('yes', 'part', 'no') and r['rule'] and r['words'] == str(len(r['text'].split())) for r in sheet))
        gaps = [r for r in sheet if '{' in r['text']]
        self.assertTrue(gaps and all(r['translate'] == 'part' for r in gaps), 'a text with a place for a figure is translated in part')
        marks = {r['key']: r['mark'] for r in sheet}
        self.assertEqual({k: m for k, m in marks.items() if k.split(':')[1] in ('box', 'sources')},
                         {'anage:box:title': 'data-label', 'anage:box:cells': 'data-source', 'anage:box:references': 'data-label', 'anage:box:source': 'data-source',
                          'anage:box:link': 'data-label', 'anage:sources:line': 'data-source', 'anage:sources:link': 'data-label', 'anage:sources:licence': 'data-label',
                          'anage:sources:holder': 'data-source'},
                         'a text that names the source is marked as a label, or a label as a text of the source')
        self.assertEqual(({m for k, m in marks.items() if k.startswith('anage:pattern:')}, {m for k, m in marks.items() if k.startswith('anage:unit:')}),
                         ({'data-fact'}, {'data-label'}))
        self.assertEqual({k: m for k, m in marks.items() if k.startswith('anage:also:')}, {'anage:also:years': 'data-fact', 'anage:also:kilograms': 'data-fact'})


if __name__ == '__main__':
    unittest.main()
