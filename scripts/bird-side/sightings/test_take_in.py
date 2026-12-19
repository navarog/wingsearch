#!/usr/bin/env python3
"""test_take_in.py: the tests of the sightings' way into the repository and of the check that holds it.

    python3 -I -B scripts/bird-side/sightings/test_take_in.py

The way in (sightings_take_in.py) and the check (sightings_check.py) are tried on runs of sightings.py that the
tests make themselves, of made-up counts under the name and with the record of a download, as a download would
come. Everything is written into folders of the tests' own (`--into`), which are taken away when the tests
end: nothing here writes into the repository, and no count of these tests is a fact about a bird.

Three tests read the repository itself: that it passes the check as it stands, that its approved list is the
words the tool writes, and that a second run of `--again` on it would change nothing.

The last tests are of made_up_site.py, which writes made-up maps in the shape of the site's files for the
browser tests and for pictures: that every file it writes says that it is made up, that it writes nowhere
in a repository or a build, and that neither the way in nor the check takes what it wrote.

Standard library only. No request.
"""
import contextlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import made_up  # noqa: E402
import made_up_site  # noqa: E402
import sightings  # noqa: E402
import sightings_check  # noqa: E402
import sightings_read  # noqa: E402
import sightings_rule  # noqa: E402
import sightings_site  # noqa: E402
import sightings_take_in  # noqa: E402
import sightings_words  # noqa: E402
import test_sightings as T  # noqa: E402  (its helpers: a folder of a test's own, a download's two files, a table of counts)
from sightings_land import Land  # noqa: E402
from sightings_site import INDEX, MANIFEST, RECORDS, SERVED  # noqa: E402

ROOT = sightings_site.ROOT
PARTS_INDEX = os.path.join(ROOT, 'src', 'assets', 'data', 'bird-side', 'index.json')
FOUR = ('acorn-woodpecker', 'red-crossbill', 'sri-lanka-frogmouth', 'swainsons-hawk')
_made = {}


def run_the_tool(counts, out, *more):
    """A run of sightings.py for every card, on a file of counts or on several read as one; gives what it printed."""
    said = io.StringIO()
    files = [counts] if isinstance(counts, str) else list(counts)
    with contextlib.redirect_stdout(said), contextlib.redirect_stderr(said):
        code = sightings.main(files + ['--keys', T.KEYS, '--map', T.MAP, '--out', out, '--cards', 'all', '--index', PARTS_INDEX] + list(more))
    assert code == 0, said.getvalue()
    return said.getvalue()


def the_views_with_one_map():
    """The line the tool says of the four views when one bird that has a page gets a map of sightings and no
    other bird gets one. How many birds have a page is read from the site's index of its pages, and how many
    cards there are from the keys: neither is written out here, because the pages come to more birds with
    every hand-over of pages, and a number of them written here was true of one day's index. Every card can
    have a page: the line then says that no card has neither."""
    with open(PARTS_INDEX, encoding='utf-8') as f:
        site = json.load(f)['birds']
    cards = sightings_read.read_keys(T.KEYS)[0]
    pages = sum(c['scientific'] in site for c in cards)
    assert 1 < pages <= len(cards), (pages, len(cards))
    return 'both views, Sightings first: 1; Range only: %d; Sightings alone: 0; neither: %d' % (pages - 1, len(cards) - pages)


def a_run(name='download', meta=None, counts=None):
    """A run of the tool on a download's two files, made once for each name: never changed, a test changes a copy."""
    if name not in _made:
        if counts is None:
            counts, _ = T.a_gbif_download(meta or T.META)
        out = os.path.join(T.scratch(), 'run')
        run_the_tool(counts, out)
        _made[name] = out
    return _made[name]


def a_copy(run=None):
    to = os.path.join(T.scratch(), 'run')
    shutil.copytree(run or a_run(), to)
    return to


REGION = 'mainland Australia and Tasmania'
FILED = 'records filed under T. guttata, Australia only'
# The legend's line of every name the table of names joins for a region alone, in the order they were added to the approved list
FILED_LINES = (FILED, 'records filed under P. ruber, the Americas only', 'records filed under A. novaeseelandiae, Australia and New Zealand only',
               'records filed under M. javanica, South-East Asia to Australia only')
SECOND = {'key': '0005678-261209123456789', 'doi': '10.15468/dl.xyz789', 'licence': 'http://creativecommons.org/licenses/by/4.0/legalcode'}
SEVEN = ('acorn-woodpecker', 'australian-zebra-finch', 'coopers-hawk', 'red-cockaded-woodpecker', 'red-crossbill', 'sri-lanka-frogmouth',
         'swainsons-hawk')


def a_run_of_two():
    """A run on two downloads read as one, whose keys are codes: the file of a full request and the file of a request
    that follows it (made_up.py: codes, follow-up), each under a download's name and with a record of its own. One
    bird's lines lie in both files, one bird's in the second alone, and one bird's name is joined for a region alone."""
    if 'two' not in _made:
        first = T.a_download_of(T.made('codes'), T.KEY, T.META['doi'], T.META['license'])
        second = T.a_download_of(T.made('follow-up'), SECOND['key'], SECOND['doi'], SECOND['licence'], created='2026-12-09T08:00:00.000+00:00')
        out = os.path.join(T.scratch(), 'run')
        run_the_tool([first, second], out)
        _made['two'] = out
        _made['two-files'] = (first, second)
    return _made['two']


def a_made_up_run():
    if 'made-up' not in _made:
        out = os.path.join(T.scratch(), 'run')
        run_the_tool(T.five(), out)
        _made['made-up'] = out
    return _made['made-up']


def a_download_of(lines, key='0005678-261208123456789'):
    """A download's two files around a table of counts that a test writes."""
    d = T.scratch()
    counts = os.path.join(d, 'gbif-%s.zip' % key)
    with zipfile.ZipFile(counts, 'w', zipfile.ZIP_DEFLATED) as z:
        z.write(T.table(lines), '%s.csv' % key)
    with open(os.path.join(d, 'gbif-%s.meta.json' % key), 'w', encoding='utf-8') as f:
        json.dump(dict(T.META, key=key), f)
    return counts


def take_in(*args):
    """(the exit code, what was printed) of the way in."""
    said = io.StringIO()
    with contextlib.redirect_stdout(said):
        code = sightings_take_in.main(list(args))
    return code, said.getvalue()


def check(into):
    said = io.StringIO()
    with contextlib.redirect_stdout(said):
        code = sightings_check.main(['--into', into])
    return code, said.getvalue()


def the_command(name, *args):
    """(the exit code, what was printed) of one of the two commands, started as somebody at a keyboard starts it."""
    run = subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, name)] + list(args),
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
    return run.returncode, run.stdout


def files_in(folder):
    out = {}
    for where, _, names in os.walk(folder):
        for name in names:
            path = os.path.join(where, name)
            with open(path, 'rb') as f:
                out[os.path.relpath(path, folder).replace(os.sep, '/')] = f.read()
    return out


def taken_in(run=None):
    """A folder that a run was taken into: a state of the repository's sightings, for a test to change."""
    into = T.scratch()
    code, said = take_in(run or a_run(), '--into', into)
    assert code == 0, said
    return into


def change(run, name, how):
    """Changes a bird's record of a run by a function of the record."""
    path = os.path.join(run, name + '.json')
    with open(path, encoding='utf-8') as f:
        record = json.load(f)
    how(record)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(json.dumps(record, ensure_ascii=False, indent=1, sort_keys=True) + '\n')


def plant(into, rel, data):
    """Writes a file of a taken-in state and puts its SHA-256 into the list, as somebody would who went round the way in."""
    path = os.path.join(into, *rel.split('/'))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(data)
    manifest = os.path.join(into, *MANIFEST.split('/'))
    with open(manifest, encoding='utf-8') as f:
        listed = json.load(f)
    listed['files'][rel] = sightings_site.sha256(data)
    with open(manifest, 'w', encoding='utf-8', newline='') as f:
        f.write(sightings_site.as_json(listed))


def served(into, name):
    with open(os.path.join(into, *SERVED.split('/'), name + '.json'), encoding='utf-8') as f:
        return json.load(f)


