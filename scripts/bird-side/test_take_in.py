#!/usr/bin/env python3
"""test_take_in.py: holds take-in.py to its word, with the repository's own pages. Writes nothing in the repository.

    python3 -I scripts/bird-side/test_take_in.py          every case below; exit 1 when one is not as it should be

A hand-over is never in a repository: it lies where the pinned sources are. So this test makes one. It gives the
repository's pages out again, into a folder of the system's temporary files, in the shape take-in.py reads: the
build as the repository keeps it, the record put together from each bird's file, each page put together from its
pieces (pieces.py), each bird's list for the map. Then it runs `take-in.py <folder> --check`, which writes nothing,
on that folder and on changed copies of it:

  as it was given out        the repository is what the hand-over gives: nothing to change, exit 0. This is the
                             way in and the way out agreeing: what take-in.py cuts a page into gives the page again;
  a word of a statement      changed on a page and in the record, as a newer hand-over has it: exit 1, the bird and
                             the statement named with both readings, and no other bird named;
  a page's markup alone      changed, with no statement touched: exit 1, and the bird's line says so;
  a bird less                its page, its lines of the record and its list for the map taken out: exit 1, the bird
                             named as having no part any more and its files as taken out;
  a Range without a map      a page whose Range shows a note in the map's place, with no list for the map: exit 1,
                             the bird's line says that the page has no map any more, and the list is named as
                             taken out. With the list still beside it, or a page that draws a map without its list,
                             or the lands of a map left on a page that draws none: each refused, exit 2. (No page
                             of the repository need be such a page: one is made here of a page that has a map.)
  a file on neither list     (TAKE, LEFT): refused before anything is planned, exit 2, the file named;
  a new kind of file         in a folder of its own below a folder a list takes, and below one a list leaves:
                             refused, exit 2, both named. A `*` in a list's name never reaches into a folder below,
                             so what a later batch brings in a new folder is asked about and never passed in silence;
  a pinned source            (a book's text layer) among the files a list takes: refused, exit 2;
  the other kinds of it      (a scan's record, a picture of a book's page, a file in a folder of sources, a layer
                             of the map's source), each among the files a list takes: each refused, exit 2;
  a scan's picture           among the records of the scans, of which a list takes the records: refused, exit 2;
  a folder of sources        at the hand-over's top, with a pinned article in it: refused, exit 2;
  a batch's table            of the lines under the maps, at the hand-over's top: left where it is, nothing to
                             change, exit 0;
  a list of words            that a hand-over's own tools read beside the build's tools (not-on-a-page.txt, and
                             since the sixth build not-in-a-note.txt): each left where it is, nothing to change,
                             exit 0;
  a later bird's book        a volume of one changed, a new volume and a new book: exit 1, each listed among the
                             files of the build;
  no list of ties            or none of the two files it is made from, of its tool, of the checker's changed copies
                             of its pages: each refused, exit 2, the file named as one the repository keeps;
  the list of people         the build's shared list of people and a person's own file, each made up here: exit 1,
                             each listed among the files of the build. A file one folder below the folder of the
                             people, and a file of another kind in that folder: each refused, exit 2, as a file on
                             neither list;
  no list of people          a hand-over without it, handed to a copy of the way in that lies in a made-up
                             repository (the way in knows its repository by where it lies itself): the two names
                             of the people are named as lacking where that repository holds a file of theirs,
                             each by its own, and are not asked where it holds none. So the repository's own
                             pages, given out again, are taken as they are until a hand-over has brought the list;
  the record of plain        a file of it and the tool that reads it (since the eleventh build), each made up here:
  sentences                  exit 1, each listed among the files of the build. A file one folder below the folder of
                             the record, and a file of another kind in that folder: each refused, exit 2, as a file
                             on neither list. A hand-over without the two, handed to a made-up repository: each
                             name is named as lacking where that repository holds a file of its own, and is not
                             asked where it holds none. A name asks one file of its kind and no more: a hand-over
                             with one file of the record is not asked for another page's file that the repository
                             holds;
  more files of the build    than the list of them shows (200 lines): exit 1, a file that was here and changes is
                             listed before the new ones, and the list says how many it does not show;
  a page the record lacks    refused, exit 2.

A group of its own follows them, for a page whose title has a long word:

  the generator's rule       a page that carries, after its style sheets, the one rule the build's generator gives a
                             page whose title has a long word: taken, exit 1; of the files the way in writes only
                             the page's skeleton and the list of what was taken in change, and the page comes back
                             byte for byte from its pieces. The rule twice, a rule of another shape, the rule before
                             the style sheets, its number in another form: each refused, exit 2, in the words the
                             way in has for a style that is not the build's style sheets. The rule is the one the
                             repository's copy of the generator has: a hand-over that brings a generator with
                             another rule, and a page that carries that one, is refused in the same words, until
                             pieces.py takes the new rule on purpose. (No page of the repository need carry the
                             rule: a page of the hand-over is given it here.)

So a change to take-in.py or to pieces.py that breaks the way in fails in `npm run test:data`
(test/bird-side.test.mjs runs this), and not on the day a newer hand-over comes. What this test cannot see is a
hand-over made by a newer generator: that is take-in.py's own run, with check.py after it.

Standard library only. No request.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pieces  # noqa: E402

REPO = pieces.Repo()
MANIFEST = REPO.json(pieces.MANIFEST)
BIRDS = MANIFEST['birds']
NAME = {slug: MANIFEST['pages'][slug]['bird'] for slug in BIRDS}


def write(folder, rel, data):
    path = os.path.join(folder, *rel.split('/'))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(data.encode('utf-8') if isinstance(data, str) else data)


def read(folder, rel):
    with open(os.path.join(folder, *rel.split('/')), 'rb') as f:
        return f.read().decode('utf-8')


def give_out(folder):
    """The repository's pages as a hand-over: what take-in.py reads, made from what it wrote."""
    for rel in MANIFEST['files']:
        if rel.startswith((pieces.BUILD + '/', pieces.MAP + '/')) or rel in pieces.OWNED_FILES[:2]:
            write(folder, rel[len(pieces.HOME) + 1:], REPO.bytes(rel))
    for name, kind in (('FACTS.tsv', 'facts'), ('PAGE-TEXTS.tsv', 'texts')):
        files = [REPO.text('%s/%s/%s.tsv' % (pieces.RECORD, kind, slug)) for slug in BIRDS]
        heads = {text.split('\n', 1)[0] for text in files}
        if len(heads) != 1:
            raise SystemExit('test_take_in: the files of the record (%s) do not begin with one head' % kind)
        write(folder, name, heads.pop() + '\n' + ''.join(text.split('\n', 1)[1] for text in files))
    for slug in BIRDS:
        write(folder, 'sections/%s.html' % slug, REPO.page(slug))
        if REPO.has('%s/map/%s.json' % (pieces.RECORD, NAME[slug])):               # a page whose Range draws no map has no list
            write(folder, 'sections/map/%s.json' % NAME[slug], REPO.bytes('%s/map/%s.json' % (pieces.RECORD, NAME[slug])))


