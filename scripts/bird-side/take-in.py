#!/usr/bin/env python3
"""take-in.py: brings a hand-over of the bird pages into the repository. The one way in.

    python3 -I scripts/bird-side/take-in.py <hand-over>            takes it in, says what changed, and runs the check
    python3 -I scripts/bird-side/take-in.py <hand-over> --check    writes nothing; exit 1 when it would change a file

A hand-over is a folder: the build (the generator, its checker, the specs, the readings, the proved data, the
labels, the icons, the pictures), the map base, and what the generator made of them where the pinned sources are:
one page for each bird (sections/<slug>.html), each bird's list for the map (sections/map/), and the record
(FACTS.tsv, PAGE-TEXTS.tsv). The pages are made and checked there, not here: this tool decides nothing about a
bird. It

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
anything: somebody has to say which it is.

Standard library only. No request.
"""
import fnmatch
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pieces  # noqa: E402
from pieces import Refused, sha256  # noqa: E402

# The files of a hand-over that the repository keeps, as they are. A name with a star takes what the folder holds.
TAKE = (
    'RULES-SECTIONS.md',                              # the rule of a page in sections, in full
    'borders.json',                                   # how the map base fills each place where maps differ
    'map/base.svg', 'map/areas.json', 'map/frames.json', 'map/RULE.md',
    'build/README.md', 'build/README-SECTIONS.md',
    'build/data/*', 'build/data/wikidata/*',          # the passages of the books, proved against the scans; what was read of Wikidata for six birds
    'build/figures/*',                                # the pictures cut from the books' pages, and their record
    # the generator, the first layout's generator it stands on, and their reader of a page
    'build/page/sections.py', 'build/page/make.py', 'build/page/test_facts.py',
    # the checker, its test of the fonts' list, the checker on changed copies
    'build/page/test_sections.py', 'build/page/test_sections_fonts.py', 'build/page/red_run_sections.py',
    'build/page/page.css', 'build/page/page-fit.css', 'build/page/page-lines.css', 'build/page/sections.css',
    'build/page/icons.json', 'build/page/icons/*', 'build/page/pictures-read.json',
    'build/page/wikidata-figures.json', 'build/page/wikidata-records.json',
    'build/page/fonts/*',
    'build/page/specs/*',                             # the books' lines of each page, as the first layout wrote them
    'build/page/sections/*', 'build/page/sections/specs/*', 'build/page/sections/readings/*', 'build/page/sections/fonts/*',
    # the tools the generator, the checker and the map's tests load
    'build/tools/booktext.py', 'build/tools/map_rule.py', 'build/tools/overlap.py', 'build/tools/proof.py',
    'build/tools/wikidata_entity.py', 'build/tools/wikidata_figures.py', 'build/tools/wikidata_hold.py',
    'build/tools/wikidata_read.py', 'build/tools/wikipedia_read.py',
    'build/tools/sections_readings.py', 'build/tools/sections_scrub.py', 'build/tools/sections_handover.py',
    'build/tools/sections_fonts.py',
    'build/tools/map_borders.py', 'build/tools/map_build.py', 'build/tools/map_fit.py', 'build/tools/map_seams.py',
    'build/tools/page_maps.py', 'build/tools/test_map.py', 'build/tools/test_borders.py', 'build/tools/test_page_maps.py',
    'build/tools/books.json', 'build/tools/works.json', 'build/tools/sources.json', 'build/tools/sections-sources.json',
    'build/tools/fonts/*',                            # where the build's font files come from, and their licences
)