def plant_piece(into, name, how):
    """Changes the piece the site serves for a bird, by a function of its text, and puts the list right."""
    doc = served(into, name)
    changed = how(doc['piece'])
    assert changed != doc['piece'], 'the fault was not planted: its place is not in the piece'
    doc['piece'] = changed
    plant(into, '%s/%s.json' % (SERVED, name), sightings_site.as_json(doc).encode('utf-8'))


class TheWayIn(unittest.TestCase):
    def refused(self, run, *sentences):
        """The way in refuses the run with these words and writes nothing."""
        into = T.scratch()
        code, said = take_in(run, '--into', into)
        self.assertEqual(code, 2, said)
        self.assertIn('refused, and nothing written.', said)
        for sentence in sentences:
            self.assertIn(sentence, said)
        self.assertEqual(files_in(into), {})
        return said

    def test_a_run_of_a_download_is_taken_in_and_a_second_time_changes_nothing(self):
        run, into = a_run(), T.scratch()
        # --check says what would be written and writes nothing
        code, said = take_in(run, '--check', '--into', into)
        self.assertEqual(code, 1, said)
        self.assertIn('10 files would be written, 0 would be taken out', said)
        self.assertEqual(files_in(into), {})
        code, said = take_in(run, '--into', into)
        self.assertEqual(code, 0, said)
        self.assertIn('the run names 747 cards and gives 4 of them a map', said)
        self.assertIn('new (4): acorn-woodpecker, red-crossbill, sri-lanka-frogmouth, swainsons-hawk', said)
        self.assertIn('sightings_check: 4 birds have a map of recorded sightings', said)
        files = files_in(into)
        self.assertEqual(sorted(files), sorted(['%s/%s.json' % (folder, name) for folder in (RECORDS, SERVED) for name in FOUR] + [INDEX, MANIFEST]))
        for name in FOUR:
            with open(os.path.join(run, name + '.json'), 'rb') as f:
                self.assertEqual(files['%s/%s.json' % (RECORDS, name)], f.read())           # the record as the run wrote it
            with open(os.path.join(run, name + '.html'), encoding='utf-8', newline='') as f:
                piece = f.read()
            doc = json.loads(files['%s/%s.json' % (SERVED, name)].decode('utf-8'))
            self.assertEqual(sorted(doc), ['bird', 'labels', 'piece', 'slug'])
            self.assertEqual(doc['piece'], piece)                                            # the piece, byte for byte
            self.assertEqual(doc['slug'], name)
            self.assertEqual(doc['labels'][0], 'Recorded sightings since 2000')
            self.assertEqual(len(doc['labels']), 13)
        index = json.loads(files[INDEX].decode('utf-8'))
        self.assertEqual(index['birds'], {'Batrachostomus moniliger': 'sri-lanka-frogmouth', 'Buteo swainsoni': 'swainsons-hawk',
                                          'Loxia curvirostra': 'red-crossbill', 'Melanerpes formicivorus': 'acorn-woodpecker'})
        listed = json.loads(files[MANIFEST].decode('utf-8'))
        self.assertEqual(listed['files'], {rel: sightings_site.sha256(data) for rel, data in files.items() if rel != MANIFEST})
        self.assertEqual(listed['birds'], 4)
        self.assertEqual(listed['download']['doi'], '10.15468/dl.abc123')
        self.assertEqual(listed['download']['licence'], 'CC BY-NC 4.0')
        # the same run a second time
        code, said = take_in(run, '--into', into)
        self.assertEqual(code, 0, said)
        self.assertIn('Nothing to change.', said)
        self.assertEqual(files_in(into), files)
        self.assertEqual(take_in(run, '--check', '--into', into)[0], 0)
        self.assertEqual(take_in('--again', '--check', '--into', into)[0], 0)

    def test_it_takes_out_what_an_earlier_run_of_its_own_left(self):
        into = taken_in()
        # a later download in which one of the four birds has lines
        lines = ['2478133\tMelanerpes formicivorus\t%d\t%d\t10\t2\t1' % (a, b) for a in range(72, 80) for b in range(-244, -236)]
        later = os.path.join(T.scratch(), 'run')
        run_the_tool(a_download_of(lines), later)
        code, said = take_in(later, '--into', into)
        self.assertEqual(code, 0, said)
        self.assertIn('out (3): red-crossbill, sri-lanka-frogmouth, swainsons-hawk', said)
        self.assertEqual(sorted(files_in(into)), sorted([RECORDS + '/acorn-woodpecker.json', SERVED + '/acorn-woodpecker.json', INDEX, MANIFEST]))
        # and no bird at all
        code, said = take_in('--none', '--into', into)
        self.assertEqual(code, 0, said)
        self.assertIn('sightings_check: 0 birds have a map of recorded sightings', said)
        files = files_in(into)
        self.assertEqual(sorted(files), sorted([INDEX, MANIFEST]))
        self.assertEqual(json.loads(files[INDEX].decode('utf-8'))['birds'], {})
        self.assertIsNone(json.loads(files[MANIFEST].decode('utf-8'))['download'])
        self.assertFalse(os.path.exists(os.path.join(into, *RECORDS.split('/'))))

    def test_made_up_counts_never_come_in(self):
        # a run of made-up counts, as the tool marks it
        self.refused(a_made_up_run(), 'The run\'s table says its numbers are “made-up counts, not data”: only the maps of a download come onto the site.')
        # a made-up bird's record and piece among a download's
        run = a_copy()
        for ext in ('.json', '.html'):
            shutil.copy(os.path.join(a_made_up_run(), 'acorn-woodpecker' + ext), os.path.join(run, 'acorn-woodpecker' + ext))
        said = self.refused(run, 'acorn-woodpecker: the record says its counts are made up (`made_up`): made-up counts never come onto the site')
        self.assertIn('acorn-woodpecker: an element the pages are not made of: <rect>', said)      # the band over a made-up map
        self.assertIn('acorn-woodpecker: “Made-up counts, not data” is a text that nothing accounts for', said)
        # a record that says so, whatever else it says
        run = a_copy()
        change(run, 'red-crossbill', lambda r: r.update(made_up=True))
        self.refused(run, 'red-crossbill: the record says its counts are made up')
        run = a_copy()
        change(run, 'red-crossbill', lambda r: r.pop('made_up'))
        self.refused(run, 'red-crossbill: the record says its counts are made up')

    def test_a_record_has_to_name_what_its_map_rests_on(self):
        for field, sentence in (('file_sha256', 'does not name the file of counts by its SHA-256 (`file_sha256`)'),
                                ('doi', 'does not name the download by its DOI (`doi`)'),
                                ('licence', 'does not name the licence the download states (`licence`)'),
                                ('date', 'does not say the day of the download (`date`)'),
                                ('keys', 'does not say which keys the file of counts gave for the bird\'s lines (`keys`: each a code or a number, as text)'),
                                ('names', 'does not say which names the bird\'s lines came under (`names`)')):
            for how in (lambda r: r.pop(field), lambda r: r.update({field: None})):
                run = a_copy()
                change(run, 'swainsons-hawk', how)
                self.refused(run, 'swainsons-hawk: the record ' + sentence)
        for field, value, sentence in (('file_sha256', 'abc', 'does not name the file of counts'), ('doi', 'doi.org/10.1/x y', 'does not name the download by its DOI'),
                                       ('licence', 'CC BY-SA 4.0', 'names one that is not known (CC0 1.0, CC BY 4.0, CC BY-NC 4.0)'),
                                       ('licence_address', 'http://creativecommons.org/licenses/by/4.0/legalcode', 'is not the address of CC BY-NC 4.0'),
                                       ('licence_address', None, 'is not the address of CC BY-NC 4.0')):
            run = a_copy()
            change(run, 'swainsons-hawk', lambda r: r.update({field: value}))
            self.refused(run, 'swainsons-hawk: ', sentence)
        # the keys are what the file gave, as text: a download's key is a code, and a number is written as text too
        with open(os.path.join(a_run(), 'swainsons-hawk.json'), encoding='utf-8') as f:
            record = json.load(f)
        number = next(c['keys'] for c in sightings_read.read_keys(T.KEYS)[0] if c['scientific'] == 'Buteo swainsoni')
        self.assertEqual((record['keys'], record['names']), ([str(k) for k in number], ['Buteo swainsoni']))
        for keys, names, sentence in (([2480487], None, 'does not say which keys the file of counts gave'),
                                      (['a key with spaces'], None, 'does not say which keys the file of counts gave'),
                                      (None, ['Buteo swainsoni', 7], 'does not say which names the bird\'s lines came under'),
                                      ([], [], 'names neither a key nor a name of the bird\'s lines (`keys`, `names`)')):
            run = a_copy()
            change(run, 'swainsons-hawk', lambda r: r.update({k: v for k, v in (('keys', keys), ('names', names)) if v is not None}))
            self.refused(run, 'swainsons-hawk: the record ' + sentence)
        for keys, names in ((['2XY9', 'N7TQ'], ['Buteo swainsoni']), ([], ['Buteo swainsoni']), (['2XY9'], [])):
            run = a_copy()
            change(run, 'swainsons-hawk', lambda r: r.update(keys=keys, names=names))
            code, said = take_in(run, '--into', T.scratch())
            self.assertEqual(code, 0, said)

    def test_a_record_names_its_download_by_its_doi_and_never_by_its_key_or_a_files_name(self):
        # a record that names the download's key beside its DOI
        run = a_copy()
        change(run, 'swainsons-hawk', lambda r: r.update(download_key=T.KEY))
        self.refused(run, 'swainsons-hawk: the record has `download_key`, which a record does not keep: it names a download by its DOI and a file of '
                          'counts by its SHA-256, never by a key of the download or by a file\'s name')
        # the file's name, a path: anything a record does not keep
        run = a_copy()
        change(run, 'swainsons-hawk', lambda r: r.update(file='gbif-%s.zip' % T.KEY, path='/somewhere/inbox'))
        self.refused(run, 'swainsons-hawk: the record has `file`, `path`, which a record does not keep')
        # and of a further file, where the lines came from two files read as one
        run = a_copy(a_run_of_two())
        change(run, 'acorn-woodpecker', lambda r: r['also'][0].update(download_key=SECOND['key']))
        self.refused(run, 'acorn-woodpecker: the record\'s further file 1 (`also`) has `download_key`, which a record does not keep')
        # what is taken in of a download names neither its key nor its file: not a record, not a served file, not
        # the list of what was taken in, which names each download by five things
        for run, keys in ((a_run(), (T.KEY,)), (a_run_of_two(), (T.KEY, SECOND['key']))):
            files = files_in(taken_in(run))
            self.assertTrue(len(files) > 4, sorted(files))
            for rel, data in files.items():
                for never in keys + ('gbif-', '.zip', '.meta.json'):
                    self.assertNotIn(never.encode('utf-8'), data, rel)
            listed = json.loads(files[MANIFEST].decode('utf-8'))['download']
            for download in [listed] + listed.get('also', []):
                self.assertEqual(sorted(k for k in download if k != 'also'), ['date', 'doi', 'file_sha256', 'licence', 'licence_address'])

    def test_a_piece_has_to_be_what_its_record_makes_byte_for_byte(self):
        run = a_copy()
        path = os.path.join(run, 'red-crossbill.html')
        with open(path, encoding='utf-8', newline='') as f:
            piece = f.read()
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(piece.replace('class="s1"', 'class="s2"', 1))                      # one hexagon a shade darker
        self.refused(run, 'red-crossbill: the piece is not what its record makes with the repository\'s map (first at character')
        run = a_copy()                                                                 # a record that says more than the piece draws
        change(run, 'red-crossbill', lambda r: r['drawn'][0].__setitem__(2, r['drawn'][0][2] * 100))
        self.refused(run, 'red-crossbill: the piece is not what its record makes')
        run = a_copy()                                                                 # a piece with a line end more
        with open(path.replace(os.path.dirname(path), run), 'a', encoding='utf-8', newline='') as f:
            f.write('\n')
        self.refused(run, 'red-crossbill: the piece is not what its record makes')
        # and again() itself: the piece and the picture of every bird of the run, from the record alone
        land = Land(T.MAP)
        for name in FOUR:
            with open(os.path.join(a_run(), name + '.json'), encoding='utf-8') as f:
                record = json.load(f)
            for ext, made in zip(('.svg', '.html'), sightings.again(record, land)):
                with open(os.path.join(a_run(), name + ext), encoding='utf-8', newline='') as f:
                    self.assertEqual(made, f.read(), name + ext)

    def test_a_bird_has_to_be_a_card_of_the_site(self):
        run = a_copy()
        change(run, 'sri-lanka-frogmouth', lambda r: r.update(scientific='Avis ignota'))
        self.refused(run, 'sri-lanka-frogmouth: "Avis ignota" is no card of the site')
        run = a_copy()                                               # a name the site has for another bird
        change(run, 'sri-lanka-frogmouth', lambda r: r.update(bird='Acorn Woodpecker'))
        self.refused(run, 'sri-lanka-frogmouth: the record calls the bird "Acorn Woodpecker", and the site\'s card of Batrachostomus moniliger is "Sri Lanka Frogmouth"')
        run = a_copy()                                               # a name that would leave the folder
        change(run, 'sri-lanka-frogmouth', lambda r: r.update(slug='../x'))
        self.refused(run, 'does not name itself (`slug`)')

    def test_the_run_has_to_be_whole_and_of_one_download(self):
        run = a_copy()
        for ext in ('.json', '.html', '.svg'):
            os.remove(os.path.join(run, 'red-crossbill' + ext))
        self.refused(run, 'The run\'s table gives 4 birds a map and the folder holds the records of 3: Red Crossbill has none. Run sightings.py with `--cards all`.')
        run = a_copy()
        os.remove(os.path.join(run, 'red-crossbill.html'))
        self.refused(run, 'The run has the record red-crossbill.json and no piece red-crossbill.html beside it.')
        run = a_copy()
        os.remove(os.path.join(run, 'birds.tsv'))
        self.refused(run, 'holds no birds.tsv: it is not a folder that sightings.py wrote.')
        run = a_copy()                                               # a record of a bird that the table gives no map
        with open(os.path.join(run, 'birds.tsv'), encoding='utf-8', newline='') as f:
            table = f.read()
        with open(os.path.join(run, 'birds.tsv'), 'w', encoding='utf-8', newline='') as f:
            f.write(re.sub(r'(\tRed Crossbill\t[^\n]*?)\tmap\t', r'\1\tfalls back\t', table))
        self.refused(run, 'The run holds a record that its table gives no map: Red Crossbill.')
        # one bird's files from a second download: each passes by itself, and together they are of two
        other = a_run('another download', meta=dict(T.META, doi='10.15468/dl.zzz999'))
        run = a_copy()
        for ext in ('.json', '.html'):
            shutil.copy(os.path.join(other, 'swainsons-hawk' + ext), os.path.join(run, 'swainsons-hawk' + ext))
        said = self.refused(run, 'the records do not name one download: `doi` is "10.15468/dl.abc123" in some and "10.15468/dl.zzz999"')
        self.assertEqual(said.count('\n'), 2, said)                 # and nothing else is said against them

    def test_a_run_of_two_files_read_as_one_names_both_downloads(self):
        run, into = a_run_of_two(), T.scratch()
        code, said = take_in(run, '--into', into)
        self.assertEqual(code, 0, said)
        self.assertIn('the run names 747 cards and gives 7 of them a map', said)
        self.assertIn('new (7): %s' % ', '.join(SEVEN), said)
        files = files_in(into)
        first, second = _made['two-files']
        also = [{'file_sha256': sightings_read.sha256_of(second), 'doi': SECOND['doi'], 'date': '09 December 2026', 'licence': 'CC BY 4.0',
                 'licence_address': SECOND['licence']}]
        listed = json.loads(files[MANIFEST].decode('utf-8'))
        self.assertEqual(listed['download'], {'file_sha256': sightings_read.sha256_of(first), 'doi': T.META['doi'], 'date': '08 December 2026',
                                              'licence': 'CC BY-NC 4.0', 'licence_address': T.META['license'], 'also': also})
        one, two = (sightings_words.sightings_credit(d) for d in (listed['download'], also[0]))
        self.assertIn('https://doi.org/10.15468/dl.abc123. Licence: CC BY-NC 4.0', one)
        self.assertIn('https://doi.org/10.15468/dl.xyz789. Licence: CC BY 4.0', two)
        for name, lines_from, credits in (('acorn-woodpecker', [0], [one]), ('coopers-hawk', [1], [two]), ('red-cockaded-woodpecker', [0, 1], [one, two])):
            record = json.loads(files['%s/%s.json' % (RECORDS, name)].decode('utf-8'))
            self.assertEqual((record['also'], record['lines_from']), (also, lines_from), name)
            piece = json.loads(files['%s/%s.json' % (SERVED, name)].decode('utf-8'))['piece']
            self.assertEqual(re.findall(r'<span data-seen="credit">([^<]*)</span>', piece), credits, name)
        # a key of a download is a code, and the record keeps it as the file gave it
        record = json.loads(files['%s/acorn-woodpecker.json' % RECORDS].decode('utf-8'))
        self.assertTrue(len(record['keys']) == 1 and re.fullmatch(r'[0-9A-Z]{4,5}', record['keys'][0]) and not record['keys'][0].isdigit(), record['keys'])
        self.assertEqual(check(into)[0], 0)
        self.assertEqual(take_in('--again', '--check', '--into', into)[0], 0)

        # what a record says of a further file is held as what it says of the first
        def further(how):
            def change_it(r):
                how(r)
            return change_it

        for name, how, sentences in (
                ('acorn-woodpecker', lambda r: r['also'][0].update(doi='doi.org/10.1/x y'),
                 ('acorn-woodpecker: the record\'s further file 1 (`also`) does not name the download by its DOI (`doi`)',)),
                ('acorn-woodpecker', lambda r: r['also'][0].update(licence='CC BY-SA 4.0'),
                 ('acorn-woodpecker: the record\'s further file 1 (`also`) does not name the licence the download states (`licence`), or names one that is not known',)),
                ('acorn-woodpecker', lambda r: r['also'][0].update(file_sha256=r['file_sha256']),
                 ('acorn-woodpecker: the record names one file of counts twice (`file_sha256`, `also`)',)),
                ('acorn-woodpecker', lambda r: r.pop('also'),
                 ('acorn-woodpecker: the record does not name every further file of counts with its download (`also`), or says which files gave the bird\'s lines (`lines_from`) without naming them',)),
                ('acorn-woodpecker', lambda r: r.update(lines_from=[2]),
                 ('acorn-woodpecker: the record does not say which of its files gave the bird\'s lines (`lines_from`: the files\' places, counted from 0)',)),
                ('acorn-woodpecker', lambda r: r.update(lines_from=[1, 0]), ('does not say which of its files gave the bird\'s lines',)),
                # the credit names every download the bird's lines came from, and no other
                ('red-cockaded-woodpecker', lambda r: r.update(lines_from=[0]),
                 ('red-cockaded-woodpecker: the credit is not the fixed sentence with the DOI, the date and the licence of each download the bird\'s lines came from (“%s”)' % one,)),
                ('acorn-woodpecker', lambda r: r.update(lines_from=[0, 1]),
                 ('acorn-woodpecker: the credit is not the fixed sentence with the DOI, the date and the licence of each download the bird\'s lines came from (“%s” “%s”)' % (one, two),)),
                # every record names the same files
                ('acorn-woodpecker', lambda r: r['also'][0].update(doi='10.15468/dl.zzz999'),
                 ('the records do not name one download: `also` is ',))):
            copy = a_copy(run)
            change(copy, name, further(how))
            self.refused(copy, *sentences)

    def test_a_name_joined_for_a_region_is_said_by_the_record_as_the_table_of_names_says_it(self):
        run = a_run_of_two()
        with open(os.path.join(run, 'australian-zebra-finch.json'), encoding='utf-8') as f:
            record = json.load(f)
        self.assertEqual((record['filed_under'], record['words']['filed_under'], record['names']),
                         ([{'name': 'Taeniopygia guttata', 'region': REGION}], [FILED], ['Taeniopygia guttata']))
        into = taken_in(run)
        doc = served(into, 'australian-zebra-finch')
        self.assertEqual((doc['labels'][3:5], len(doc['labels'])), (['Records in a hexagon', FILED], 14))
        self.assertEqual(len(served(into, 'acorn-woodpecker')['labels']), 13)
        self.assertEqual(sightings_site.Site().regions['Taeniopygia guttata'], REGION)
        self.assertEqual(sorted(sightings_words.filed_under_line(*of) for of in sightings_site.Site().regions.items()), sorted(FILED_LINES))
        for name, how, sentences in (
                # the table of names joins the name for the region alone: a record that does not say so is refused
                ('australian-zebra-finch', lambda r: r.pop('filed_under'),
                 ('australian-zebra-finch: the table of names joins the name Taeniopygia guttata for the region "%s" alone, and the record says nothing of a region (`filed_under`)' % REGION,
                  'australian-zebra-finch: the legend\'s lines on the names the records are filed under (`words.filed_under`) are not what the record\'s `filed_under` makes',
                  'australian-zebra-finch: “%s” says under which name the records are filed, and the record does not say so (`filed_under`)' % FILED)),
                ('australian-zebra-finch', lambda r: r['words'].pop('filed_under'),
                 ('australian-zebra-finch: the legend\'s lines on the names the records are filed under (`words.filed_under`) are not what the record\'s `filed_under` makes',)),
                ('australian-zebra-finch', lambda r: r['filed_under'][0].update(region='the Moon'),
                 ('australian-zebra-finch: the record does not say, of each name that is the bird\'s in one region alone, the name and a region this tool knows (`filed_under`)',)),
                ('australian-zebra-finch', lambda r: r['filed_under'].append({'name': 'Taeniopygia castanotis', 'region': REGION}),
                 ('australian-zebra-finch: the record names a region for Taeniopygia castanotis, which is none of the names its lines came under (`filed_under`, `names`)',)),
                # and a record that says it of a name the table joins everywhere
                ('acorn-woodpecker', lambda r: r.update(filed_under=[{'name': 'Melanerpes formicivorus', 'region': REGION}]),
                 ('acorn-woodpecker: the table of names joins the name Melanerpes formicivorus everywhere, and the record says the region "%s" (`filed_under`)' % REGION,))):
            copy = a_copy(run)
            change(copy, name, how)
            self.refused(copy, *sentences)
        # the legend's line planted in the piece of a bird whose record says nothing of a region: the check names it
        plant_piece(into, 'acorn-woodpecker', lambda piece: piece.replace(
            'data-label>Records in a hexagon</p>', 'data-label>Records in a hexagon</p><p class="seen-key-title" data-label>%s</p>' % FILED, 1))
        code, said = check(into)
        self.assertEqual(code, 1, said)
        self.assertIn('acorn-woodpecker: “%s” says under which name the records are filed, and the record does not say so (`filed_under`)' % FILED, said)

    def test_a_bird_has_the_view_from_eight_hexagons_on(self):
        self.assertEqual(sightings_rule.MIN_HEXAGONS, 8)
        lines = ['2478133\tMelanerpes formicivorus\t%d\t%d\t%d\t%d\t1' % s for s in T.row_of_hexagons(8, records=10)]
        lines += ['5229153\tAnarhynchus frontalis\t%d\t%d\t%d\t%d\t1' % s for s in T.row_of_hexagons(7, records=100)]
        run = os.path.join(T.scratch(), 'run')
        said = run_the_tool(a_download_of(lines), run)
        self.assertIn(the_views_with_one_map(), said)
        into = taken_in(run)
        self.assertEqual(json.loads(files_in(into)[INDEX].decode('utf-8'))['birds'], {'Melanerpes formicivorus': 'acorn-woodpecker'})
        self.assertEqual(len(json.loads(files_in(into)[RECORDS + '/acorn-woodpecker.json'].decode('utf-8'))['drawn']), 8)
        # a record of seven, as an earlier tool could have written it, is not taken
        run = a_copy(run)
        change(run, 'acorn-woodpecker', lambda r: (r['drawn'].pop(), r.update(hexagons=7, records=70)))
        self.refused(run, 'acorn-woodpecker: the record draws 7 hexagons, and a map needs 8')
        run = a_copy(a_run())
        change(run, 'sri-lanka-frogmouth', lambda r: r.update(records=r['records'] + 1))
        self.refused(run, 'sri-lanka-frogmouth: the record\'s hexagons hold ')

    def test_a_bird_has_the_view_from_fifty_records_on(self):
        # the other half of the fallback, through the tool and the way in: nine hexagons that hold 49 records give no view
        self.assertEqual(sightings_rule.MIN_RECORDS, 50)
        lines = ['2478133\tMelanerpes formicivorus\t%d\t%d\t%d\t%d\t1' % s for s in T.row_of_hexagons(8, records=6) + [(0, 38, 2, 1)]]
        lines += ['5229153\tAnarhynchus frontalis\t%d\t%d\t%d\t%d\t1' % s for s in T.row_of_hexagons(8, records=6) + [(0, 38, 1, 1)]]
        run = os.path.join(T.scratch(), 'run')
        said = run_the_tool(a_download_of(lines), run)
        self.assertIn(the_views_with_one_map(), said)
        into = taken_in(run)
        self.assertEqual(json.loads(files_in(into)[INDEX].decode('utf-8'))['birds'], {'Melanerpes formicivorus': 'acorn-woodpecker'})
        record = json.loads(files_in(into)[RECORDS + '/acorn-woodpecker.json'].decode('utf-8'))
        self.assertEqual((record['records'], sum(h[2] for h in record['drawn'])), (50, 50))
        self.assertGreaterEqual(len(record['drawn']), sightings_rule.MIN_HEXAGONS)
        # a record of 49, as an earlier tool could have written it, is not taken
        run = a_copy(run)

        def one_less(r):
            most = max(r['drawn'], key=lambda h: h[2])
            most[2] -= 1
            r.update(records=49)
        change(run, 'acorn-woodpecker', one_less)
        self.refused(run, 'acorn-woodpecker: the record\'s hexagons hold 49 records and it says 49; a map needs 50')

    def test_it_writes_its_own_files_and_stops_at_one_it_did_not_write(self):
        into = taken_in()
        before = files_in(into)
        for rel in (SERVED + '/somebody.json', RECORDS + '/notes.txt', SERVED + '/deeper/x.json'):
            path = os.path.join(into, *rel.split('/'))
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, 'w', encoding='utf-8') as f:
                f.write('{}')
            for args in ((a_run(),), ('--none',), ('--again',)):
                code, said = take_in(*args, '--into', into)
                self.assertEqual(code, 2, said)
                self.assertIn('The folders of the sightings hold what this tool did not write (%s): take it out by hand.' % rel, said)
            os.remove(path)
            if rel.count('/') > SERVED.count('/') + 1:
                os.rmdir(os.path.dirname(path))
            self.assertEqual(files_in(into), before)
        # its own list, changed by hand
        with open(os.path.join(into, *MANIFEST.split('/')), 'w', encoding='utf-8') as f:
            f.write('not a list')
        code, said = take_in(a_run(), '--into', into)
        self.assertEqual(code, 2, said)
        self.assertIn('it is this tool\'s own list, and it was changed by hand', said)
        # and the command wants one thing to do
        for args in ((), ('--none', '--again'), (a_run(), '--none'), (a_run(), '--sideways'), (a_run(), a_run())):
            code, said = take_in(*args, '--into', T.scratch())
            self.assertEqual(code, 2, said)
            self.assertIn('The one way in.', said)

    def test_the_pieces_are_made_again_from_the_records_when_the_map_changes(self):
        into = taken_in()
        before = files_in(into)
        # the map of a later hand-over: the frame of one bird a little wider
        with open(os.path.join(into, *RECORDS.split('/'), 'sri-lanka-frogmouth.json'), encoding='utf-8') as f:
            frame = json.load(f)['frame']
        later = T.scratch()
        for name in ('areas.json', 'base.svg'):
            shutil.copy(os.path.join(T.MAP, name), os.path.join(later, name))
        with open(os.path.join(T.MAP, 'frames.json'), encoding='utf-8') as f:
            frames = json.load(f)
        frames['frames'][frame]['box'][2] += 40.0
        with open(os.path.join(later, 'frames.json'), 'w', encoding='utf-8') as f:
            json.dump(frames, f)
        site = sightings_site.Site(into=into)
        self.assertEqual(sightings_check.problems(site), ([], 4))
        site.land = Land(later)
        bad, _ = sightings_check.problems(site)
        self.assertIn('sri-lanka-frogmouth: if the map of the repository has changed since the piece was made, '
                      '`sightings_take_in.py --again` makes it again from its record', bad)
        self.assertTrue(any(line.startswith('sri-lanka-frogmouth: the piece is not what its record makes') for line in bad), bad)
        self.assertFalse(any(line.startswith('red-crossbill') for line in bad), bad)       # a bird in another frame is as it was
        # what --again does: every piece from its record, with the map as it is now
        entries = sightings_take_in.of_repository(site, sightings_take_in.here_now(site)[0])
        files = sightings_take_in.plan(entries, site)
        files[MANIFEST] = sightings_take_in.manifest(files, entries)
        changed = sorted(rel for rel in files if files[rel] != before[rel])
        self.assertEqual(changed, [MANIFEST, SERVED + '/sri-lanka-frogmouth.json'])        # the records are as they were
        for rel in changed:
            with open(os.path.join(into, *rel.split('/')), 'wb') as f:
                f.write(files[rel])
        self.assertEqual(sightings_check.problems(site), ([], 4))