def take_in(folder, repository=None):
    """What `take-in.py <folder> --check` ends with and says: the repository's own tool, or the copy of it that lies in
    a made-up repository (a_repository below)."""
    tool = os.path.join(repository, *pieces.HOME.split('/')) if repository else HERE
    done = subprocess.run([sys.executable, '-I', '-B', os.path.join(tool, 'take-in.py'), folder, '--check'],
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True, env=dict(os.environ, PYTHONDONTWRITEBYTECODE='1'))
    return done.returncode, done.stdout


def a_repository(*kept):
    """A folder that is a repository to a copy of the way in: take-in.py and pieces.py where they lie in one, and of the
    build nothing but the files that are named, each made up. The way in knows its repository by where it lies itself."""
    top = tempfile.mkdtemp(prefix='bird-side-repository-')
    for name in ('take-in.py', 'pieces.py'):
        with open(os.path.join(HERE, name), 'rb') as f:
            write(top, '%s/%s' % (pieces.HOME, name), f.read())
    for rel in kept:
        write(top, '%s/%s' % (pieces.HOME, rel), '{"made up for this test": true}\n')
    return top


def lacked(said):
    """The names of the list of what is taken that a refusal says the hand-over lacks."""
    words = 'the hand-over lacks what the repository keeps of a build:\n'
    return [line.strip() for line in said.split(words, 1)[1].split('\n') if line.strip()] if words in said else None


def a_statement(folder):
    """(slug, the statement's name in the record, its words) of a plain statement that stands once on its page."""
    head, *lines = read(folder, 'FACTS.tsv').split('\n')
    columns = head.split('\t')
    fact, shown, page = columns.index('fact'), columns.index('shown'), columns.index('page')
    rows = [line.split('\t') for line in lines if line]
    for cells in rows:
        if not re.fullmatch(r'[A-Za-z][A-Za-z ,]+ [a-z]{3,}\.', cells[shown]):
            continue
        slug = cells[page][len('sections/'):-len('.html')]
        piece = 'data-fact="%s">%s</span>' % (cells[fact], cells[shown])
        # The words are this statement's alone, in the record and on the page.
        if read(folder, cells[page]).count(piece) == 1 and all(r[fact] == cells[fact] and r[page] == cells[page] for r in rows if cells[shown] in r):
            return slug, cells[fact], cells[shown]
    raise SystemExit('test_take_in: no page has a plain statement to change')


# The map of a page with all that belongs to it (the drawing, its legend, the line under it), which stands first in
# the Range, before the Range's lines; and the note that stands in its place on a page whose article names no land
# that the map has (the build's page/sections.py, no_map). The way in asks of the note only that the page draws no
# map: what such a page must say is the check's to hold (test_check.py).
THE_MAP = r'<div class="sx-map">.*?</div>(?=<div class="sx-tile|</section>)'
THE_NOTE = ('<div class="sx-tile sx-l"><p class="sx-more"><span data-label>Looked for, and not found:</span> '
            '<span class="st" data-fact="nomap">a land that the map can fill.</span></p></div>')


def a_page_with_a_map(folder):
    """(slug, the page, the map as it stands in it) of a page whose Range has its map and lines beside it."""
    for slug in BIRDS:
        page = read(folder, 'sections/%s.html' % slug)
        the_range = re.search(r'<section class="part[^"]*" id="range"[^>]*>.*?</section>', page, re.S)
        maps = re.findall(THE_MAP, the_range.group(0), re.S) if the_range else []
        if (len(maps) == 1 and page.count(maps[0]) == 1 and '<svg id="map-%s" class="rangemap"' % slug in maps[0]
                and 'class="sx-tile' in the_range.group(0).replace(maps[0], '')):
            return slug, page, maps[0]
    raise SystemExit('test_take_in: no page has a Range with a map and lines beside it')


