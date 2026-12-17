#!/usr/bin/env python3
"""take-in.py: brings a hand-over of the bird pages into the repository. The one way in.

    python3 -I scripts/bird-side/take-in.py <hand-over>            takes it in, says what changed, and runs the check
    python3 -I scripts/bird-side/take-in.py <hand-over> --check    writes nothing; exit 1 when it would change a file

A hand-over is a folder: the build (the generator, its checker, the specs, the readings, the proved data, the
labels, the icons, the pictures), the map base, and what the generator made of them where the pinned sources are:
one page for each bird (sections/<slug>.html), each bird's list for the map (sections/map/), and the record
(FACTS.tsv, PAGE-TEXTS.tsv). A page whose Range draws no map, and shows a note in the map's place, has no list:
a page and its list are taken only together. The pages are made and checked there, not here: this tool decides
nothing about a bird. It

  1. copies the files of the build that the repository keeps (TAKE below), unchanged, to scripts/bird-side/;
  2. cuts the record into one file for each bird (scripts/bird-side/record/);
  3. cuts every page into its pieces (pieces.py): the skeleton to the record, the part and its boxes to the file
     the site's page is given, the pictures and the map base to files the site serves;
  4. makes the part's style sheet for the site from the pages' own style sheets;
  5. writes scripts/bird-side/taken-in.json: every file it wrote with its SHA-256, and the SHA-256 of every page
     as handed over;
  6. takes out every file of its folders that this hand-over does not give.

So the same command on a newer hand-over leaves the repository as that hand-over gives it, and a second run changes
nothing. **No file it writes is changed by hand**: `npm run test:data` holds each to its SHA-256.

It then says what changed, bird by bird (a statement, another text, a place of the map, a picture), and runs
scripts/bird-side/check.py, which says what the record does not hold, such as a line that no second reader has
read on its present words. With the fixed words of the pages changed it says so: scripts/bird-side/add-labels.py
then adds the new rows to the translation workbooks.

A file of the hand-over that is neither taken (TAKE) nor known to be left (LEFT) stops the tool before it writes
anything: somebody has to say which it is. The rule the two lists go by: the repository keeps what the generator,
its checker, the checker's planted faults and the map's tests read, so that where the pinned sources are every page
can be made again from the repository alone and held to the page that was taken in (with-sources.py does that). It
leaves what only the making of a new page reads: the tools of a batch, the writers' and readers' workshop, the
choice of a book's passages, the lists of the batches. A name in a list takes the files of one folder; only `**`
reaches into the folders below, so a new kind of file in a new folder is on neither list until somebody puts it there.

A hand-over that lacks a name of TAKE is refused as well: the repository would be left without a file that its build
reads. One list of the build came to TAKE when the repository had pages already, the build's list of people, which
the build reads for the name of the one who signed an account. A hand-over is asked for it once the repository
holds a file of it (ONCE_KEPT below). So it is with the record of plain sentences and the tool that reads it, which
came with the eleventh build: the checker and the hand-over's check of that build load the tool, and a hand-over
made on an earlier list has neither.

Standard library only. No request.
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pieces  # noqa: E402
from pieces import Refused, sha256  # noqa: E402

# The files of a hand-over that the repository keeps, as they are. `*` is any part of one name, so a name with a star
# takes what one folder holds; `**` is any folders and names below.
TAKE = (
    'RULES-SECTIONS.md',                              # the rule of a page in sections, in full
    'borders.json',                                   # how the map base fills each place where maps differ
    'map/base.svg', 'map/areas.json', 'map/frames.json', 'map/RULE.md',
    'map/ruled-words.json',                           # the words of a book that the map fills by a ruling: the map's rule reads it
    'build/README.md', 'build/README-SECTIONS.md',
    'build/data/*', 'build/data/wikidata/*',          # the passages of the books, proved against the scans; what was read of Wikidata for six birds
    'build/figures/*',                                # the pictures cut from the books' pages, and their record
    'build/figures/made/*.json',                      # what was cut for each later picture, a file a picture, with the picture's ground
    # the generator, the first layout's generator it stands on, and their reader of a page
    'build/page/sections.py', 'build/page/make.py', 'build/page/test_facts.py',
    # the checker, its test of the fonts' list, the checker on changed copies
    'build/page/test_sections.py', 'build/page/test_sections_fonts.py', 'build/page/red_run_sections.py',
    'build/page/red_run_ties.py',                     # the checker on changed copies of the pages of the birds the list of ties takes
    'build/page/page.css', 'build/page/page-fit.css', 'build/page/page-lines.css', 'build/page/sections.css',
    'build/page/sections-unwritten.css',              # the look of the fixed line of a part that is not written: only a page that shows the line carries it
    'build/page/icons.json', 'build/page/icons/*', 'build/page/pictures-read.json',
    'build/page/pictures-read/*.json',                # a second reader's verdicts on the lines about a later bird's picture, a file a bird
    'build/page/wikidata-figures.json', 'build/page/wikidata-records.json',
    'build/page/fonts/*',
    'build/page/specs/*',                             # the books' lines of each page, as the first layout wrote them
    'build/page/sections/*', 'build/page/sections/specs/*', 'build/page/sections/readings/*', 'build/page/sections/fonts/*',
    # what a later bird adds beside the shared lists of the first twenty, a file a bird: its links out, the readings of its food pictures
    'build/page/sections/links/*.json', 'build/page/sections/icon-readings/*.json',
    'build/page/sections/landed/*.sha256',            # the SHA-256 of every page that has landed, a list a batch: the checker holds each page to it
    # the record of plain sentences (since the eleventh build), a file a page: a second reader's word on a line of the page's
    # own that holds a short sentence of another bird's article. It holds the line's place and key, the article and the
    # sentence's place and count of words, and never the sentence. The checker and the hand-over's check read it
    'build/page/sections/plain/*.json',
    # the tools the generator, the checker and the map's tests load
    'build/tools/booktext.py', 'build/tools/map_rule.py', 'build/tools/overlap.py', 'build/tools/proof.py',
    'build/tools/map_ruled.py',                       # the words of a book that the map fills by a ruling, read: the generator loads it
    'build/tools/batch_landed.py',                    # what the fixed line of a part that is not written adds to a page: the checker loads it
    'build/dataset/*',                                # the rows of an open data set (AnAge): the pin, the rule, the record's check, the patterns' readings
    'build/tools/lists.py',                           # the build's lists, each read as the shared list with what later birds added
    'build/tools/ties.py',                            # the list of ties, read and held: the generator builds a bird of the list by its row, the checker holds it
    'build/tools/wikidata_entity.py', 'build/tools/wikidata_figures.py', 'build/tools/wikidata_hold.py',
    'build/tools/wikidata_read.py', 'build/tools/wikipedia_read.py',
    'build/tools/sections_readings.py', 'build/tools/sections_scrub.py', 'build/tools/sections_handover.py',
    'build/tools/sections_plain.py',                  # the record of plain sentences, read: the checker and the hand-over's check load it (since the eleventh build)
    'build/tools/sections_fonts.py',
    'build/tools/sections_texts.py',                  # the texts of the pages by what a translation would take: the checker loads it
    'build/tools/map_borders.py', 'build/tools/map_build.py', 'build/tools/map_fit.py', 'build/tools/map_seams.py',
    'build/tools/page_maps.py', 'build/tools/test_map.py', 'build/tools/test_borders.py', 'build/tools/test_page_maps.py',
    'build/tools/books.json', 'build/tools/works.json', 'build/tools/sources.json', 'build/tools/sections-sources.json',
    'build/tools/sections-sources/*.json',            # where and when each pinned file of a later bird was fetched, with its SHA-256: a file a bird
    'build/tools/fonts/*',                            # where the build's font files come from, and their licences
    # of the build's working lists, the ones the generator and the checker read through tools/lists.py
    'build/tools/in/figures.json',                    # where each picture of the first twenty stands on its page scan, and who made it
    'build/tools/in/scans/*/*.json',                  # the record of each page picture among the sources (address, time, SHA-256): never the picture
    'build/tools/in/second-reading/*.json',           # a second reader's answers on the passages of a book, a file a bird: the checker reads them
    # a book a later bird brought, and each of its volumes with the files of it among the sources (address, time, SHA-256):
    # the build's lists read them beside the shared lists, for the credit of a passage and for a page picture's volume
    'build/tools/in/works/*.json', 'build/tools/in/volumes/*.json',
    'build/tools/in/ties.json',                       # the list of ties: for each bird whose item of Wikidata is odd, what its page takes from where
    # the build's list of people (a maker or a writer, with the year of death and where it was read): the shared list, and
    # a file a person that a later bird brought. The build's lists read them (tools/lists.py, people_doc) where the record
    # of a book's leaf names who signed the account on it, for the signer's name in the credit of a passage of that leaf
    'build/tools/in/people.json', 'build/tools/in/people/*.json',
    # the two files the list of ties is made from: the checker makes the list again from them, and its planted faults copy them
    'build/lists/THE-44.tsv', 'build/lists/THE-44-ANSWERS.md',
)

# What a hand-over holds beside that, and why the repository does not keep it. Asked after TAKE.
LEFT = (
    ('build/sources/**', 'the pinned files (the articles, the items, the books’ scans): never in a repository'),
    ('build/natural-earth/**', 'the layers the map base was built from: 49 MB, pinned in map/areas.json and map/RULE.md'),
    ('build/second*/**', 'what the second readers were given: it holds the grounds, sentences of Wikipedia’s among them'),
    ('build/page/sections/second*/**', 'the same'),
    ('build/red/**', 'the records of the hand-over’s own runs'),
    ('build/tmp/**', 'the browsers’ own folders while a test of the hand-over runs'),
    ('build/tools/.index/**', 'the books’ text layers, indexed; the proof makes them anew'),
    ('build/tools/in/*', 'working lists of the hand-over that no page is made from: candidates, pointers, the site’s cards as they were read'),
    ('build/tools/in/cards/*', 'each later bird’s card as the site’s data had it when its page was begun: the page is made from the data file'),
    ('build/tools/in/picks/*', 'which passages of a book were chosen for a bird: the proved data holds what was chosen'),
    ('build/tools/in/figures/*', 'a picture’s box on its page scan, set by eye: build/figures/made holds what was cut'),
    ('build/tools/in/second-then/*', 'a round of second readings as it was handed out'),
    ('build/tools/in/wikidata/*', 'a round of readings of Wikidata as it was handed out'),
    ('build/workshop/**', 'what the writers and the readers of a new page work with: guides, the packet, the merge of a reading'),
    ('build/look/*', 'what a look at a book found for a bird before its page was begun: a step of making a page'),
    ('build/lists/*', 'the lists of the batches: which bird is of which batch, and which is in hand'),
    ('build/tools/frozen-files.txt', 'the files a batch may not change in its copy of the build; the repository’s copy is held by taken-in.json'),
    ('**/__pycache__/**', 'Python’s own'),
    ('build/tools/*.mjs', 'the hand-over’s browser tools; the site has browser tests of its own'),
    ('build/tools/*.sh', 'the hand-over’s browser tools; the site has browser tests of its own'),
    ('build/tools/*.py', 'a tool of a batch, of the first layout, of building the base or of a round of readings, which nothing here runs'),
    ('build/page/*.py', 'a suite of the first layout’s pages, which are not in the repository'),
    ('build/page/*.json', 'a working list of the first layout'),
    ('build/page/*.css', 'a style sheet no page in sections carries'),
    ('build/page/labels-*.txt', 'the first layout’s labels'),
    ('build/*.md', 'how a batch of pages is made, and the rule of a page a second time (RULES-SECTIONS.md is kept from the hand-over’s top)'),
    ('map/*', 'counts and notes of building the base'),
    ('first-layout/**', 'the first layout’s pages'),
    ('shots/**', 'pictures of the hand-over’s report'),
    ('proofs/**', 'the records of the hand-over’s own proofs'),
    ('sections/measures.json', 'how close each line is to its article: made anew where the sources are'),
    ('*.md', 'the hand-over’s reports'),
    ('REQUESTS.tsv', 'what the hand-over fetched'),
    ('TEXTS-TO-TRANSLATE.tsv', 'the texts for a translation, which is not in the repository yet'),
    ('PARTS.tsv', 'the count of each page’s parts (those that stand, those that show the fixed line): a report'),
    ('build/tools/not-on-a-page.txt', 'the words that the hand-over’s own check looks for beside sentences and paths (since the fourth build): read where a hand-over is made, by its name in NOT_ON_A_PAGE'),
    ('build/tools/not-in-a-note.txt', 'more words of that kind, for the working notes of a spec alone (since the sixth build): read where a hand-over is made, by tools/sections_scrub.py when it is run from the command line; the checker asks that tool for its other rule and does not read the file'),
    ('BIRDS-DONE.tsv', 'the table of a batch’s birds (statements, words, minutes): a report'),
    ('MAP-NAMED.tsv', 'the lines under the maps with the lands each names, as a batch reads them against the map’s rule: a report'),
    ('SET-ASIDE.tsv', 'the birds a batch set aside, each with the reason: a report'),
    ('FROZEN.sha256', 'the hashes a batch holds its copy of the build to; the repository’s copy is held by taken-in.json'),
)

# Of TAKE, the names that a hand-over is asked for only once the repository holds a file of theirs. The list of people came
# to TAKE when the repository had pages already. Until a hand-over has brought it, the repository's build is a build
# without it (the build reads the people only where a leaf's record names a signer, and makes every other page without
# them), and so is the hand-over that test_take_in.py and with-sources.py make of the repository's build. From the first
# hand-over that brings the people on, one without them is refused, as one that lacks any other name of TAKE is.
#
# The record of plain sentences and its tool came the same way, with the eleventh build. A hand-over made on an earlier
# list has neither, and its checker does not load the tool; one made on the eleventh list or a later one has both, for
# the build itself holds a file of the record. From the first hand-over that brings them on, one that has NO file of a
# name is refused: without the tool the repository's checker would load a tool that is not there, and without any file
# of the record it would name every line that a reader has read. That is all a name here asks, one file of its kind. A
# hand-over that has a file of the record and lacks another page's file, which the repository holds, is taken, and the
# file it lacks is taken out with everything else it does not give (6 in the head): the record follows the hand-over, a
# file a page, and where a page's file is gone the build's checker names that page's line again (with-sources.py, 2).
ONCE_KEPT = ('build/tools/in/people.json', 'build/tools/in/people/*.json',
             'build/tools/sections_plain.py', 'build/page/sections/plain/*.json')

# What is read and cut, not copied.
CUT = ('FACTS.tsv', 'PAGE-TEXTS.tsv', 'sections/*.html', 'sections/map/*.json')

# Never, whatever a list says: a scan, a text layer, a pinned article, a layer of the map's source.
NEVER = ('**/*_djvu.xml', '**/*_scandata.xml', '**/*_w[0-9]*.jpg', '**/sources/**', '**/*.geojson')

_PATTERNS = {}


def matches(rel, pattern):
    """Whether a file of the hand-over is one a name of a list takes.

    `*` is any part of one name and never a slash, so `build/data/*` takes what that folder holds and nothing below it;
    `**` is any folders and names below (`build/sources/**`), or, at the head of a name, any folders above (`**/x`)."""
    if pattern not in _PATTERNS:
        made, i = '', 0
        while i < len(pattern):
            if pattern.startswith('**/', i):
                made, i = made + '(?:[^/]+/)*', i + 3
            elif pattern.startswith('**', i):
                made, i = made + '.+', i + 2
            elif pattern[i] == '*':
                made, i = made + '[^/]*', i + 1
            elif pattern[i] == '[' and ']' in pattern[i:]:
                j = pattern.index(']', i)
                made, i = made + pattern[i:j + 1], j + 1
            else:
                made, i = made + re.escape(pattern[i]), i + 1
        _PATTERNS[pattern] = re.compile(made)
    return _PATTERNS[pattern].fullmatch(rel) is not None


def read(path):
    with open(path, 'rb') as f:
        return f.read()


def kept(pattern):
    """Whether the repository holds a file that a name of TAKE takes: a file of the name's own folder, and of none below."""
    folder = os.path.join(pieces.REPO, *pieces.HOME.split('/'), *pattern.split('/')[:-1])
    return os.path.isdir(folder) and any(matches('%s/%s' % (pattern.rpartition('/')[0], n), pattern) and os.path.isfile(os.path.join(folder, n))
                                         for n in os.listdir(folder))