class TheCheck(unittest.TestCase):
    def named(self, into, *sentences):
        code, said = check(into)
        self.assertEqual(code, 1, said)
        for sentence in sentences:
            self.assertIn(sentence, said)
        return said

    def test_the_repository_passes_as_it_stands_and_again_would_change_nothing(self):
        code, said = the_command('sightings_check.py')
        self.assertEqual(code, 0, said)
        self.assertRegex(said, r'^sightings_check: \d+ birds have a map of recorded sightings; every file is the file that was taken in')
        code, said = the_command('sightings_take_in.py', '--again', '--check')
        self.assertEqual(code, 0, said)
        self.assertIn('Nothing to change.', said)
        # and the two commands started on a folder of a test's own
        into = T.scratch()
        code, said = the_command('sightings_take_in.py', a_run(), '--into', into)
        self.assertEqual(code, 0, said)
        self.assertIn('sightings_take_in: 10 files written, 0 taken out', said)
        self.assertEqual(the_command('sightings_check.py', '--into', into)[0], 0)
        with open(os.path.join(into, *INDEX.split('/')), 'ab') as f:
            f.write(b' ')
        self.assertEqual(the_command('sightings_check.py', '--into', into)[0], 1)
        self.assertEqual(the_command('sightings_check.py', '--sideways')[0], 2)

    def test_every_file_is_held_to_the_hash_it_was_taken_in_with(self):
        clean = taken_in()
        self.assertEqual(check(clean)[0], 0)
        for rel in (SERVED + '/red-crossbill.json', RECORDS + '/red-crossbill.json', INDEX):
            into = taken_in()
            with open(os.path.join(into, *rel.split('/')), 'ab') as f:
                f.write(b' ')
            self.named(into, 'sightings_check: %s is not the file that was taken in (its SHA-256 is not the one taken-in.json names)' % rel)
            os.remove(os.path.join(into, *rel.split('/')))
            self.named(into, 'sightings_check: %s is named in %s and is not there' % (rel, MANIFEST))
        into = taken_in()
        for rel in (SERVED + '/somebody.json', RECORDS + '/somebody.json'):
            with open(os.path.join(into, *rel.split('/')), 'w', encoding='utf-8') as f:
                f.write('{}')
            self.named(into, 'sightings_check: %s is in a folder of the sightings and taken-in.json does not name it' % rel)
        into = taken_in()
        os.remove(os.path.join(into, *MANIFEST.split('/')))
        self.named(into, 'sightings_check: %s is not there or cannot be read' % MANIFEST)
        into = taken_in()                                            # a list that names a file elsewhere
        plant(into, 'src/assets/data/master.json', b'[]')
        self.named(into, 'names src/assets/data/master.json, which is no file of the sightings')

    def test_a_made_up_piece_planted_in_the_data_is_named(self):
        # a made-up bird's record and its file as the site would serve it, with the list put right
        into = taken_in()
        with open(os.path.join(a_made_up_run(), 'acorn-woodpecker.json'), 'rb') as f:
            data = f.read()
        with open(os.path.join(a_made_up_run(), 'acorn-woodpecker.html'), encoding='utf-8', newline='') as f:
            piece = f.read()
        plant(into, RECORDS + '/acorn-woodpecker.json', data)
        plant(into, SERVED + '/acorn-woodpecker.json', sightings_site.site_file(json.loads(data.decode('utf-8')), piece).encode('utf-8'))
        said = self.named(into, 'sightings_check: acorn-woodpecker: the record says its counts are made up (`made_up`): made-up counts never come onto the site',
                          'sightings_check: acorn-woodpecker: an element the pages are not made of: <rect>',
                          'sightings_check: acorn-woodpecker: “Made-up counts, not data” is a text that nothing accounts for')
        self.assertIn('the records do not name one download', said)
        # the made-up piece alone, behind the record of a download
        into = taken_in()
        doc = served(into, 'acorn-woodpecker')
        doc['piece'] = piece
        plant(into, SERVED + '/acorn-woodpecker.json', sightings_site.as_json(doc).encode('utf-8'))
        self.named(into, 'sightings_check: acorn-woodpecker: the piece is not what its record makes with the repository\'s map',
                   'sightings_check: acorn-woodpecker: “(made-up counts, not data)” stands under the name “made-up”, which is none of a map\'s own texts')
        # the record alone
        into = taken_in()
        with open(os.path.join(into, *RECORDS.split('/'), 'acorn-woodpecker.json'), encoding='utf-8') as f:
            record = json.load(f)
        record['made_up'] = True
        plant(into, RECORDS + '/acorn-woodpecker.json', json.dumps(record).encode('utf-8'))
        self.named(into, 'sightings_check: acorn-woodpecker: the record says its counts are made up')

    def test_what_a_piece_can_do_is_held_to_what_the_site_lets_in(self):
        for how, sentence in (
                (lambda p: p.replace('<p class="seen-credit">', '<script>alert(1)</script><p class="seen-credit">'), 'the markup holds “'),
                (lambda p: p.replace('<p class="seen-credit">', '<p class="seen-credit" onclick="alert(1)">'), 'a handler: onclick="alert(1)"'),
                (lambda p: p.replace('<p class="seen-credit">', '<p class="seen-credit"><a href="javascript:alert(1)">x</a>'), 'the markup holds “'),
                (lambda p: p.replace('<p class="seen-credit">', '<p class="seen-credit"><img src="https://example.org/x.png">'), 'acorn-woodpecker: '),
                (lambda p: p.replace('</style>', '.sx-part{display:none}</style>'), 'acorn-woodpecker: '),
                (lambda p: p.replace('id="seen-acorn-woodpecker"', 'id="map-acorn-woodpecker"'), 'an id of the piece is an id of the bird\'s own part: map-acorn-woodpecker')):
            into = taken_in()
            plant_piece(into, 'acorn-woodpecker', how)
            said = self.named(into, sentence)
            self.assertIn('acorn-woodpecker: the piece is not what its record makes', said)

    def test_every_text_of_a_piece_is_a_fixed_word_or_a_named_text_of_its_record(self):
        for how, sentence in (
                (lambda p: p.replace('Counted by half-degree square.', 'Counted by the square.'),
                 '“Counted by the square.” is marked as a fixed word and is no line of labels-approved.txt'),
                (lambda p: p.replace('A hexagon is about ', 'A hexagon is nearly '), '” stands under the name “hexagon” and is not what the record has under it'),
                (lambda p: p.replace('data-seen="hexagon"', 'data-seen="place"'), '” stands under the name “place”, which is none of a map\'s own texts (left-out, beyond, hexagon, credit)'),
                (lambda p: p.replace('10.15468/dl.abc123', '10.15468/dl.abc124'), '” stands under the name “credit” and is not what the record has under it'),
                (lambda p: p.replace('<p class="seen-credit">', '<p class="seen-credit">Seen by many. '), '“Seen by many.” is a text that nothing accounts for'),
                (lambda p: re.sub(r'(<title[^>]*>)[^<]*(</title>)', r'\1A map.\2', p), 'the picture\'s description is not the record\'s (`words.alt`)')):
            into = taken_in()
            plant_piece(into, 'acorn-woodpecker', how)
            self.named(into, 'sightings_check: acorn-woodpecker: ', sentence)
        # a credit that is not the fixed sentence with the record's own values: the record and the piece agree, and both are wrong
        run = a_copy()
        with open(os.path.join(run, 'acorn-woodpecker.json'), encoding='utf-8') as f:
            record = json.load(f)
        credit = record['words']['parts']['credit'][0][1]
        self.assertEqual(credit, 'Sightings: GBIF.org (08 December 2026) GBIF Occurrence Download https://doi.org/10.15468/dl.abc123. '
                                 'Licence: CC BY-NC 4.0 (http://creativecommons.org/licenses/by-nc/4.0/legalcode).')
        record['words']['parts']['credit'][0][1] = credit.replace('CC BY-NC 4.0', 'CC BY 4.0')
        record['words']['credit'] = record['words']['credit'].replace('CC BY-NC 4.0', 'CC BY 4.0')
        with open(os.path.join(run, 'acorn-woodpecker.json'), 'w', encoding='utf-8', newline='') as f:
            f.write(json.dumps(record, ensure_ascii=False, indent=1, sort_keys=True) + '\n')
        with open(os.path.join(run, 'acorn-woodpecker.html'), 'w', encoding='utf-8', newline='') as f:
            f.write(sightings.again(record, Land(T.MAP))[1])
        code, said = take_in(run, '--into', T.scratch())
        self.assertEqual(code, 2, said)
        self.assertIn('acorn-woodpecker: the credit is not the fixed sentence with the record\'s DOI, date and licence', said)
        self.assertEqual(said.count('acorn-woodpecker: '), 1, said)

    def test_a_map_of_sightings_draws_no_line_but_the_coasts(self):
        # as the tool draws them: the one rule with a stroke is the coast's, and a hexagon is a class and a shape
        site = sightings_site.Site()
        for name in FOUR:
            with open(os.path.join(a_run(), name + '.html'), encoding='utf-8', newline='') as f:
                texts, picture = sightings_site.texts_of(f.read())
            self.assertEqual(site.strokes(''.join(text for (kind, _), text in texts if kind == 'style')), ['.rm-b .coast path'])
            self.assertEqual(sorted({tag for tag, _ in picture}), ['g', 'path', 'style', 'svg', 'title'] + (['use'] if any(t == 'use' for t, _ in picture) else []))
            paths = [attrs for tag, attrs in picture if tag == 'path']
            self.assertTrue(1 <= len(paths) <= len(sightings_rule.STEPS), name)          # a path for each shade that is drawn
            for attrs in paths:
                self.assertEqual(sorted(attrs), ['class', 'd'])
                self.assertRegex(attrs['class'], r'^s[1-5]$')
        for how, sentence in (
                (lambda p: p.replace('</style>', '.rangemap .s1{stroke:#333}</style>'), 'the picture\'s style gives a stroke to more than the coast: .rm-b .coast path, .rangemap .s1'),
                (lambda p: p.replace('</style>', '.rm-b .land path{stroke:#333}</style>'), 'the picture\'s style gives a stroke to more than the coast: .rm-b .coast path, .rm-b .land path'),
                (lambda p: p.replace('<path class="s', '<path stroke="#333" class="s', 1), 'a path of the picture has more than a class and a shape: class, d, stroke'),
                (lambda p: p.replace('<g class="hexagons">', '<g class="hexagons" style="stroke:#333">'), '<g> of the picture has a stroke or a style of its own'),
                (lambda p: p.replace('<g class="hexagons">', '<line x1="0" y1="0" x2="9" y2="9"></line><g class="hexagons">'),
                 'the picture holds <line>, which no map of sightings is made of'),
                (lambda p: p.replace('<g class="hexagons">', '<polyline points="0,0 9,9"></polyline><g class="hexagons">'),
                 'the picture holds <polyline>, which no map of sightings is made of')):
            into = taken_in()
            plant_piece(into, 'swainsons-hawk', how)
            self.named(into, 'sightings_check: swainsons-hawk: ' + sentence)

    def test_the_served_files_and_the_list_are_what_the_records_give_and_nothing_else(self):
        into = taken_in()
        doc = served(into, 'red-crossbill')
        doc['note'] = 'seen often'
        plant(into, SERVED + '/red-crossbill.json', sightings_site.as_json(doc).encode('utf-8'))
        self.named(into, 'red-crossbill: the file the site serves is not the piece of the record with its fixed words and nothing else')
        into = taken_in()
        doc = served(into, 'red-crossbill')
        doc['labels'] = doc['labels'][:-1]
        plant(into, SERVED + '/red-crossbill.json', sightings_site.as_json(doc).encode('utf-8'))
        self.named(into, 'red-crossbill: the file the site serves is not the piece of the record with its fixed words and nothing else')
        into = taken_in()
        with open(os.path.join(into, *INDEX.split('/')), encoding='utf-8') as f:
            index = json.load(f)
        index['birds']['Anarhynchus frontalis'] = 'wrybill'
        plant(into, INDEX, sightings_site.as_json(index).encode('utf-8'))
        self.named(into, '%s does not name exactly the birds that have a record' % INDEX)
        into = taken_in()
        plant(into, SERVED + '/wrybill.json', sightings_site.as_json(served(into, 'red-crossbill')).encode('utf-8'))
        self.named(into, '%s/wrybill.json is served and no record stands behind it' % SERVED)
        into = taken_in()
        rel = RECORDS + '/red-crossbill.json'
        os.remove(os.path.join(into, *rel.split('/')))
        with open(os.path.join(into, *MANIFEST.split('/')), encoding='utf-8') as f:
            listed = json.load(f)
        del listed['files'][rel]
        with open(os.path.join(into, *MANIFEST.split('/')), 'w', encoding='utf-8') as f:
            f.write(sightings_site.as_json(listed))
        self.named(into, '%s/red-crossbill.json is served and no record stands behind it' % SERVED, 'does not name exactly the birds that have a record',
                   'does not say the download and the number of birds that the records say')

    def test_all_the_records_are_of_one_download(self):
        other = a_run('another download', meta=dict(T.META, doi='10.15468/dl.zzz999'))
        into = taken_in()
        for folder, source in ((RECORDS, os.path.join(other, 'swainsons-hawk.json')),):
            with open(source, 'rb') as f:
                data = f.read()
            plant(into, '%s/swainsons-hawk.json' % folder, data)
        with open(os.path.join(other, 'swainsons-hawk.html'), encoding='utf-8', newline='') as f:
            plant(into, SERVED + '/swainsons-hawk.json', sightings_site.site_file(json.loads(data.decode('utf-8')), f.read()).encode('utf-8'))
        said = self.named(into, 'sightings_check: the records do not name one download: `doi` is "10.15468/dl.abc123" in some and "10.15468/dl.zzz999"')
        self.assertNotIn('swainsons-hawk: ', said)