# The rule of a page whose title has a long word. The build's generator puts it at the end of the page's own style,
# after the style sheets, so that the title fits a narrow screen (page/sections.py: TITLE_RULE, with `%s` in the place
# of its one number, and title_rule, which says which page gets it and with which number). The way in keeps it where it
# stands, in the page's skeleton, and asks of it only its form: the line of the repository's copy of the generator,
# with one number as the generator writes one. That the rule stands on the page whose title has such a word, with the
# number the generator gives that word, is the check's to hold (test_check.py, which also holds every number the
# generator can give to the form the way in takes).
THE_SHEETS_END = '</style>\n</head>'
THE_SHEETS_BEGIN = '</style>\n<style>'
NOT_THE_SHEETS = 'the page’s style is not the build’s style sheets, one after the other'
A_NUMBER_OF_THE_BUILDS = '2.5'               # what the generator gives a word of 14 letters
OTHER_NUMBERS = ('2.50', '02.5', '.5', '2.', '2,5', '2.5e0', '25e-1', '-2.5', '+2.5', '0', '0.0', '2.51', '2.4', '', ' 2.5', '2.5 ',
                 '2.5rem', 'calc(2.5)', '1e1', 'inherit', '٢.٥', '2.5}.sx{top:0')


def after_the_sheets(page, more):
    """A page, or its skeleton, with something more at the end of its own style: where the generator puts the rule."""
    if page.count(THE_SHEETS_END) != 1:
        raise SystemExit('test_take_in: a page’s head does not end with its own style as this test knows it')
    return page.replace(THE_SHEETS_END, more + THE_SHEETS_END)


def before_the_sheets(page, more):
    if page.count(THE_SHEETS_BEGIN) != 1:
        raise SystemExit('test_take_in: a page’s own style does not follow the style of its fonts as this test knows it')
    return page.replace(THE_SHEETS_BEGIN, THE_SHEETS_BEGIN + more)


def other_shapes(rule):
    """Rules that are not the generator's rule, each one change away from it."""
    return (('the rule twice', rule + rule), ('a space after the rule', rule + ' '), ('a line end before the rule', '\n' + rule),
            ('a rule for the part after the rule', rule + '.sx-tile{display:none}'), ('another width of the window', rule.replace('22.5em', '30em')),
            ('another element', rule.replace('.head h1', '.head h1,.sx')), ('a second thing set', rule.replace('rem}}', 'rem;color:red}}')),
            ('the rule outside its question of the window’s width', rule[rule.index('{') + 1:-1]), ('a space inside the rule', rule.replace('font-size:', 'font-size: ')),
            ('the rule in capitals', rule.upper()), ('a comment before the rule', '/**/' + rule), ('a sheet from another place', '@import url(x.css);'),
            ('the rule cut short', rule[:-1]))


def other_generators(text, form):
    """[(what a generator's line of the rule is changed to, the rule that is then read from the generator, the rule
    that should be)]: a rule is read from one line of this shape, the size of the frame's title under a width of the
    window, and from nothing else."""
    line = "TITLE_RULE = '%s'" % form
    if text.count(line) != 1:
        raise SystemExit('test_take_in: the generator does not have its rule for a long word in a title as this test knows it')
    return [(words, pieces.generators_title_rule(text.replace(line, now)), rule) for words, now, rule in (
        ('as it is', line, form),
        ('with a note after it', line + '   # a note', form),
        ('another width of the window', line.replace('22.5em', '24em'), form.replace('22.5em', '24em')),
        ('no such line', '', None),
        ('the line twice', line + '\n' + line, None),
        ('a rule that reaches the part', line.replace('.head h1', '.sx h2'), None),
        ('a rule for the title and for the part', line.replace('.head h1', '.head h1,.sx h2'), None),
        ('a rule that sets something else', line.replace('font-size:', 'margin-top:'), None),
        ('a rule outside a question of the window’s width', "TITLE_RULE = '.head h1{font-size:%srem}'", None),
        ('a rule with a second thing in it', line.replace('rem}}', 'rem}.sx{display:none}}'), None),
        ('a rule without a place for its number', line.replace('%s', '2.5'), None),
        ('a rule with two places', line.replace('22.5em', '%sem'), None))]


def the_pieces_of(slug):
    """What cut() and rebuild() are handed beside a page: the build's fonts and style sheets, the page's pictures, the base."""
    d = REPO.json('%s/%s.json' % (pieces.APP_DATA, slug))
    figures = {n: REPO.bytes('%s/%s.webp' % (pieces.APP_FILES, n)) for _, n in pieces.PICTURE_OUT.findall(d['part'] + d['boxes'])}
    return REPO.fonts(), REPO.sheets(), figures, pieces.base_block(REPO.text(pieces.MAP_BASE))


def cut_says(page, at_hand):
    """What cut() says of a page: None where it cuts it, and otherwise the words it refuses it in."""
    try:
        pieces.cut(page, *at_hand)
    except pieces.Refused as e:
        return str(e)
    return None