def sort_out(handover):
    """(taken, cut, left, unknown): every file of the hand-over in one of the four."""
    taken, cut, left, unknown = [], [], [], []
    for where, folders, names in os.walk(handover):
        folders.sort()
        for n in sorted(names):
            rel = os.path.relpath(os.path.join(where, n), handover).replace(os.sep, '/')
            if any(matches(rel, p) for p in CUT):
                cut.append(rel)
            elif any(matches(rel, p) for p in TAKE):
                if any(matches(rel, p) for p in NEVER):
                    raise Refused('%s is on the list of what is taken, and is a file that never goes into a repository' % rel)
                taken.append(rel)
            elif any(matches(rel, p) for p, _ in LEFT):
                left.append(rel)
            else:
                unknown.append(rel)
    return taken, cut, left, unknown


def plan(handover):
    """{path from the repository's top: bytes} of everything this hand-over gives, and the manifest's other facts."""
    taken, cut, left, unknown = sort_out(handover)
    if unknown:
        raise Refused('the hand-over holds files that are neither on the list of what is taken (TAKE) nor on the list of what is left '
                      '(LEFT) in scripts/bird-side/take-in.py. Say which each is:\n  ' + '\n  '.join(unknown[:40]))
    missing = [p for p in TAKE if not any(matches(rel, p) for rel in taken) and (p not in ONCE_KEPT or kept(p))]
    if missing:
        raise Refused('the hand-over lacks what the repository keeps of a build:\n  ' + '\n  '.join(missing))
    files = {}
    for rel in taken:
        files['%s/%s' % (pieces.HOME, rel)] = read(os.path.join(handover, rel))

    text = lambda rel: read(os.path.join(handover, rel)).decode('utf-8')
    fonts = {}
    for folder in pieces.FONT_FOLDERS:
        for rel in taken:
            if rel.startswith(folder + '/') and rel.endswith(('.otf', '.woff2', '.woff', '.ttf')):
                if os.path.basename(rel) in fonts:
                    raise Refused('two font files of the build are called %s' % os.path.basename(rel))
                fonts[os.path.basename(rel)] = read(os.path.join(handover, rel))
    sheets = {os.path.basename(rel): text(rel) for rel in taken if matches(rel, 'build/page/*.css')}
    figures = {os.path.basename(rel)[:-5]: read(os.path.join(handover, rel)) for rel in taken if matches(rel, 'build/figures/*.webp')}
    base = text('map/base.svg')
    block = pieces.base_block(base)

    # the record, a file for each bird; the birds in the record's order
    facts, texts = text('FACTS.tsv'), text('PAGE-TEXTS.tsv')
    fact_head, fact_lines = facts.split('\n', 1)[0], facts.split('\n')[1:]
    text_head, text_lines = texts.split('\n', 1)[0], texts.split('\n')[1:]
    if fact_head.split('\t')[:2] != ['bird', 'page'] or text_head.split('\t')[0] != 'page':
        raise Refused('the record does not begin with the columns this tool cuts it by (FACTS.tsv: bird, page; PAGE-TEXTS.tsv: page)')
    order, slug_of, facts_of, texts_of = [], {}, {}, {}
    for line in fact_lines:
        if not line:
            continue
        name, page = line.split('\t')[:2]
        slug = page[len('sections/'):-len('.html')]
        if not (page.startswith('sections/') and page.endswith('.html')) or slug_of.setdefault(name, slug) != slug:
            raise Refused('FACTS.tsv: a line of %s names the page %s' % (name, page))
        if name not in order:
            order.append(name)
        elif order[-1] != name:
            raise Refused('FACTS.tsv: the lines of %s do not stand together' % name)
        facts_of.setdefault(slug, []).append(line)
    last = None
    for line in text_lines:
        if not line:
            continue
        page = line.split('\t')[0]
        slug = page[len('sections/'):-len('.html')]
        if slug not in facts_of:
            raise Refused('PAGE-TEXTS.tsv: a line names the page %s, which FACTS.tsv does not have' % page)
        if slug != last and slug in texts_of:
            raise Refused('PAGE-TEXTS.tsv: the lines of %s do not stand together' % page)
        last = slug
        texts_of.setdefault(slug, []).append(line)
    if [slug_of[n] for n in order] != list(texts_of):
        raise Refused('FACTS.tsv and PAGE-TEXTS.tsv do not name the same pages in the same order')
    if fact_head + '\n' + ''.join(l + '\n' for n in order for l in facts_of[slug_of[n]]) != facts:
        raise Refused('FACTS.tsv does not come back whole from its pieces')
    if text_head + '\n' + ''.join(l + '\n' for n in order for l in texts_of[slug_of[n]]) != texts:
        raise Refused('PAGE-TEXTS.tsv does not come back whole from its pieces')
    pages_at_hand = sorted(os.path.basename(rel)[:-5] for rel in cut if matches(rel, 'sections/*.html'))
    if pages_at_hand != sorted(slug_of.values()):
        raise Refused('the pages of the hand-over are not the pages its record names: %s'
                      % ', '.join(sorted(set(pages_at_hand) ^ set(slug_of.values()))))
    lists_at_hand = sorted(os.path.basename(rel)[:-5] for rel in cut if matches(rel, 'sections/map/*.json'))
    if set(lists_at_hand) - set(order):
        raise Refused('a list for the map is of no bird the record names: %s' % ', '.join(sorted(set(lists_at_hand) - set(order))))

    cuts, used_by_page = {}, []
    for name in order:
        slug = slug_of[name]
        page = text('sections/%s.html' % slug)
        try:
            skeleton, part, boxes, used, pictures = pieces.cut(page, fonts, sheets, figures, block)
            again = pieces.rebuild(skeleton, part, boxes, fonts, sheets, figures, block)
        except Refused as e:
            raise Refused('%s: %s' % (slug, e))
        if again != page:
            raise Refused('%s: the page does not come back byte for byte from its pieces' % slug)
        cuts[slug] = (skeleton, part, boxes, used, pictures, page)
        used_by_page.append(used)
    # A page that draws a map has its list for the map, and a page that draws none has none: its Range shows a note in
    # the map's place (what such a page must say, and that its record says it once, is the check's to hold).
    with_a_map = sorted(n for n in order if pieces.has_map(cuts[slug_of[n]][1]))
    if lists_at_hand != with_a_map:
        raise Refused('the lists for the map are not those of the birds whose page draws a map: %s'
                      % ', '.join('%s (%s)' % (n, 'a map and no list' if n in with_a_map else 'a list and no map')
                                  for n in sorted(set(lists_at_hand) ^ set(with_a_map))))
    css = pieces.site_css(sheets, used_by_page)
    always = [n for n in pieces.order_of(used_by_page) if all(n in u for u in used_by_page)]
    approved = pieces.approved_words(lambda rel: files[rel].decode('utf-8') if rel in files else None)

    pages = {}
    for name in order:
        slug = slug_of[name]
        skeleton, part, boxes, used, pictures, page = cuts[slug]
        files['%s/facts/%s.tsv' % (pieces.RECORD, slug)] = (fact_head + '\n' + ''.join(l + '\n' for l in facts_of[slug])).encode('utf-8')
        files['%s/texts/%s.tsv' % (pieces.RECORD, slug)] = (text_head + '\n' + ''.join(l + '\n' for l in texts_of[slug])).encode('utf-8')
        files['%s/pages/%s.html' % (pieces.RECORD, slug)] = skeleton.encode('utf-8')
        if name in with_a_map:
            files['%s/map/%s.json' % (pieces.RECORD, name)] = read(os.path.join(handover, 'sections', 'map', name + '.json'))
        files['%s/%s.json' % (pieces.APP_DATA, slug)] = pieces.app_json(name, slug, used, always, part, boxes, approved).encode('utf-8')
        for figure in pictures:
            files['%s/%s.webp' % (pieces.APP_FILES, figure)] = figures[figure]
        data = page.encode('utf-8')
        pages[slug] = {'bird': name, 'sha256': sha256(data), 'bytes': len(data)}
    index = {'about': 'The birds whose page ends with the part about the bird itself, by scientific name, and the name of each one’s file in this folder. '
                      'Written by scripts/bird-side/take-in.py.',
             'birds': {name: slug_of[name] for name in sorted(order)}}
    files[pieces.INDEX] = (json.dumps(index, ensure_ascii=False, indent=1) + '\n').encode('utf-8')
    files[pieces.MAP_BASE] = base.encode('utf-8')
    files[pieces.PART_CSS] = css.encode('utf-8')
    # the fonts of the signs, and the licence texts of the fonts they were made from, where the site serves fonts from
    for name, data in sorted(fonts.items()):
        if pieces.SERVED_FONT.fullmatch(name):
            files['%s/%s' % (pieces.SITE_FONTS, name)] = data
    for name in pieces.SERVED_LICENCES:
        rel = 'build/tools/fonts/' + name
        if rel not in taken:
            raise Refused('the hand-over lacks the licence text of a font its signs are made from: ' + rel)
        files['%s/%s' % (pieces.SITE_FONTS, name)] = read(os.path.join(handover, rel))

    manifest = {
        'about': 'What scripts/bird-side/take-in.py took in from a hand-over of the bird pages: every file it wrote with its SHA-256, '
                 'and every page as it was handed over (the pieces in the repository give those bytes again). Written by that tool, never by hand.',
        'birds': [slug_of[n] for n in order],
        'pages': pages,
        'files': {rel: sha256(data) for rel, data in sorted(files.items())},
    }
    files[pieces.MANIFEST] = (json.dumps(manifest, ensure_ascii=False, indent=1) + '\n').encode('utf-8')
    return files, {'order': order, 'slug_of': slug_of, 'left': left}


