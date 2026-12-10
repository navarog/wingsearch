#!/usr/bin/env python3
"""sightings_site.py: what the site keeps of a bird's map of recorded sightings, and what holds it.

    from sightings_site import Site, problems_of, site_file, index_file

A bird's map of sightings is on the site as two files, written by sightings_take_in.py and by nothing else:

    scripts/bird-side/sightings/record/<bird>.json     the bird's record, as sightings.py wrote it: the numbers of
                                                       its map, its drawn hexagons with their records, its words,
                                                       and what the map rests on (the file of counts by its
                                                       SHA-256, the download by its DOI, its date and its licence;
                                                       the bird by the keys the file gave for its lines and the
                                                       names they came under; and, where the lines came from
                                                       several files read as one, every further file with its
                                                       download, and which of them gave the bird's lines)
    src/assets/data/bird-sightings/<bird>.json         what the site serves: the piece of a page (`piece`), and
                                                       the fixed words in it (`labels`), which go through the
                                                       site's translation

with `src/assets/data/bird-sightings/index.json`, which says which birds have such a file, and
`scripts/bird-side/sightings/taken-in.json`, the SHA-256 of every file that was written.

problems_of() is the rule both the way in and the check go by. A bird's files pass when

    the record is of a download          `made_up` is false; it names the file of counts, the DOI, the date and
                                         the licence, and the licence is one sightings_download.py knows; so it
                                         does of every further file (`also`), and it says which files gave the
                                         bird's lines (`lines_from`)
    the record says nothing else         it has the fields sightings.py writes and no other: a download is named
                                         by its DOI and a file of counts by its SHA-256, never by the download's
                                         key at GBIF or by a file's name, which stay with whoever made the download
    the bird's lines are named           by the keys the file gave for them, as text (a key of a download is a
                                         code), and by the names they came under; a name that the table of names
                                         joins for a region alone is said with its region (`filed_under`), and
                                         the legend then says so in the one line the record makes
    the bird is a card of the site       by its scientific name (a card's number is a place in a list and moves)
    the piece is the record's            sightings.again() makes it from the record, byte for byte, with the map
                                         base of the repository: so a piece is made again from its record when a
                                         later hand-over of the pages changes the base
    every text of it is accounted for    a fixed word of labels-approved.txt (in an element marked `data-label`),
                                         or a text of this map's own that the record names (`data-seen`: left-out,
                                         beyond, hexagon, credit), or the picture's description (the record's `alt`);
                                         the credit is the fixed sentence with the record's own DOI, date and licence,
                                         once for every download the bird's lines came from
    the markup is what the site lets in  the lists of scripts/bird-side/check.py, which are the app's
    the picture draws no line but the    its style gives a stroke to the coast's paths and to nothing else, and a
    coast's                              path has a class and a shape and nothing more

and all the birds' records name one file of counts, one DOI, one date and one licence, and the same further files.

Standard library only. No request.
"""
import hashlib
import html
import html.parser
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# The repository: three folders up, unless BIRD_SITE names it (the tests of a copy of this folder do).
ROOT = os.environ.get('BIRD_SITE') or os.path.normpath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, HERE)
import sightings  # noqa: E402
import sightings_download  # noqa: E402
import sightings_draw  # noqa: E402
import sightings_words  # noqa: E402
from sightings_land import Land  # noqa: E402
from sightings_region import REGIONS  # noqa: E402

RECORDS = 'scripts/bird-side/sightings/record'
SERVED = 'src/assets/data/bird-sightings'
INDEX = SERVED + '/index.json'
MANIFEST = 'scripts/bird-side/sightings/taken-in.json'
APPROVED = 'scripts/bird-side/sightings/labels-approved.txt'
NAMES = 'scripts/bird-side/sightings/names.tsv'
MAP = 'scripts/bird-side/map'
CARDS = ('src/assets/data/master.json', 'src/assets/data/hummingbirds.json')
PARTS = 'src/assets/data/bird-side'
# The two folders that hold the sightings' files and nothing else.
FOLDERS = (RECORDS, SERVED)
# The texts of one map's own, by the name each stands under in a piece and in a record.
NAMED_TEXTS = ('left-out', 'beyond', 'hexagon', 'credit')
# What all the birds' records have to agree on: one download. A download is named by its DOI and a file of counts
# by its SHA-256: the download's key at GBIF and the file's name are in no record.
ONE_DOWNLOAD = ('file_sha256', 'doi', 'date', 'licence', 'licence_address')
# A record of lines from several files read as one names the further files here, each by these five; all the
# birds' records agree on them too.
ALSO = 'also'
# Every field of a record, as sightings.py writes it, and the three that only some records have. A record says
# nothing else.
FIELDS = ('bird', 'box', 'by_step', 'card', 'drawn', 'frame', 'hexagon_width', 'hexagons', 'hexagons_beyond',
          'hexagons_left_out', 'keys', 'made_up', 'names', 'records', 'records_beyond', 'records_left_out', 'scientific',
          'slug', 'where', 'words') + ONE_DOWNLOAD