def copy_of(given):
    folder = tempfile.mkdtemp(prefix='bird-side-hand-over-')
    shutil.rmtree(folder)
    shutil.copytree(given, folder)
    return folder


def birds_named(said):
    """The birds take-in.py names under what a reader has to look at."""
    lines = said.split('The birds, and what a reader has to look at:\n', 1)[1].split('\n') if 'The birds, and what a reader has to look at:' in said else []
    return sorted({line.strip().split(':', 1)[0] for line in lines if line.startswith('  ') and ':' in line and line.strip().split(':', 1)[0] in BIRDS})


def cases(given):
    # ---- as it was given out
    code, said = take_in(given)
    yield ('the hand-over as the repository gives it out: nothing to change',
           code == 0 and 'Nothing to change.' in said and 'take-in: %d birds;' % len(BIRDS) in said, said)

    # ---- a word of a statement, on the page and in the record
    slug, fact, shown = a_statement(given)
    new = re.sub(r' [a-z]+\.$', ' otherwise.', shown)
    folder = copy_of(given)
    write(folder, 'sections/%s.html' % slug, read(folder, 'sections/%s.html' % slug).replace('data-fact="%s">%s</span>' % (fact, shown), 'data-fact="%s">%s</span>' % (fact, new)))
    write(folder, 'FACTS.tsv', read(folder, 'FACTS.tsv').replace('\t%s\t' % shown, '\t%s\t' % new))
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a word of a statement changed on a page and in the record: the bird and the statement are named, with both readings, and no other bird',
           code == 1 and '%s: the statement %s reads “%s”; it read “%s”' % (slug, fact, new, shown) in said and birds_named(said) == [slug]
           and 'would be written' in said, said)

    # ---- a page's markup alone
    folder = copy_of(given)
    page = read(folder, 'sections/%s.html' % slug)
    piece = '<span class="st" data-fact="%s">' % fact
    changed = page.count(piece) == 1
    write(folder, 'sections/%s.html' % slug, page.replace(piece, '<span class="st stated" data-fact="%s">' % fact))
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a page changed in its markup alone: the bird’s line says that no statement, text or place of the map changed',
           changed and code == 1 and '%s: the page changed in its markup, and in no statement, text or place of the map' % slug in said
           and birds_named(said) == [slug], said if changed else 'the statement’s element is not written as this test knows it')

    # ---- a bird less
    gone = BIRDS[-1]
    folder = copy_of(given)
    os.remove(os.path.join(folder, 'sections', gone + '.html'))
    had_a_list = REPO.has('%s/map/%s.json' % (pieces.RECORD, NAME[gone]))
    if had_a_list:
        os.remove(os.path.join(folder, 'sections', 'map', NAME[gone] + '.json'))
    for name in ('FACTS.tsv', 'PAGE-TEXTS.tsv'):
        write(folder, name, ''.join(line + '\n' for line in read(folder, name).split('\n') if line and '\tsections/%s.html\t' % gone not in '\t' + line))
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a bird less: it is named as having no part any more, and its files as taken out',
           code == 1 and '%s: no longer has a part' % gone in said and 'take-in: %d birds;' % (len(BIRDS) - 1) in said
           and all('  out: %s' % rel in said for rel in ('%s/%s.json' % (pieces.APP_DATA, gone), '%s/facts/%s.tsv' % (pieces.RECORD, gone),
                                                         '%s/pages/%s.html' % (pieces.RECORD, gone))
                   + (('%s/map/%s.json' % (pieces.RECORD, NAME[gone]),) if had_a_list else ())), said)

    # ---- a Range without a map: the note in the map's place, and no list for the map
    slug, page, the_map = a_page_with_a_map(given)
    the_list = os.path.join('sections', 'map', NAME[slug] + '.json')
    folder = copy_of(given)
    write(folder, 'sections/%s.html' % slug, page.replace(the_map, THE_NOTE))
    os.remove(os.path.join(folder, the_list))
    code, said = take_in(folder)
    yield ('a page whose Range shows a note in the map’s place, without a list for the map: taken, the bird’s line says that the page has no map '
           'any more, and its list is named as taken out',
           code == 1 and '%s: the page has no map any more: its Range shows a note in the map’s place' % slug in said and birds_named(said) == [slug]
           and '  out: %s/map/%s.json' % (pieces.RECORD, NAME[slug]) in said and 'would be written' in said, said)

    # ---- ... with the list for the map still beside it
    shutil.copyfile(os.path.join(given, the_list), os.path.join(folder, the_list))
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('such a page with a list for the map beside it: refused, and the bird is named as having a list and no map',
           code == 2 and 'refused, and nothing written' in said and '%s (a list and no map)' % NAME[slug] in said, said)

    # ---- a page that draws its map, without its list
    folder = copy_of(given)
    os.remove(os.path.join(folder, the_list))
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a page that draws a map, without its list for the map: refused, and the bird is named as having a map and no list',
           code == 2 and 'refused, and nothing written' in said and '%s (a map and no list)' % NAME[slug] in said, said)

    # ---- the base of the map left on a page that draws no map
    folder = copy_of(given)
    base = pieces.base_block(read(folder, pieces.MAP[len(pieces.HOME) + 1:] + '/base.svg'))
    kept = page.count(base) == 1
    write(folder, 'sections/%s.html' % slug, page.replace(the_map, THE_NOTE + '<svg class="lands">%s</svg>' % base))
    os.remove(os.path.join(folder, the_list))
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a page that draws no map and holds the lands of one: refused',
           kept and code == 2 and 'refused, and nothing written' in said and '%s: the part draws no map, and the map base stands in it' % slug in said,
           said if kept else 'the base does not stand once in the page as this test knows it')

    # ---- a file on neither list
    folder = copy_of(given)
    write(folder, 'somebody-s-notes.txt', 'to be sorted\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a file that is on neither list: refused before anything is written, and the file is named',
           code == 2 and 'refused, and nothing written' in said and 'somebody-s-notes.txt' in said, said)

    # ---- a new kind of file, in a folder of its own
    below_taken, below_left = 'build/page/sections/a-new-kind/Avis nova.json', 'build/tools/in/a-new-kind/Avis nova.json'
    folder = copy_of(given)
    write(folder, below_taken, '{}\n')
    write(folder, below_left, '{}\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a new kind of file in a folder of its own, below a folder a list takes and below one a list leaves: refused, and both are named',
           code == 2 and 'refused, and nothing written' in said and 'neither on the list of what is taken' in said
           and below_taken in said and below_left in said, said)

    # ---- a pinned source among the files a list takes
    folder = copy_of(given)
    write(folder, 'build/data/abook00auth_djvu.xml', '<book/>\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a book’s text layer among the files a list takes: refused, as a file that never goes into a repository',
           code == 2 and 'refused, and nothing written' in said and 'abook00auth_djvu.xml' in said and 'never goes into a repository' in said, said)

    # ---- the other kinds that never go in, each where a name of a list takes files
    never = ('build/data/abook00auth_scandata.xml', 'build/figures/abook00auth_0012_w1200.jpg',
             'build/tools/in/scans/sources/n12.json', 'build/data/ne_110m_land.geojson')
    folder = copy_of(given)
    passed = []
    for rel in never:
        write(folder, rel, 'not for a repository\n')
        code, said = take_in(folder)
        os.remove(os.path.join(folder, *rel.split('/')))
        if not (code == 2 and 'refused, and nothing written' in said and rel in said and 'never goes into a repository' in said):
            passed.append('%s: exit %d\n%s' % (rel, code, said[-400:]))
    shutil.rmtree(folder)
    yield ('a scan’s record, a picture of a book’s page, a file in a folder of sources and a layer of the map’s source, each among the files '
           'a list takes: each refused, as a file that never goes into a repository', not passed, '\n'.join(passed))

    # ---- a scan's picture beside the records of the scans
    folder = copy_of(given)
    write(folder, 'build/tools/in/scans/abook1900/n12_w1200.jpg', b'\xff\xd8\xff\xe0 not a picture\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a picture of a book’s page among the records of the scans, of which a list takes the records: refused, and the picture is named',
           code == 2 and 'refused, and nothing written' in said and 'build/tools/in/scans/abook1900/n12_w1200.jpg' in said, said)

    # ---- a folder of pinned sources at the hand-over's top
    folder = copy_of(given)
    write(folder, 'sources/sections/wikipedia/Avis nova.html', '<p>An article.</p>\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a folder of pinned sources at the top of the hand-over: refused, and the article is named',
           code == 2 and 'refused, and nothing written' in said and 'sources/sections/wikipedia/Avis nova.html' in said, said)

    # ---- a report that a batch lays at the top of its hand-over
    folder = copy_of(given)
    write(folder, 'MAP-NAMED.tsv', 'bird\tthe line under the map\tthe lands it names\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('the table of the lines under the maps at the top of a hand-over: left where it is, and nothing changes',
           code == 0 and 'Nothing to change.' in said, said)

    # ---- the lists of words that a hand-over's own tools read, beside the build's tools
    lists = ('build/tools/not-on-a-page.txt', 'build/tools/not-in-a-note.txt')
    folder = copy_of(given)
    passed = []
    for rel in lists:
        write(folder, rel, '# words that a tool of the hand-over looks for; a pattern a line\n')
        code, said = take_in(folder)
        os.remove(os.path.join(folder, *rel.split('/')))
        if not (code == 0 and 'Nothing to change.' in said):
            passed.append('%s: exit %d\n%s' % (rel, code, said[-400:]))
    shutil.rmtree(folder)
    yield ('a list of words that a hand-over’s own tools read, beside the build’s tools (%s): each left where it is, and nothing changes'
           % ', '.join(rel.rsplit('/', 1)[1] for rel in lists), not passed, '\n'.join(passed))

    # ---- what the generator and the checker read of a later bird's book
    inside = 'build/tools/in'
    volumes = sorted(name for name in os.listdir(os.path.join(given, *inside.split('/'), 'volumes')) if name.endswith('.json'))
    volume = '%s/volumes/%s' % (inside, volumes[0]) if volumes else None
    new = ('%s/volumes/avisnova1900.json' % inside, '%s/works/avisnova.json' % inside)
    folder = copy_of(given)
    if volume:
        write(folder, volume, read(folder, volume) + '\n')
    for rel in new:
        write(folder, rel, '{}\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    listed = said.split('The build:\n', 1)[1].split('\n') if 'The build:\n' in said else []
    yield ('a volume that a later bird brought, changed, a new volume and a new book: each is listed among the files of the build',
           code == 1 and volume is not None and '  changed: %s/%s' % (pieces.HOME, volume) in listed
           and all('  new: %s/%s' % (pieces.HOME, rel) in listed for rel in new), said)

    # ---- the list of ties with what it is made from, its tool and the checker's changed copies of its pages
    ties = ('%s/ties.json' % inside, 'build/lists/THE-44.tsv', 'build/lists/THE-44-ANSWERS.md', 'build/tools/ties.py', 'build/page/red_run_ties.py')
    passed = []
    for rel in ties:
        folder = copy_of(given)
        os.remove(os.path.join(folder, *rel.split('/')))
        code, said = take_in(folder)
        shutil.rmtree(folder)
        if not (code == 2 and 'refused, and nothing written' in said and 'lacks what the repository keeps of a build' in said and '\n  %s\n' % rel in said):
            passed.append('%s: exit %d\n%s' % (rel, code, said[-400:]))
    yield ('a hand-over without the list of ties, without one of the two files it is made from, without its tool or without the '
           'checker’s changed copies of its pages: each refused, and the file is named', not passed, '\n'.join(passed))

    # ---- the build's list of people: the shared list and a file a person, which the build reads for the name of the
    #      one who signed an account. Every name and id here is made up for this test.
    people, person = '%s/people.json' % inside, '%s/people/a-person-made-up-for-this-test.json' % inside
    folder = copy_of(given)
    write(folder, people, '{"people": {"another-person-made-up-for-this-test": {"name": "Made Up For This Test", "died": 1900}}}\n')
    write(folder, person, '{"name": "Also Made Up For This Test", "died": 1901}\n')
    code, said = take_in(folder)
    listed = said.split('The build:\n', 1)[1].split('\n') if 'The build:\n' in said else []
    yield ('the build’s list of people and a person’s own file: each is taken, and listed among the files of the build',
           code == 1 and all('  new: %s/%s' % (pieces.HOME, rel) in listed or '  changed: %s/%s' % (pieces.HOME, rel) in listed for rel in (people, person)), said)

    # ---- ... and nothing else of that folder: a file one folder below it, and a file of another kind in it
    below, another_kind = '%s/people/a-new-kind/a-person-made-up-for-this-test.json' % inside, '%s/people/notes-made-up-for-this-test.txt' % inside
    passed = []
    for rel in (below, another_kind):
        write(folder, rel, '{}\n')
        code, said = take_in(folder)
        os.remove(os.path.join(folder, *rel.split('/')))
        if not (code == 2 and 'refused, and nothing written' in said and 'neither on the list of what is taken' in said and rel in said):
            passed.append('%s: exit %d\n%s' % (rel, code, said[-400:]))
    yield ('a file one folder below the folder of the people, and a file of another kind in that folder: each refused, as a file on neither list, '
           'and named', not passed, '\n'.join(passed))

    # ---- a hand-over without the people. The two names are asked of a hand-over once the repository holds a file of
    #      theirs, and not before: the repository's own pages, given out again, are a hand-over without them until a
    #      hand-over has brought them. The repository is made up here (the way in knows its own by where it lies): one
    #      that holds neither, one that holds the list, one that holds a person's file. The hand-over lacks the list of
    #      ties as well, so that each run ends where the way in says what a hand-over lacks, before it cuts a page.
    for rel in (people, ties[0]):
        os.remove(os.path.join(folder, *rel.split('/')))
    shutil.rmtree(os.path.join(folder, *os.path.dirname(person).split('/')))
    asked = []
    for kept in ((), (people,), (person,)):
        repository = a_repository(*kept)
        code, said = take_in(folder, repository)
        shutil.rmtree(repository)
        asked.append(sorted(lacked(said)) if code == 2 and 'refused, and nothing written' in said and lacked(said) is not None else 'exit %d\n%s' % (code, said[-400:]))
    shutil.rmtree(folder)
    yield ('a hand-over without the list of people (and without the list of ties): the people’s two names are not asked of it by a repository that '
           'holds no file of theirs, and each is asked, and named as lacking, by a repository that holds a file of its own',
           asked == [[ties[0]], sorted([ties[0], people]), sorted([ties[0], '%s/people/*.json' % inside])],
           '\n'.join('a repository that holds %s: %s' % (kept, was) for kept, was in zip(('neither', 'the list', 'a person’s file'), asked)))

    # ---- the record of plain sentences (since the eleventh build): a file a page beside the specs, and the tool that
    #      reads it, which the build's checker and its hand-over's check load. Every name and word here is made up for
    #      this test; a file of the record holds a line's place and never a sentence of an article.
    tool, record = 'build/tools/sections_plain.py', 'build/page/sections/plain/Avis ficta.json'
    folder = copy_of(given)
    write(folder, tool, '# made up for this test\n')
    write(folder, record, '{"bird": "Avis ficta", "lines": []}\n')
    code, said = take_in(folder)
    listed = said.split('The build:\n', 1)[1].split('\n') if 'The build:\n' in said else []
    yield ('the record of plain sentences and the tool that reads it: each is taken, and listed among the files of the build',
           code == 1 and all('  new: %s/%s' % (pieces.HOME, rel) in listed or '  changed: %s/%s' % (pieces.HOME, rel) in listed for rel in (tool, record)), said)

    # ---- ... and nothing else of that folder: a file one folder below it, and a file of another kind in it
    below, another_kind = 'build/page/sections/plain/a-new-kind/Avis ficta.json', 'build/page/sections/plain/notes-made-up-for-this-test.txt'
    passed = []
    for rel in (below, another_kind):
        write(folder, rel, '{}\n')
        code, said = take_in(folder)
        os.remove(os.path.join(folder, *rel.split('/')))
        if not (code == 2 and 'refused, and nothing written' in said and 'neither on the list of what is taken' in said and rel in said):
            passed.append('%s: exit %d\n%s' % (rel, code, said[-400:]))
    yield ('a file one folder below the folder of the record of plain sentences, and a file of another kind in that folder: each refused, as a '
           'file on neither list, and named', not passed, '\n'.join(passed))

    # ---- a hand-over without the two. As with the people: each name is asked of a hand-over once the repository holds
    #      a file of its own, and not before. The hand-over lacks the list of ties as well, so that each run ends where
    #      the way in says what a hand-over lacks, before it cuts a page.
    for rel in (tool, ties[0]):
        os.remove(os.path.join(folder, *rel.split('/')))
    # What a name asks is one file of its kind, no more: the hand-over still holds its one file of the record, and a
    # repository that holds ANOTHER page's file of the record does not ask for that one. (The way in would take the
    # other page's file out, with everything else the hand-over does not give.)
    repository = a_repository('build/page/sections/plain/Avis altera.json')
    code, said = take_in(folder, repository)
    shutil.rmtree(repository)
    yield ('a hand-over with one file of the record of plain sentences, handed to a repository that holds another page’s file of it: the name of '
           'the record asks no more than one file of its kind, and the list of ties alone is named as lacking',
           code == 2 and 'refused, and nothing written' in said and lacked(said) == [ties[0]], 'exit %d\n%s' % (code, said[-400:]))
    shutil.rmtree(os.path.join(folder, *os.path.dirname(record).split('/')))
    asked = []
    for kept in ((), (tool,), (record,)):
        repository = a_repository(*kept)
        code, said = take_in(folder, repository)
        shutil.rmtree(repository)
        asked.append(sorted(lacked(said)) if code == 2 and 'refused, and nothing written' in said and lacked(said) is not None else 'exit %d\n%s' % (code, said[-400:]))
    shutil.rmtree(folder)
    yield ('a hand-over without the record of plain sentences and without its tool (and without the list of ties): neither name is asked of it by a '
           'repository that holds no file of theirs, and each is asked, and named as lacking, by a repository that holds a file of its own',
           asked == [[ties[0]], sorted([ties[0], tool]), sorted([ties[0], 'build/page/sections/plain/*.json'])],
           '\n'.join('a repository that holds %s: %s' % (kept, was) for kept, was in zip(('neither', 'the tool', 'a file of the record'), asked)))

    # ---- more files of the build than the list of them shows
    folder = copy_of(given)
    for k in range(201):
        write(folder, 'build/data/a-new-file-%03d.json' % k, '{}\n')
    write(folder, 'build/tools/works.json', read(folder, 'build/tools/works.json') + '\n')
    code, said = take_in(folder)
    shutil.rmtree(folder)
    listed = said.split('The build:\n', 1)[1].split('\n') if 'The build:\n' in said else []
    yield ('more files of the build than the list of them shows: a file that was here and changes is listed before the new ones, '
           'and the list says how many it does not show',
           code == 1 and listed[:1] == ['  changed: %s/build/tools/works.json' % pieces.HOME]
           and '  and 2 more that are not listed here: 2 new, 0 changed' in listed, said)

    # ---- a page the record does not name
    folder = copy_of(given)
    shutil.copyfile(os.path.join(folder, 'sections', BIRDS[0] + '.html'), os.path.join(folder, 'sections', 'avis-nova.html'))
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a page that the record does not name: refused',
           code == 2 and 'refused, and nothing written' in said and 'avis-nova' in said, said)

    # ---- a title with a long word: the generator's rule after the page's style sheets, cut and put together again
    slug = BIRDS[0]
    generator = pieces.GENERATOR[len(pieces.HOME) + 1:]
    page = read(given, 'sections/%s.html' % slug)
    form = pieces.generators_title_rule()
    rule = (form or '%s') % A_NUMBER_OF_THE_BUILDS
    with_rule = after_the_sheets(page, rule)
    at_hand = the_pieces_of(slug)
    plain = pieces.cut(page, *at_hand)
    try:
        cut = pieces.cut(with_rule, *at_hand)
        back = pieces.rebuild(*cut[:3], *at_hand)
    except pieces.Refused as e:
        cut, back = None, str(e)
    yield ('a page with the rule the generator gives a title with a long word, after its style sheets: the rule stays in the skeleton, the part, '
           'its boxes, its style sheets and its pictures are those of the page without it, and the page comes back byte for byte',
           form is not None and cut is not None and back == with_rule and back != page and cut[0] == after_the_sheets(plain[0], rule)
           and cut[1:] == plain[1:] and rule not in cut[1] + cut[2],
           back if cut is None else 'the pieces are not the pieces of the page without the rule, with the rule in the skeleton')

    # ---- ... and nothing but that rule: each other thing after the sheets is refused, in the words the way in had
    wrong = ['%s: %s' % (words, cut_says(after_the_sheets(page, more), at_hand) or 'cut')
             for words, more in other_shapes(rule) if cut_says(after_the_sheets(page, more), at_hand) != NOT_THE_SHEETS]
    wrong += ['the number written “%s”: %s' % (n, cut_says(after_the_sheets(page, form % n), at_hand) or 'cut')
              for n in OTHER_NUMBERS if cut_says(after_the_sheets(page, form % n), at_hand) != NOT_THE_SHEETS]
    wrong += ['the rule before the style sheets: %s' % (said or 'cut') for said in [cut_says(before_the_sheets(page, rule), at_hand)] if said != NOT_THE_SHEETS]
    wrong += ['the generator’s number “%s”: %s' % (n, cut_says(after_the_sheets(page, form % n), at_hand))
              for n in ('2.375', '2.1875', '2', '1.9375', '0.0625') if cut_says(after_the_sheets(page, form % n), at_hand) is not None]
    yield ('after a page’s style sheets nothing is cut but the generator’s rule: %d other rules, the rule’s number in %d other forms and the rule '
           'before the style sheets are each refused, as a style that is not the build’s style sheets' % (len(other_shapes(rule)), len(OTHER_NUMBERS)),
           not wrong and cut_says(page, at_hand) is None, '\n'.join(wrong))

    # ---- which line of a generator is its rule: the size of the frame's title under a width of the window, once;
    #      and a rule is the rule of a generator only where it is that generator's line
    read_as = other_generators(read(given, generator), form)
    yield ('the rule is read from a generator’s one line of it, and a line that reaches the part, sets something else or stands twice is no rule '
           'the way in keeps; the repository’s rule is the rule of no generator that has another line or none (%d generators)' % len(read_as),
           all(got == should and pieces.is_title_rule(rule, got) == (got == form) for _, got, should in read_as),
           '\n'.join('%s: read as %r' % (words, got) for words, got, should in read_as if got != should or pieces.is_title_rule(rule, got) != (got == form)))

    # ---- such a page in a hand-over: taken, and no file that the site serves changes
    folder = copy_of(given)
    write(folder, 'sections/%s.html' % slug, with_rule)
    code, said = take_in(folder)
    yield ('a page of a hand-over with the generator’s rule after its style sheets: taken, and of the files the way in writes only the page’s skeleton '
           'and the list of what was taken in change',
           code == 1 and 'take-in: 2 files would be written, 0 would be taken out' in said and birds_named(said) == []
           and 'No statement, no other text and no place of a map changed on a page that was here before.' in said, said)

    # ---- ... the rule twice, a rule of another shape, the rule before the sheets, its number in another form
    refused = '%s: %s' % (slug, NOT_THE_SHEETS)
    passed = []
    for words, changed in (('the rule twice', after_the_sheets(page, rule + rule)),
                           ('a rule of another shape', after_the_sheets(page, rule.replace('rem}}', 'rem;color:red}}'))),
                           ('the rule before the style sheets', before_the_sheets(page, rule)),
                           ('the rule’s number in another form', after_the_sheets(page, form % '2.50'))):
        write(folder, 'sections/%s.html' % slug, changed)
        code, said = take_in(folder)
        if not (code == 2 and 'refused, and nothing written' in said and refused in said):
            passed.append('%s: exit %d\n%s' % (words, code, said[-400:]))
    yield ('such a page with the rule twice, with a rule of another shape, with the rule before its style sheets and with the rule’s number in '
           'another form: each refused, in the words for a style that is not the build’s style sheets', not passed, '\n'.join(passed))

    # ---- the rule is the one the repository's copy of the generator has: a hand-over that brings a generator with
    #      another rule, and a page that carries that one, is refused until pieces.py takes the new rule on purpose
    theirs = form.replace('22.5em', '24em')
    write(folder, generator, read(folder, generator).replace("TITLE_RULE = '%s'" % form, "TITLE_RULE = '%s'" % theirs))
    write(folder, 'sections/%s.html' % slug, after_the_sheets(page, theirs % A_NUMBER_OF_THE_BUILDS))
    brought = theirs != form and pieces.generators_title_rule(read(folder, generator)) == theirs
    code, said = take_in(folder)
    shutil.rmtree(folder)
    yield ('a hand-over that brings a generator with another rule for a long word, and a page that carries that rule: refused, because the rule '
           'the way in keeps is the one the repository’s copy of the generator has',
           brought and code == 2 and 'refused, and nothing written' in said and refused in said, said)


def main():
    before = pieces.sha256(REPO.bytes(pieces.MANIFEST))
    given = tempfile.mkdtemp(prefix='bird-side-hand-over-')
    wrong = 0
    try:
        give_out(given)
        count = 0
        for words, right, said in cases(given):
            count += 1
            if right:
                print('ok           %s' % words)
            else:
                wrong += 1
                print('NOT SO       %s\n%s' % (words, ''.join('               %s\n' % line for line in said.split('\n')[:40])))
    finally:
        shutil.rmtree(given, ignore_errors=True)
    # `--check` writes nothing: the repository is what it was.
    if pieces.sha256(pieces.Repo().bytes(pieces.MANIFEST)) != before:
        wrong += 1
        print('NOT SO       the repository’s own list of what was taken in changed while the test ran')
    print('test_take_in: %d cases, %d as they should be' % (count, count - wrong))
    return 1 if wrong else 0


if __name__ == '__main__':
    sys.exit(main())