def owned_now(repo):
    out = set()
    for folder in pieces.OWNED:
        top = os.path.join(repo, *folder.split('/'))
        for where, folders, names in os.walk(top):
            folders[:] = [d for d in folders if d != '__pycache__']
            for n in names:
                out.add(os.path.relpath(os.path.join(where, n), repo).replace(os.sep, '/'))
    out |= {rel for rel in pieces.OWNED_FILES if os.path.isfile(os.path.join(repo, *rel.split('/')))}
    fonts = os.path.join(repo, *pieces.SITE_FONTS.split('/'))
    if os.path.isdir(fonts):
        out |= {'%s/%s' % (pieces.SITE_FONTS, n) for n in os.listdir(fonts) if pieces.served_font('%s/%s' % (pieces.SITE_FONTS, n))}
    return out


def what_changed(repo, files, info):
    """What a reader of the change has to look at, in lines: bird by bird, then the build."""
    def old(rel):
        path = os.path.join(repo, *rel.split('/'))
        return read(path) if os.path.isfile(path) else None

    def rows(data):
        return pieces.tsv_rows(data.decode('utf-8')) if data else []

    said = []
    was = set()
    index = old(pieces.INDEX)
    try:
        was = set(json.loads(index.decode('utf-8')).get('birds', {}).values()) if index else set()
    except ValueError:
        pass
    now = {info['slug_of'][n] for n in info['order']}
    for slug in sorted(was - now):
        said.append('%s: no longer has a part' % slug)
    for name in info['order']:
        slug = info['slug_of'][name]
        mine = []
        f_new, f_old = rows(files['%s/facts/%s.tsv' % (pieces.RECORD, slug)]), rows(old('%s/facts/%s.tsv' % (pieces.RECORD, slug)))
        if slug not in was or not f_old:
            said.append('%s: new (%d statements)' % (slug, len({r['fact'] for r in f_new})))
            continue
        shown_new, shown_old = {r['fact']: r['shown'] for r in f_new}, {r['fact']: r['shown'] for r in f_old}
        for fact in sorted(set(shown_new) - set(shown_old)):
            mine.append('a new statement, %s: “%s”' % (fact, shown_new[fact]))
        for fact in sorted(set(shown_old) - set(shown_new)):
            mine.append('the statement %s is gone: “%s”' % (fact, shown_old[fact]))
        for fact in sorted(set(shown_old) & set(shown_new)):
            if shown_old[fact] != shown_new[fact]:
                mine.append('the statement %s reads “%s”; it read “%s”' % (fact, shown_new[fact], shown_old[fact]))
            else:
                a = sorted((r['entry'], r['passage'], r['sentence_sha256'], r['source_revision']) for r in f_old if r['fact'] == fact)
                b = sorted((r['entry'], r['passage'], r['sentence_sha256'], r['source_revision']) for r in f_new if r['fact'] == fact)
                if a != b:
                    mine.append('the statement %s rests on other words than before: %s' % (fact, ', '.join(x[0] for x in b)))
        t_new = {(r['mark'], r['key'], r['text']) for r in rows(files['%s/texts/%s.tsv' % (pieces.RECORD, slug)])}
        t_old = {(r['mark'], r['key'], r['text']) for r in rows(old('%s/texts/%s.tsv' % (pieces.RECORD, slug)))}
        for mark, key, text in sorted(t_new - t_old):
            mine.append('another text of the page is new or changed (%s %s): “%s”' % (mark, key, text[:120]))
        for mark, key, text in sorted(t_old - t_new):
            if not any((mark, key) == (m, k) for m, k, _ in t_new):
                mine.append('another text of the page is gone (%s %s): “%s”' % (mark, key, text[:120]))
        m_new, m_old = files.get('%s/map/%s.json' % (pieces.RECORD, name)), old('%s/map/%s.json' % (pieces.RECORD, name))
        if (m_new is None) != (m_old is None):
            mine.append('the page has a map now, and had none' if m_old is None else 'the page has no map any more: its Range shows a note in the map’s place')
        if m_new != m_old:
            places = lambda data: {(str(f.get('area')), f.get('kind'), f.get('source', 'book')) for f in json.loads(data.decode('utf-8')).get('fills', [])} | \
                {(str(f.get('area')), 'not here', f.get('source', 'book')) for f in json.loads(data.decode('utf-8')).get('not_here', [])} if data else set()
            for area, kind, source in sorted(places(m_new) - places(m_old)):
                mine.append('the map: %s is now “%s” (from %s)' % (area, kind, source))
            for area, kind, source in sorted(places(m_old) - places(m_new)):
                mine.append('the map: %s is no longer “%s” (from %s)' % (area, kind, source))
            if places(m_new) == places(m_old):
                mine.append('the map’s list changed in something other than its places')
        app_new, app_old = files['%s/%s.json' % (pieces.APP_DATA, slug)], old('%s/%s.json' % (pieces.APP_DATA, slug))
        if app_new != app_old and not mine:
            mine.append('the page changed in its markup, and in no statement, text or place of the map')
        for line in mine:
            said.append('%s: %s' % (slug, line))
    build = []
    for rel, data in sorted(files.items()):
        if rel.startswith((pieces.BUILD + '/', pieces.MAP + '/')) or rel in pieces.OWNED_FILES[:2] or rel in (pieces.MAP_BASE, pieces.PART_CSS) or pieces.served_font(rel):
            before = old(rel)
            if before is None:
                build.append('new: ' + rel)
            elif before != data:
                build.append('changed: ' + rel)
    # The fixed words: the pages' own list, and the words that a line of the data set brings onto a page (pieces.py).
    labels_new = pieces.approved_words(lambda rel: files[rel].decode('utf-8') if rel in files else None)
    try:
        labels_old = pieces.approved_words(lambda rel: old(rel).decode('utf-8') if old(rel) else None)
    except pieces.Refused:                               # a repository that holds no page yet
        labels_old = []
    labels = [l for l in labels_new if l not in labels_old]
    return said, build, labels


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    check = '--check' in argv
    if len(args) != 1 or any(a not in ('--check',) for a in argv if a.startswith('--')):
        print(__doc__)
        return 2
    handover = os.path.abspath(args[0])
    repo = pieces.REPO
    try:
        files, info = plan(handover)
    except Refused as e:
        print('take-in: refused, and nothing written.\n%s' % e)
        return 2

    differ = [rel for rel, data in sorted(files.items())
              if not os.path.isfile(os.path.join(repo, *rel.split('/'))) or read(os.path.join(repo, *rel.split('/'))) != data]
    gone = sorted(owned_now(repo) - set(files))
    said, build, labels = what_changed(repo, files, info)
    print('take-in: %d birds; %d files of the hand-over kept as they are, %d left where they are' % (
        len(info['order']), sum(1 for rel in files if rel.startswith((pieces.BUILD + '/', pieces.MAP + '/'))) + 2, len(info['left'])))
    if not differ and not gone:
        print('take-in: the repository is what this hand-over gives. Nothing to change.')
    else:
        print('take-in: %d files %s, %d %s' % (len(differ), 'would be written' if check else 'written', len(gone), 'would be taken out' if check else 'taken out'))
        for rel in gone:
            print('  out: ' + rel)
        if build:
            print('The build:')
            # What was here and changes stands first: a batch brings some hundreds of new files, whose names stand
            # before most of the changed ones, and the list ends after 200 lines.
            build.sort(key=lambda line: line.startswith('new: '))
            for line in build[:200]:
                print('  ' + line)
            if len(build) > 200:
                print('  and %d more that are not listed here: %d new, %d changed' % (
                    len(build) - 200, sum(1 for line in build[200:] if line.startswith('new: ')), sum(1 for line in build[200:] if line.startswith('changed: '))))
        if said:
            print('The birds, and what a reader has to look at:')
            for line in said:
                print('  ' + line)
        elif differ:
            print('No statement, no other text and no place of a map changed on a page that was here before.')
        if labels:
            print('Fixed words of the pages that are new: run scripts/bird-side/add-labels.py, which adds their rows to the translation workbooks.')
            for label in labels:
                print('  ' + label)
    if check:
        return 1 if differ or gone else 0

    for rel in differ:
        path = os.path.join(repo, *rel.split('/'))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(files[rel])
    for rel in gone:
        os.remove(os.path.join(repo, *rel.split('/')))
    for folder in pieces.OWNED:                      # folders left empty
        for where, folders, names in os.walk(os.path.join(repo, *folder.split('/')), topdown=False):
            if not os.listdir(where):
                os.rmdir(where)

    print('The check (scripts/bird-side/check.py):')
    return subprocess.run([sys.executable, '-I', '-B', os.path.join(HERE, 'check.py')]).returncode


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