ONLY_SOME = (ALSO, 'lines_from', 'filed_under')

ABOUT_INDEX = ('The birds whose page has a map of recorded sightings, by scientific name, and the name of each one’s file '
               'in this folder. Written by scripts/bird-side/sightings/sightings_take_in.py.')
ABOUT_MANIFEST = ('What scripts/bird-side/sightings/sightings_take_in.py took in from a run of sightings.py: the download '
                  'the maps of recorded sightings rest on, and every file it wrote with its SHA-256. Written by that tool, never by hand.')

_SLUG = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')
_SHA = re.compile(r'^[0-9a-f]{64}$')
_DOI = re.compile(r'^10\.\d{4,9}/[A-Za-z0-9._;()/-]+$')
# A key of a line as a record keeps it: a code of letters and figures, or a number, as text.
_KEY_OF_A_LINE = re.compile(r'^[0-9A-Za-z][0-9A-Za-z._:-]{0,63}$')
# A name a line came under: the words of a name, as the table of names or the file wrote them.
_NAME_OF_A_LINE = re.compile(r'^[^\W\d_][\w .×\'-]{0,119}$')


_lands = {}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def as_json(doc):
    """A file of the site's data as it is written: one space a level, every letter as it is, a line end."""
    return json.dumps(doc, ensure_ascii=False, indent=1) + '\n'


class Site:
    """The repository as the rule reads it: the map, the cards, the approved words, the site's own check of markup.
    `into` is where the sightings' own files are kept, which is the repository unless a test says otherwise."""

    def __init__(self, root=ROOT, into=None):
        self.root = root
        self.into = os.path.abspath(into or root)
        folder = os.path.join(root, MAP)
        if folder not in _lands:                         # read once, however often a site is asked for
            _lands[folder] = Land(folder)
        self.land = _lands[folder]
        self.cards = {}
        for path in CARDS:
            with open(os.path.join(root, path), encoding='utf-8') as f:
                for card in json.load(f):
                    self.cards[card['Scientific name']] = card['Common name']
        with open(os.path.join(HERE, os.path.basename(APPROVED)), encoding='utf-8') as f:      # the list beside this file
            self.approved = [line for line in f.read().split('\n') if line]
        self.regions = {}                                # the names the table of names joins for a region alone
        with open(os.path.join(HERE, os.path.basename(NAMES)), encoding='utf-8') as f:         # the table beside this file
            head = f.readline().rstrip('\n').split('\t')
            for line in f:
                row = dict(zip(head, line.rstrip('\n').split('\t')))
                if row.get('region'):
                    self.regions[row['name']] = row['region']
        sys.path.insert(0, os.path.join(root, 'scripts', 'bird-side'))
        import check  # the site's own check of what a page is made of
        self.markup_problems = check.markup_problems
        self.strokes = check.strokes                     # the selectors of a style's rules that draw a stroke
        self._parts = {}

    def read(self, path):
        with open(os.path.join(self.root, path), 'rb') as f:
            return f.read()

    def kept(self, path):
        """Where a file of the sightings' own is kept."""
        return os.path.join(self.into, *path.split('/'))

    def part_ids(self, scientific):
        """The ids of the bird's own part on the site, where it has one: a piece must not bring one of them again."""
        if not self._parts:
            try:
                self._parts = json.loads(self.read(PARTS + '/index.json').decode('utf-8'))['birds']
            except (OSError, ValueError, KeyError):
                self._parts = {'': ''}
        slug = self._parts.get(scientific)
        if not slug:
            return set()
        doc = json.loads(self.read('%s/%s.json' % (PARTS, slug)).decode('utf-8'))
        return set(re.findall(r'\sid="([^"]*)"', doc['part'] + doc['boxes']))