class TheApprovedWords(unittest.TestCase):
    def test_the_list_is_the_frames_words_and_the_words_the_tool_writes(self):
        with open(os.path.join(HERE, 'labels-approved.txt'), encoding='utf-8') as f:
            text = f.read()
        self.assertEqual(sightings_site.APPROVED, 'scripts/bird-side/sightings/labels-approved.txt')
        self.assertEqual(sightings_site.Site().approved, text.split('\n')[:-1])
        lines = text.split('\n')
        self.assertEqual(lines[-1], '')                              # a line end after the last line, and no empty line
        lines = lines[:-1]
        self.assertTrue(all(line and line == line.strip() for line in lines))
        self.assertEqual(len(set(lines)), len(lines))
        # the frame's own words stand first (the site's test holds them to the frame's code); the rest is what a piece can say
        of_a_piece = [sightings_words.HEADING, sightings_words.NOT_A_RANGE, sightings_words.SHADE, sightings_words.LEGEND_TITLE]
        of_a_piece += [words for _, words in sightings_words.legend()]
        of_a_piece += [sightings_words.RULE, sightings_words.NON_COMMERCIAL, sightings_words.COUNTED_BY, sightings_words.BASE_CREDIT]
        # and last, the legend's line for each name the table of names joins for a region alone
        filed = sorted(sightings_words.filed_under_line(name, region) for name, region in sightings_site.Site().regions.items())
        self.assertEqual(filed, sorted(FILED_LINES))
        self.assertEqual(lines[-len(filed):], list(FILED_LINES))
        lines = lines[:-len(filed)]
        self.assertEqual(lines[-len(of_a_piece):], of_a_piece)
        self.assertEqual(lines[:-len(of_a_piece)], ['Sightings', 'Range (books)', 'Previous map', 'Next map', 'Map', 'Map shown: {view}'])
        with open(os.path.join(a_run_of_two(), 'australian-zebra-finch.html'), encoding='utf-8', newline='') as f:
            self.assertEqual(sightings_site.labels_of(f.read()), of_a_piece[:4] + [FILED] + of_a_piece[4:])
        for name in FOUR:                                            # and a piece says them in this order
            with open(os.path.join(a_run(), name + '.html'), encoding='utf-8', newline='') as f:
                self.assertEqual(sightings_site.labels_of(f.read()), of_a_piece)
        # not on it: what only a download of another request would say
        self.assertNotIn(sightings_words.WITHOUT_EBIRD, lines)
        self.assertNotIn(sightings_words.RULE_WITHOUT_YEARS, lines)

    def test_a_run_whose_words_are_not_on_the_list_is_not_taken(self):
        # a download whose request left eBird out: every map says so, in a sentence that is not approved
        meta = dict(T.META, request={'sql': T.META['request']['sql'] + ' AND datasetkey != \'4fa7b334-ce0d-4e88-aaae-2e0c138d049e\''})
        counts, _ = T.a_gbif_download(meta)
        run = os.path.join(T.scratch(), 'run')
        run_the_tool(counts, run, '--without-ebird')
        code, said = take_in(run, '--into', T.scratch())
        self.assertEqual(code, 2, said)
        self.assertIn('“eBird’s records are not counted.” is marked as a fixed word and is no line of labels-approved.txt', said)