# What a hand-over holds beside that, and why the repository does not keep it. Asked after TAKE.
LEFT = (
    ('build/sources/*', 'the pinned files (the articles, the items, the books’ scans): never in a repository'),
    ('build/natural-earth/*', 'the layers the map base was built from: 49 MB, pinned in map/areas.json and map/RULE.md'),
    ('build/second*/*', 'what the second readers were given: it holds the grounds, sentences of Wikipedia’s among them'),
    ('build/page/sections/second*/*', 'the same'),
    ('build/red/*', 'the records of the hand-over’s own runs'),
    ('build/tools/.index/*', 'the books’ text layers, indexed; the proof makes them anew'),
    ('build/tools/in/*', 'working lists of the hand-over'),
    ('*/__pycache__/*', 'Python’s own'),
    ('build/tools/*.mjs', 'the hand-over’s browser tools; the site has browser tests of its own'),
    ('build/tools/*.sh', 'the hand-over’s browser tools; the site has browser tests of its own'),
    ('build/tools/*.py', 'a tool of the first layout, of building the base or of a round of readings, which nothing here runs'),
    ('build/page/*.py', 'a suite of the first layout’s pages, which are not in the repository'),
    ('build/page/*.json', 'a working list of the first layout'),
    ('build/page/*.css', 'a style sheet no page in sections carries'),
    ('build/page/labels-*.txt', 'the first layout’s labels'),
    ('map/*', 'counts and notes of building the base'),
    ('first-layout/*', 'the first layout’s pages'),
    ('shots/*', 'pictures of the hand-over’s report'),
    ('sections/measures.json', 'how close each line is to its article: made anew where the sources are'),
    ('*.md', 'the hand-over’s reports'),
    ('REQUESTS.tsv', 'what the hand-over fetched'),
    ('TEXTS-TO-TRANSLATE.tsv', 'the texts for a translation, which is not in the repository yet'),
)

# What is read and cut, not copied.
CUT = ('FACTS.tsv', 'PAGE-TEXTS.tsv', 'sections/*.html', 'sections/map/*.json')

# Never, whatever a list says: a scan, a text layer, a pinned article.
NEVER = ('*_djvu.xml', '*_scandata.xml', '*_w[0-9]*.jpg', '*/sources/*', '*.geojson')


def matches(rel, pattern):
    """A star takes what one folder holds; a pattern that ends in /* under LEFT takes the folder with all in it."""
    return fnmatch.fnmatchcase(rel, pattern) and (rel.count('/') == pattern.count('/'))


def under(rel, pattern):
    return fnmatch.fnmatchcase(rel, pattern)


def read(path):
    with open(path, 'rb') as f:
        return f.read()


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
                if any(under(rel, p) for p in NEVER):
                    raise Refused('%s is on the list of what is taken, and is a file that never goes into a repository' % rel)
                taken.append(rel)
            elif any(under(rel, p) for p, _ in LEFT):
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
    missing = [p for p in TAKE if not any(matches(rel, p) for rel in taken)]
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
    if lists_at_hand != sorted(order):
        raise Refused('the lists for the map are not those of the birds the record names')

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
    css = pieces.site_css(sheets, used_by_page)
    always = [n for n in pieces.order_of(used_by_page) if all(n in u for u in used_by_page)]
    approved = files[pieces.LABELS].decode('utf-8').split('\n')

    pages = {}
    for name in order:
        slug = slug_of[name]
        skeleton, part, boxes, used, pictures, page = cuts[slug]
        files['%s/facts/%s.tsv' % (pieces.RECORD, slug)] = (fact_head + '\n' + ''.join(l + '\n' for l in facts_of[slug])).encode('utf-8')
        files['%s/texts/%s.tsv' % (pieces.RECORD, slug)] = (text_head + '\n' + ''.join(l + '\n' for l in texts_of[slug])).encode('utf-8')
        files['%s/pages/%s.html' % (pieces.RECORD, slug)] = skeleton.encode('utf-8')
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
        m_new, m_old = files['%s/map/%s.json' % (pieces.RECORD, name)], old('%s/map/%s.json' % (pieces.RECORD, name))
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
    labels_new = files['%s/build/page/sections/labels-approved.txt' % pieces.HOME].decode('utf-8').split('\n')
    before = old(pieces.LABELS)
    labels_old = before.decode('utf-8').split('\n') if before else []
    labels = [l for l in labels_new if l and l not in labels_old]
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
            for line in build[:200]:
                print('  ' + line)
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