class _Texts(html.parser.HTMLParser):
    """Every text of a piece with what it stands in: ('label', None), ('seen', name), ('title', None), ('style', None)
    or (None, None) for a text that no element accounts for. And the elements of the picture."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.texts, self.svg, self.in_svg = [], [], [], 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        mark = None
        if 'data-label' in a:
            mark = ('label', None)
        elif 'data-seen' in a:
            mark = ('seen', a['data-seen'])
        elif tag in ('title', 'style'):
            mark = (tag, None)
        if tag == 'svg':
            self.in_svg += 1
        if self.in_svg:
            self.svg.append((tag, a))
        self.stack.append((tag, mark))
        self.texts.append([mark, '', len(self.stack)] if mark else None)

    def handle_startendtag(self, tag, attrs):
        if self.in_svg:
            self.svg.append((tag, dict(attrs)))

    def handle_endtag(self, tag):
        while self.stack:
            top, _ = self.stack.pop()
            if top == tag:
                break
        if tag == 'svg':
            self.in_svg -= 1

    def handle_data(self, data):
        marks = [m for _, m in self.stack if m]
        if marks:
            # the text belongs to the innermost marked element that is still open
            for entry in reversed(self.texts):
                if entry and entry[0] == marks[-1] and entry[2] <= len(self.stack):
                    entry[1] += data
                    return
        elif data.strip():
            self.texts.append([(None, None), data, 0])


def texts_of(piece):
    """([(what it stands in, the text)], the picture's elements) of a piece."""
    reader = _Texts()
    reader.feed(piece)
    reader.close()
    return [(e[0], e[1]) for e in reader.texts if e], reader.svg


def labels_of(piece):
    """The fixed words of a piece, in their order, each once: what the site hands to its translation."""
    out = []
    for (kind, _), text in texts_of(piece)[0]:
        if kind == 'label' and text not in out:
            out.append(text)
    return out


def site_file(record, piece):
    """The file the site serves for a bird, from its record and its piece."""
    return as_json({'bird': record['scientific'], 'slug': record['slug'], 'labels': labels_of(piece), 'piece': piece})


def index_file(records):
    return as_json({'about': ABOUT_INDEX, 'birds': {r['scientific']: r['slug'] for r in sorted(records, key=lambda r: r['scientific'])}})


def download_of(record):
    return {'date': record.get('date'), 'doi': record.get('doi'), 'licence': record.get('licence'), 'licence_address': record.get('licence_address')}


def _download_problems(d, whose):
    """What is wrong with the five fields that name a file of counts and its download, each in one sentence."""
    bad = []
    if not isinstance(d.get('file_sha256'), str) or not _SHA.match(d['file_sha256']):
        bad.append('%s does not name the file of counts by its SHA-256 (`file_sha256`)' % whose)
    if not isinstance(d.get('doi'), str) or not _DOI.match(d['doi']):
        bad.append('%s does not name the download by its DOI (`doi`)' % whose)
    if not isinstance(d.get('date'), str) or not d['date'].strip():
        bad.append('%s does not say the day of the download (`date`)' % whose)
    known = sightings_download.of_name(d['licence']) if isinstance(d.get('licence'), str) else None
    if known is None:
        bad.append('%s does not name the licence the download states (`licence`), or names one that is not known (%s)'
                   % (whose, sightings_download.the_names()))
    elif not isinstance(d.get('licence_address'), str) or sightings_download.licence_of(d['licence_address']) is None \
            or sightings_download.licence_of(d['licence_address'])[0] != known[0]:
        bad.append('%s\'s address of the licence (`licence_address`) is not the address of %s' % (whose, known[0]))
    return bad


def problems_of(record, piece, site):
    """What is wrong with a bird's record and its piece, each in one sentence. Nothing: they pass."""
    bad = []
    slug = record.get('slug')
    who = '%s' % (slug if isinstance(slug, str) else '(a record without a name)')

    def no(sentence):
        bad.append('%s: %s' % (who, sentence))

    # ---- the record says what a record keeps, and nothing else
    more = sorted(k for k in record if k not in FIELDS + ONLY_SOME)
    if more:
        no('the record has %s, which a record does not keep: it names a download by its DOI and a file of counts by its SHA-256, '
           'never by a key of the download or by a file\'s name' % ', '.join('`%s`' % k for k in more))

    # ---- the record is of a download
    if record.get('made_up') is not False:
        no('the record says its counts are made up (`made_up`): made-up counts never come onto the site')
    for sentence in _download_problems(record, 'the record'):
        no(sentence)
    # lines from several files read as one: every further file with its download, and which files gave the bird's lines
    also, lines_from = record.get(ALSO), record.get('lines_from')
    downloads = [record]
    if also is None and lines_from is None:
        lines_from = [0]
    elif not isinstance(also, list) or not also or not all(isinstance(a, dict) for a in also):
        no('the record does not name every further file of counts with its download (`also`), or says which files gave the '
           'bird\'s lines (`lines_from`) without naming them')
        also, lines_from = [], [0]
    else:
        for i, further in enumerate(also):
            for sentence in _download_problems(further, 'the record\'s further file %d (`also`)' % (i + 1)):
                no(sentence)
            more = sorted(k for k in further if k not in ONE_DOWNLOAD)
            if more:
                no('the record\'s further file %d (`also`) has %s, which a record does not keep: it names a download by its DOI and a '
                   'file of counts by its SHA-256, never by a key of the download or by a file\'s name' % (i + 1, ', '.join('`%s`' % k for k in more)))
        downloads += also
        shas = [d.get('file_sha256') for d in downloads]
        if len(set(shas)) != len(shas):
            no('the record names one file of counts twice (`file_sha256`, `also`)')
        if not isinstance(lines_from, list) or not lines_from or lines_from != sorted(set(lines_from)) \
                or not all(isinstance(i, int) and not isinstance(i, bool) and 0 <= i < len(downloads) for i in lines_from):
            no('the record does not say which of its files gave the bird\'s lines (`lines_from`: the files\' places, counted from 0)')
            lines_from = [0]
    # the bird's lines: the keys the file of counts gave for them, as text (a key of a download is a code), and
    # the names they came under. A record names at least one of the two
    keys, names = record.get('keys'), record.get('names')
    keys_said = isinstance(keys, list) and all(isinstance(k, str) and _KEY_OF_A_LINE.match(k) for k in keys)
    names_said = isinstance(names, list) and all(isinstance(n, str) and _NAME_OF_A_LINE.match(n) for n in names)
    if not keys_said:
        no('the record does not say which keys the file of counts gave for the bird\'s lines (`keys`: each a code or a number, as text)')
    if not names_said:
        no('the record does not say which names the bird\'s lines came under (`names`)')
    if keys_said and names_said and not keys and not names:
        no('the record names neither a key nor a name of the bird\'s lines (`keys`, `names`)')
    # a name that is the bird's in one region alone: the record says so, as the table of names does
    filed, filed_lines = record.get('filed_under'), []
    if filed is not None:
        if not isinstance(filed, list) or not filed or not all(
                isinstance(f, dict) and sorted(f) == ['name', 'region'] and isinstance(f['name'], str) and f.get('region') in REGIONS for f in filed):
            no('the record does not say, of each name that is the bird\'s in one region alone, the name and a region this tool knows (`filed_under`)')
            filed = []
        else:
            filed_lines = [sightings_words.filed_under_line(f['name'], f['region']) for f in filed]
    for name in (names if names_said else []):
        region = site.regions.get(name)
        said = next((f['region'] for f in filed or [] if f['name'] == name), None)
        if region != said:
            no('the table of names joins the name %s %s, and the record says %s (`filed_under`)'
               % (name, 'for the region "%s" alone' % region if region else 'everywhere',
                  'the region "%s"' % said if said else 'nothing of a region'))
    for f in filed or []:
        if not names_said or f['name'] not in names:
            no('the record names a region for %s, which is none of the names its lines came under (`filed_under`, `names`)' % f['name'])

    # ---- the bird is a card of the site
    if not isinstance(slug, str) or not _SLUG.match(slug):
        no('the record\'s name for the bird\'s files (`slug`) is no name: small letters, figures and hyphens')
        return bad
    scientific = record.get('scientific')
    card = site.cards.get(scientific) if isinstance(scientific, str) else None
    if card is None:
        no('%s is no card of the site' % json.dumps(scientific, ensure_ascii=False))
    elif record.get('bird') != card:
        no('the record calls the bird %s, and the site\'s card of %s is %s'
           % (json.dumps(record.get('bird'), ensure_ascii=False), scientific, json.dumps(card, ensure_ascii=False)))

    # ---- the piece is the record's, byte for byte, with the repository's own map
    try:
        made = sightings.again(record, site.land)[1]
    except Exception as e:                                  # a record that is no record of a map
        no('no piece can be made of the record (%s: %s)' % (type(e).__name__, e))
        return bad
    if made != piece:
        at = next((i for i, (a, b) in enumerate(zip(made, piece)) if a != b), min(len(made), len(piece)))
        no('the piece is not what its record makes with the repository\'s map (first at character %d: the record gives “%s”, the piece has “%s”)'
           % (at, made[at:at + 40].replace('\n', ' '), piece[at:at + 40].replace('\n', ' ')))

    # ---- every text is accounted for
    texts, svg = texts_of(piece)
    words = record.get('words') or {}
    named = {}
    for pieces in (words.get('parts') or {}).values():
        for kind, text in pieces:
            if kind in NAMED_TEXTS:
                named.setdefault(kind, []).append(text)
    if (words.get('filed_under') or []) != filed_lines:
        no('the legend\'s lines on the names the records are filed under (`words.filed_under`) are not what the record\'s `filed_under` makes')
    filed_under = sightings_words.FILED_UNDER.split('%s')[0]
    for (kind, name), text in texts:
        short = text if len(text) <= 60 else text[:57] + '…'
        if kind == 'label':
            if text not in site.approved:
                no('“%s” is marked as a fixed word and is no line of %s' % (short, os.path.basename(APPROVED)))
            if text.startswith(filed_under) and text not in filed_lines:
                no('“%s” says under which name the records are filed, and the record does not say so (`filed_under`)' % short)
        elif kind == 'seen':
            if name not in NAMED_TEXTS:
                no('“%s” stands under the name “%s”, which is none of a map\'s own texts (%s)' % (short, name, ', '.join(NAMED_TEXTS)))
            elif text not in named.get(name, []):
                no('“%s” stands under the name “%s” and is not what the record has under it' % (short, name))
        elif kind == 'title':
            if text != words.get('alt'):
                no('the picture\'s description is not the record\'s (`words.alt`)')
        elif kind == 'style':
            if text != sightings_draw.STYLE:
                no('the picture\'s style is not the tool\'s')
        else:
            no('“%s” is a text that nothing accounts for' % short.strip())
    credits = [sightings_words.sightings_credit(download_of(downloads[i])) for i in lines_from]
    if named.get('credit') != credits:
        no('the credit is not the fixed sentence with the record\'s DOI, date and licence (“%s”)' % credits[0] if len(downloads) == 1 else
           'the credit is not the fixed sentence with the DOI, the date and the licence of each download the bird\'s lines came from (%s)'
           % ' '.join('“%s”' % c for c in credits))

    # ---- the markup is what the site lets in, and no id of it is one of the bird's own part
    for wrong in site.markup_problems(piece, ''):
        no(wrong)
    ids = set(re.findall(r'\sid="([^"]*)"', piece))
    again = sorted(ids & site.part_ids(scientific)) if card is not None else []
    if again:
        no('an id of the piece is an id of the bird\'s own part: %s' % ', '.join(again[:5]))

    # ---- the picture draws no line but the coast's
    stroked = site.strokes(''.join(t for (k, _), t in texts if k == 'style'))
    if stroked != ['.rm-b .coast path']:
        no('the picture\'s style gives a stroke to more than the coast: %s' % ', '.join(stroked))
    for tag, attrs in svg:
        if tag not in ('svg', 'title', 'style', 'g', 'use', 'path'):
            no('the picture holds <%s>, which no map of sightings is made of' % tag)
        elif tag == 'path' and sorted(attrs) != ['class', 'd']:
            no('a path of the picture has more than a class and a shape: %s' % ', '.join(sorted(attrs)))
        elif any(k in attrs for k in ('stroke', 'style', 'stroke-width')):
            no('<%s> of the picture has a stroke or a style of its own' % tag)
    return bad


def listed_download(records):
    """What the list of the taken-in files says of the download the records rest on: the five fields of the first
    record, and its further files where the lines came from several files read as one. None without a record."""
    first = records[0] if records else None
    if first is None:
        return None
    said = {key: first.get(key) for key in ONE_DOWNLOAD}
    if first.get(ALSO):
        said[ALSO] = first[ALSO]
    return said


def one_download(records):
    """What is wrong when the birds' records do not all name one download."""
    bad = []
    for key in ONE_DOWNLOAD + (ALSO,):
        seen = sorted({json.dumps(r.get(key), ensure_ascii=False, sort_keys=True) for r in records})
        if len(seen) > 1:
            bad.append('the records do not name one download: `%s` is %s' % (key, ' in some and '.join(seen[:3])))
    return bad