def a_made_up_site():
    """(the folder made_up_site.py wrote, what it printed), made once."""
    if 'site' not in _made:
        folder = os.path.join(T.scratch(), 'made-up')
        said, wrong = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(said), contextlib.redirect_stderr(wrong):
            code = made_up_site.main([folder])
        assert code == 0, said.getvalue() + wrong.getvalue()
        _made['site'] = (folder, said.getvalue())
    return _made['site']


class TheMadeUpSite(unittest.TestCase):
    def test_every_file_it_writes_says_that_it_is_made_up_and_every_piece_keeps_the_words(self):
        folder, said = a_made_up_site()
        self.assertIn('made_up_site: MADE-UP counts, not data. 8 birds; 6 get the view', said)
        site = os.path.join(folder, 'site')
        names = sorted(os.listdir(site))
        self.assertEqual(names, ['acorn-woodpecker.json', 'american-robin.json', 'index.json', 'red-crossbill.json', 'sri-lanka-frogmouth.json',
                                 'swainsons-hawk.json', 'trumpeter-swan.json'])
        docs = {}
        for name in names:
            with open(os.path.join(site, name), encoding='utf-8') as f:
                docs[name[:-5]] = json.load(f)
            self.assertIs(docs[name[:-5]]['made_up'], True, name)                     # which no file of the site says
        index = docs.pop('index')
        self.assertIn('MADE-UP counts, not data', index['about'])
        self.assertEqual(sorted(index['birds'].values()), sorted(docs))
        checker = sightings_site.Site()
        for name, doc in docs.items():
            piece = doc['piece']
            self.assertEqual(index['birds'][doc['bird']], name)
            self.assertEqual(sorted(doc), ['bird', 'labels', 'made_up', 'piece', 'slug'])
            # the words are in the heading and in the picture's description; the band, which no page can hold, is not in the piece
            self.assertIn('<span data-seen="made-up">(made-up counts, not data)</span>', piece, name)
            self.assertRegex(piece, r'<title[^>]*>Map of recorded sightings since 2000, drawn from made-up counts, not data\.', name)
            for part in ('<rect', '<text', 'class="stamp"', 'Made-up counts, not data'):
                self.assertNotIn(part, piece, name)
            for tag in ('g', 'svg', 'figure', 'div'):                                   # the band went whole: what is opened is closed
                self.assertEqual(len(re.findall(r'<%s[ >]' % tag, piece)), piece.count('</%s>' % tag), (name, tag))
            self.assertEqual(checker.markup_problems(piece, ''), [], name)          # what the site lets in, as it is
            self.assertEqual(doc['labels'], sightings_site.labels_of(piece), name)
            # and it is the tool's own piece but for the band: the run beside it has the piece whole
            with open(os.path.join(folder, 'run', name + '.html'), encoding='utf-8', newline='') as f:
                whole = f.read()
            self.assertIn('Made-up counts, not data', whole)
            self.assertEqual(made_up_site.STAMP.sub('', whole), piece, name)
            with open(os.path.join(folder, 'run', name + '.json'), encoding='utf-8') as f:
                self.assertIs(json.load(f)['made_up'], True, name)

    def test_a_piece_that_keeps_its_band_is_not_written(self):
        # the band is a rectangle and a line of text inside the picture, which no page of the site can hold
        folder = os.path.join(T.scratch(), 'made-up')
        cut, made_up_site.STAMP = made_up_site.STAMP, re.compile(r'<g class="no-such-band">')
        try:
            said, wrong = io.StringIO(), io.StringIO()
            with contextlib.redirect_stdout(said), contextlib.redirect_stderr(wrong):
                code = made_up_site.main([folder])
        finally:
            made_up_site.STAMP = cut
        self.assertEqual(code, 1, said.getvalue())
        self.assertIn('is not one a page can hold without its band', wrong.getvalue())
        self.assertEqual(os.listdir(os.path.join(folder, 'site')), [])
        self.assertFalse(os.path.exists(os.path.join(folder, 'birds.json')))

    def test_its_eight_birds_are_the_ones_the_frame_is_tried_on(self):
        folder, _ = a_made_up_site()
        with open(os.path.join(folder, 'birds.json'), encoding='utf-8') as f:
            doc = json.load(f)
        self.assertIs(doc['made_up'], True)
        birds = {b['bird']: b for b in doc['birds']}
        self.assertEqual(sorted(birds), ['Acorn Woodpecker', 'American Robin', 'Red Crossbill', 'Red Junglefowl', 'Sri Lanka Frogmouth',
                                         "Swainson's Hawk", 'Trumpeter Swan', 'Wrybill'])
        # both views; the range alone; the sightings alone; and the one number from both sides
        for name in ('Acorn Woodpecker', 'Red Crossbill', 'Sri Lanka Frogmouth', "Swainson's Hawk"):
            self.assertEqual((birds[name]['view'], birds[name]['part']), (True, True), name)
            self.assertGreaterEqual(birds[name]['hexagons'], sightings_rule.MIN_HEXAGONS, name)
        self.assertEqual((birds['Wrybill']['view'], birds['Wrybill']['part'], birds['Wrybill']['slug']), (False, True, None))
        # The card that is tried for the sightings alone. Whether the site has the part for it follows the site's list,
        # like every bird's below: where it has, the browser test takes the card out of the list its page is answered with.
        self.assertIs(birds['American Robin']['view'], True)
        self.assertEqual((birds['Trumpeter Swan']['view'], birds['Trumpeter Swan']['hexagons']), (True, sightings_rule.MIN_HEXAGONS))
        self.assertEqual((birds['Red Junglefowl']['view'], birds['Red Junglefowl']['hexagons']), (False, sightings_rule.MIN_HEXAGONS - 1))
        self.assertGreaterEqual(birds['Red Junglefowl']['records'], sightings_rule.MIN_RECORDS)   # it is the hexagons that it lacks
        with open(PARTS_INDEX, encoding='utf-8') as f:
            parts = json.load(f)['birds']
        cards = sightings_site.Site().cards
        for b in doc['birds']:
            self.assertEqual(cards[b['scientific']], b['bird'])
            self.assertEqual(b['part'], b['scientific'] in parts, b['bird'])

    def test_it_writes_nowhere_in_a_repository_or_a_build(self):
        for mark in ('.git', 'angular.json', 'ngsw.json', 'index.html'):
            for below in ('', 'made-up', os.path.join('a', 'folder', 'below')):
                top = T.scratch()
                with open(os.path.join(top, mark), 'w', encoding='utf-8') as f:
                    f.write('')
                folder = os.path.join(top, below) if below else top
                said, wrong = io.StringIO(), io.StringIO()
                with contextlib.redirect_stdout(said), contextlib.redirect_stderr(wrong):
                    code = made_up_site.main([folder])
                self.assertEqual(code, 2, (mark, below))
                self.assertIn('made_up_site: nothing was written.', wrong.getvalue())
                self.assertIn('lies in a repository or a built site (%s holds %s)' % ('a folder above it' if below else 'it', mark), wrong.getvalue())
                self.assertEqual(sorted(os.listdir(top)), [mark], (mark, below))
        # the repository itself, its data and a build of it
        for folder in (ROOT, os.path.join(ROOT, *SERVED.split('/')), os.path.join(ROOT, *RECORDS.split('/')), os.path.join(ROOT, 'dist', 'wingsearch')):
            self.assertIsNotNone(made_up_site.not_here(folder), folder)
        code, said = the_command('made_up_site.py', os.path.join(ROOT, *SERVED.split('/')))
        self.assertEqual(code, 2, said)
        self.assertIn('made_up_site: nothing was written.', said)

    def test_it_empties_no_folder_that_holds_what_it_did_not_write(self):
        # `site/` and `run/` are emptied before they are written again: only of what an earlier run of the program left
        for rel, text in (('site/notes.txt', 'somebody\'s own'), ('site/list.json', '{"birds": {}}'), ('site/index.json', 'not json'),
                          ('site/made-up.json', '[{"made_up": true}]'), ('site/kept/file.json', '{"made_up": true}'), ('run/notes.txt', 'somebody\'s own')):
            folder = os.path.join(T.scratch(), 'made-up')
            path = os.path.join(folder, *rel.split('/'))
            os.makedirs(os.path.dirname(path))
            with open(path, 'w', encoding='utf-8') as f:
                f.write(text)
            said, wrong = io.StringIO(), io.StringIO()
            with contextlib.redirect_stdout(said), contextlib.redirect_stderr(wrong):
                code = made_up_site.main([folder])
            self.assertEqual(code, 2, rel)
            self.assertEqual(wrong.getvalue(), 'made_up_site: nothing was written. The folder holds what this program did not write (%s): '
                                               'give it a folder of its own.\n' % '/'.join(rel.split('/')[:2]), rel)
            with open(path, encoding='utf-8') as f:
                self.assertEqual(f.read(), text, rel)
            self.assertEqual(os.listdir(folder), [rel.split('/')[0]], rel)                # no counts, no run, no list of the birds
        self.assertEqual(made_up_site.not_ours(os.path.join(T.scratch(), 'no-such-folder')), [])
        # what an earlier run of its own left goes, as it did: a piece of a bird that the next run does not draw
        folder, _ = a_made_up_site()
        before = sorted(os.listdir(os.path.join(folder, 'site')))
        stale = os.path.join(folder, 'site', 'a-bird-of-an-earlier-run.json')
        with open(stale, 'w', encoding='utf-8') as f:
            f.write('{"made_up": true, "piece": ""}')
        said, wrong = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(said), contextlib.redirect_stderr(wrong):
            code = made_up_site.main([folder])
        self.assertEqual(code, 0, wrong.getvalue())
        self.assertEqual(sorted(os.listdir(os.path.join(folder, 'site'))), before)

    def test_neither_the_way_in_nor_the_check_takes_what_it_wrote(self):
        folder, _ = a_made_up_site()
        # its run is a run of made-up counts
        code, said = take_in(os.path.join(folder, 'run'), '--into', T.scratch())
        self.assertEqual(code, 2, said)
        self.assertIn('sightings_take_in: refused, and nothing written.', said)
        self.assertIn('only the maps of a download come onto the site', said)
        # a file of its site, put where the site's files are, with the list put right: the check names it
        into = taken_in()
        with open(os.path.join(folder, 'site', 'american-robin.json'), 'rb') as f:
            plant(into, SERVED + '/american-robin.json', f.read())
        code, said = check(into)
        self.assertEqual(code, 1, said)
        self.assertIn('american-robin', said)
        # and so it does the list of the made-up site in the place of the site's own
        into = taken_in()
        with open(os.path.join(folder, 'site', 'index.json'), 'rb') as f:
            plant(into, INDEX, f.read())
        code, said = check(into)
        self.assertEqual(code, 1, said)
        self.assertIn(INDEX, said)


if __name__ == '__main__':
    try:
        unittest.main(verbosity=2)
    finally:
        for folder in T._scratch:
            shutil.rmtree(folder, ignore_errors=True)
