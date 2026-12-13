#!/usr/bin/env python3
"""red_run_sections.py: the checker of the pages in sections (test_sections.py), run on changed copies.

    python3 -I page/red_run_sections.py <file for the record> [name of a change …]

Each change is made in a copy of the build, of the pinned files the pages rest on and of the pages with their
record; nothing of the build itself is touched. A change is answered when the checker, run on that copy, is red
in the tests the change names (or when the generator refuses to build the changed page, where the change says
so: a refusal is the generator's own sentence; a generator that ends in a traceback has not refused, and the change
is not answered). At the end the checker runs on an unchanged copy and must be green.

The changes are of two kinds. Some are made in what lies on the disk (a fetched file, a page, a line of the record):
the checker must see that the thing is no longer what was pinned or what the generator makes. The others are made
the way a writer would make them, in a page's spec, and the page and the record are then made again from it, so
that page, record and generator agree with each other: the checker must still see that the line is no longer the
line a second reader read, or that it no longer stands in its source.

With SECTIONS_ONLY set (names of birds, with commas) the pages named are the build that is copied and changed, and
the checker holds those: the record given as OUT must then be a build of those same birds. The changes below touch
the Peregrine Falcon, the Wrybill, the Sri Lanka Frogmouth, the Red Junglefowl and Sprague's Pipit. One touches the
Red-winged Blackbird (the one page with a figure in Wikipedia's words): it is left out where that page is not in
the build, and run by its name on a build of that page alone. The checker on all twenty is run on its own
(build/red/ says with what).

The changes in the lines of a data set (the folder dataset/; kind `ds`) are made on the Peregrine's page: no page of the
build shows such a line, so each change first asks for two in the copy's spec, as a writer would, and has their patterns
read in the copy. They need the pinned archive, which lies in no folder of the build: ANAGE_ARCHIVE names its place, and
without it the run ends at once and says so (name the changes to run, and those of the data set are left out).

Standard library only, but for one change: the list of what the font files hold, changed by hand, is answered by
page/test_sections_fonts.py, which needs fontTools and brotli (run with uv, offline; see that file).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
WS = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import sections  # noqa: E402

OUT = sections.out_dir()
SRC = sections.SOURCES_DIR
MAP = os.environ.get('BIRD_MAP_DIR') or os.path.join(os.path.dirname(WS), 'map')


def copy():
    """A copy to change: the build without its pinned files, the pinned files (those of the pages in sections as
    files of their own, the books as links), the pages with their record."""
    top = tempfile.mkdtemp(prefix='sections-red-')
    build = os.path.join(top, 'build')
    os.makedirs(build)
    for d in ('page', 'tools', 'data', 'figures'):
        shutil.copytree(os.path.join(WS, d), os.path.join(build, d), ignore=shutil.ignore_patterns('__pycache__', 'second'))
    if os.path.isdir(os.path.join(WS, 'dataset')):           # the rule, the pin and the readings of a data set's lines (the archive lies in no folder of the build)
        shutil.copytree(os.path.join(WS, 'dataset'), os.path.join(build, 'dataset'), ignore=shutil.ignore_patterns('__pycache__'))
    if os.path.isdir(os.path.join(WS, 'lists')):             # the two files the list of ties is made from: the checker holds the list against them
        os.makedirs(os.path.join(build, 'lists'))
        for name in ('THE-44.tsv', 'THE-44-ANSWERS.md'):
            if os.path.exists(os.path.join(WS, 'lists', name)):
                shutil.copy(os.path.join(WS, 'lists', name), os.path.join(build, 'lists', name))
    os.makedirs(os.path.join(top, 'map'))                    # the map base, beside the build as it stands beside this one
    for name in ('base.svg', 'areas.json', 'frames.json', 'ruled-words.json'):
        if os.path.exists(os.path.join(MAP, name)):
            shutil.copy(os.path.join(MAP, name), os.path.join(top, 'map', name))
    src = os.path.join(top, 'sources')
    os.makedirs(src)
    for name in os.listdir(SRC):
        if name == 'sections':
            shutil.copytree(os.path.join(SRC, name), os.path.join(src, name))
        else:
            os.symlink(os.path.join(SRC, name), os.path.join(src, name))
    out = os.path.join(top, 'out')
    os.makedirs(out)
    shutil.copytree(os.path.join(OUT, 'sections'), os.path.join(out, 'sections'))
    for name in ('FACTS.tsv', 'PAGE-TEXTS.tsv'):
        shutil.copy(os.path.join(OUT, name), os.path.join(out, name))
    return top


def env_of(top, more=None):
    env = {k: v for k, v in os.environ.items() if k not in ('BIRD_MAP_TOOLS', 'BIRD_MAP_DIR', 'SECTIONS_LET_CLOSE', 'MOCK_OUT_DIR', 'MOCK_OUT')}
    env.update(BIRD_SIDE_SOURCES=os.path.join(top, 'sources'), SECTIONS_OUT_DIR=os.path.join(top, 'out'))
    env.update(more or {})
    return env


def run(top, script, more=None):
    r = subprocess.run([sys.executable, '-I', os.path.join(top, 'build', 'page', script)], env=env_of(top, more), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       universal_newlines=True)
    return r.returncode, r.stdout


def edit(path, old, new, count=1):
    with open(path, encoding='utf-8') as f:
        s = f.read()
    if old not in s:
        raise SystemExit('red run: %r is not in %s; the change cannot be made' % (old[:60], path))
    with open(path, 'w', encoding='utf-8') as f:
        f.write(s.replace(old, new, count))


def spec(top, bird, change):
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', bird + '.json')
    with open(path, encoding='utf-8') as f:
        sp = json.load(f)
    hits = []

    def walk(o):
        if isinstance(o, dict):
            if change(o):
                hits.append(1)
            for v in list(o.values()):
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(sp)
    if not hits:
        raise SystemExit('red run: the spec of %s has nothing for this change' % bird)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(sp, f, indent=1, ensure_ascii=False)
        f.write('\n')


def set_key(fid, key, value):
    def change(o):
        if o.get('id') == fid and key in o:
            o[key] = value(o[key]) if callable(value) else value
            return True
        return False
    return change


P, W, F = 'Falco peregrinus', 'Anarhynchus frontalis', 'Batrachostomus moniliger'
page = lambda top, slug: os.path.join(top, 'out', 'sections', slug + '.html')
pinned = lambda top, rel: os.path.join(top, 'sources', 'sections', rel)


def c_fetched_article(top):
    edit(pinned(top, 'wikipedia/Wrybill.html'), 'braided rivers', 'braided streams')


def c_fetched_entity(top):
    path = pinned(top, 'wikidata/Q30535.json')
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    d['entities']['Q30535']['claims']['P141'][0]['mainsnak']['datavalue']['value']['id'] = 'Q278113'
    d['entities']['Q30535']['claims']['P141'][0]['mainsnak']['datavalue']['value']['numeric-id'] = 278113
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(d, f, ensure_ascii=False)


def c_page_line(top):
    edit(page(top, 'peregrine-falcon'), 'dropping steeply at great speed', 'dropping steeply at the greatest speed')


def c_spec_line(top):
    spec(top, P, set_key('dive', 'say', lambda s: s.replace('is called a stoop', 'is called a swoop')))


def c_figure(top):
    spec(top, P, set_key('v-radar', 'fig', '194'))


def c_figure_and_its_words(top):
    spec(top, P, set_key('v-radar', 'fig', '194'))
    spec(top, P, set_key('v-radar', 'as', '194 km/h'))


def c_hedge(top):
    def change(o):
        if o.get('id') == 'angle' and 'q' in o:
            del o['q']
            return True
        return False
    spec(top, W, change)


def generator_holds_no_figure(top):
    """The generator's own check of a figure against its sentence switched off, so that the test is the one that must see it."""
    edit(os.path.join(top, 'build', 'page', 'sections.py'), "        who = '%s: %s (%s)' % (self.name, f['id'], f['shown'])\n        if len(f['refs']) != 1",
         "        return\n        who = '%s: %s (%s)' % (self.name, f['id'], f['shown'])\n        if len(f['refs']) != 1")


def c_figure_unheld(top):
    generator_holds_no_figure(top)
    c_figure(top)


def c_hedge_unheld(top):
    generator_holds_no_figure(top)
    c_hedge(top)


def c_wikipedias_sentence(top):
    # the fifth sentence of the article's "Behaviour", read from the pinned file: this file holds no sentence of Wikipedia's
    spec(top, F, set_key('beh2', 'say', sentences_of(top, 'Sri_Lanka_frogmouth', 'Behaviour', 1)[4]))


def c_mark_off(top):
    with open(page(top, 'sri-lanka-frogmouth'), encoding='utf-8') as f:
        s = f.read()
    new, n = re.subn(r'<span class="sx-cc">.*?</span></span> ', '', s, count=1, flags=re.S)
    if not n:
        new, n = re.subn(r'<span class="sx-cc">.*?</span>\s*', '', s, count=1, flags=re.S)
    if not n:
        raise SystemExit('red run: the page has no licence mark to take off')
    with open(page(top, 'sri-lanka-frogmouth'), 'w', encoding='utf-8') as f:
        f.write(new)


def facts(top):
    path = os.path.join(top, 'out', 'FACTS.tsv')
    rows = [line.split('\t') for line in slurp(path).split('\n')]
    return path, rows, {name: i for i, name in enumerate(rows[0])}


def a_row_on_wikipedia(rows, col, page_slug):
    for r in rows[1:]:
        if len(r) > col['sentence_sha256'] and r[col['page']].endswith(page_slug + '.html') and r[col['kind']] == 'say' and re.fullmatch(r'[0-9a-f]{64}', r[col['sentence_sha256']]):
            return r
    raise SystemExit('red run: FACTS.tsv has no line of %s that rests on one sentence of Wikipedia’s' % page_slug)


def c_record_row(top):
    """S9: the record keeps the SHA-256 of the sentence a line rests on. One digit of it changed."""
    path, rows, col = facts(top)
    r = a_row_on_wikipedia(rows, col, 'wrybill')
    h = r[col['sentence_sha256']]
    r[col['sentence_sha256']] = ('0' if h[0] != '0' else '1') + h[1:]
    spit(path, '\n'.join('\t'.join(x) for x in rows))


def c_record_sentence(top):
    """S9: the record names the place of a sentence and never holds it. The sentence written into the row, as the record of the three had it."""
    path, rows, col = facts(top)
    r = a_row_on_wikipedia(rows, col, 'wrybill')
    r[col['passage']] = sentences_of(top, 'Wrybill', 'Distribution_and_habitat', 1)[1]
    spit(path, '\n'.join('\t'.join(x) for x in rows))


def c_unreferenced(top):
    def change(o):
        if o.get('part') == 'range':
            o['tiles'].append({'card': {'id': 'endemic', 'wd': 'P183'}, 'label': 'Wikidata says it is endemic to:'})
            return True
        return False
    spec(top, P, change)


def c_reading(top):
    path = os.path.join(top, 'build', 'page', 'sections', 'readings.json')
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    for r in reversed(d['readings']):
        if r['bird'] == W and r['verdict'] == 'true' and r['kind'] == 'say':
            r['verdict'] = 'doubt'
            break
    else:
        raise SystemExit('red run: no reading to turn')
    for r in d['readings']:                          # every reading of those very words
        if r['bird'] == W and r['key_sha256'] == [x for x in d['readings'] if x['verdict'] == 'doubt' and x['bird'] == W][-1]['key_sha256']:
            r['verdict'] = 'doubt'
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(d, f, indent=1, ensure_ascii=False)


def c_link(top):
    edit(page(top, 'wrybill'), '<nav class="sx-links"', '<a href="https://www.example.org/wrybill" data-label>eBird</a><nav class="sx-links"')


def c_label(top):
    # a fixed word of the build, changed in the generator itself: page, record and generator then agree, and only the
    # approved list does not have the words (a name a spec gives is held by its reading, not by the list)
    edit(os.path.join(top, 'build', 'page', 'sections.py'), "self._label('The item')", "self._label('The item itself')")


def c_stroke(top):
    edit(os.path.join(top, 'map', 'base.svg'), '.land path,.over path{fill:none;stroke:none}', '.land path,.over path{fill:none;stroke:#888}')


def c_five_tiles(top):
    def change(o):
        if o.get('part') == 'habitat':
            o['tiles'] += [dict(o['tiles'][0], line=dict(o['tiles'][0]['line'], id='hab8')), dict(o['tiles'][0], line=dict(o['tiles'][0]['line'], id='hab9'))]
            return True
        return False
    spec(top, P, change)


def c_handbook(top):
    def change(o):
        if o.get('id') == 'incub' and 'fig' in o:
            o['others'] = [{'id': 'incub-wd', 'wd': 'P7770'}]
            return True
        return False
    spec(top, W, change)


def c_picture(top):
    def change(o):
        if o.get('part') == 'food' and any('tiles' in t for t in o['tiles']):
            t = next(t for t in o['tiles'] if 'tiles' in t)
            t['tiles'].append({'icon': 'lorc/sparrow', 'word': {'id': 'eat3', 'wpw': 'wp:Feeding/p1/s2', 'from': 'songbirds'}})
            return True
        return False
    spec(top, P, change)


def c_picture_in_the_page(top):
    with open(os.path.join(top, 'build', 'page', 'icons.json'), encoding='utf-8') as f:
        icons = json.load(f)['icons']
    edit(page(top, 'peregrine-falcon'), 'd="%s"' % icons['delapouite/duck']['glyph'], 'd="%s"' % icons['delapouite/chicken']['glyph'])


def c_path(top):
    edit(page(top, 'wrybill'), 'Looked for, and not found:', 'Looked for in /home/someone/notes, and not found:')


def slurp(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def spit(path, text):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


def sentences_of(top, name, section, paragraph):
    """The sentences of one paragraph of a pinned article, as the reader of the build cuts them."""
    sys.path.insert(0, os.path.join(WS, 'tools'))
    import wikipedia_read
    reading = wikipedia_read.read(pinned(top, 'wikipedia/%s.html' % name))
    para = next(p for sec in reading['sections'] if sec['id'] == section for p in sec['paragraphs'] if p['n'] == paragraph)
    return [reading['sentences'][sid]['text'] for sid in para['sentences']]


def approve(top, label):
    path = os.path.join(top, 'build', 'page', 'sections', 'labels-approved.txt')
    spit(path, slurp(path).rstrip('\n') + '\n' + label + '\n')


def c_borders_sentence_in_another_box(top):
    """What the pages did before: the sentence in the box of the line under the legend, not in the box “About this map”."""
    path = page(top, 'peregrine-falcon')
    s = slurp(path)
    m = re.search(r'<p class="mapnote" data-source="site">[^<]*</p>', s)
    if not m:
        raise SystemExit('red run: the page has no sentence about borders to move')
    s = s[:m.start()] + s[m.end():]
    at = s.index('</button>', s.index('<div popover id="p-peregrine-falcon-which"')) + len('</button>')
    spit(path, s[:at] + m.group(0) + s[at:])


def c_borders_sentence_not_written(top):
    edit(os.path.join(top, 'build', 'page', 'make.py'), "        body = [self.T('data-source', 'site', MAP_DRAWS_NO_BORDERS,", "        body = [] and [self.T('data-source', 'site', MAP_DRAWS_NO_BORDERS,")


def c_old_rule(top):
    """The map rule as the base with borders had it: the land's areas stroked, not the coast alone."""
    edit(os.path.join(top, 'build', 'tools', 'map_rule.py'), "'.rm-b .coast path{fill:", "'.rm-b .land path{fill:")


def c_sentence_in_a_box(top):
    sentence = sentences_of(top, 'Sri_Lanka_frogmouth', 'Behaviour', 1)[0]
    edit(page(top, 'sri-lanka-frogmouth'), '<p class="src"><span data-label>' + sections.E(sections.WP_NOT_COPIED), '<p class="src"><span data-label>' + sections.E(sentence + ' ' + sections.WP_NOT_COPIED))


def c_generator_shows_sentences(top):
    edit(os.path.join(top, 'build', 'page', 'sections.py'), "            shown = self.wp_place(e)\n", "            shown = e['text']\n")


def c_paragraph_in_the_block(top):
    para = ' '.join(sentences_of(top, 'Sri_Lanka_frogmouth', 'Habitat_and_distribution', 1))
    edit(page(top, 'sri-lanka-frogmouth'), '<blockquote class="sx-wp" data-cc="CC BY-SA 4.0">', '<blockquote class="sx-wp" data-cc="CC BY-SA 4.0">' + sections.E(para) + ' ')


def c_fonts_off(top):
    path = page(top, 'wrybill')
    new, n = re.subn(r'@font-face\{font-family:Jost;[^}]*unicode-range:[^}]*\}', '', slurp(path))
    if n != 2:
        raise SystemExit('red run: the Wrybill’s page has %d font rules with a range of their own, not two' % n)
    spit(path, new)


def c_letter_in_the_page(top):
    edit(page(top, 'peregrine-falcon'), 'dropping steeply at great speed', 'dropping stęeply at great speed')


def c_letter_no_font_holds(top):
    spec(top, P, set_key('dive', 'say', lambda s: s + ' 隼'))


def c_lead_in(top):
    def change(o):
        if o.get('lead_in') == 'Its voice, in Wikipedia’s words':
            o['lead_in'] = 'The call of the male, in Wikipedia’s words'
            return True
        return False
    spec(top, F, change)
    approve(top, 'The call of the male, in Wikipedia’s words')


def c_map_note_off(top):
    def change(o):
        if o.get('part') == 'range' and 'map_note' in o:
            del o['map_note']
            return True
        return False
    spec(top, F, change)


def c_map_note_changed(top):
    text = 'The map is filled from a book of 1895 and shows all the lands the lines below name.'

    def change(o):
        if o.get('part') == 'range' and 'map_note' in o:
            o['map_note']['text'] = text
            return True
        return False
    spec(top, F, change)
    approve(top, text)


def c_long_quote(top):
    spec(top, P, set_key('v-radar', 'as', 'never confirmed these kinds of speeds, with the highest reliably measured being 184 km/h'))


# ---- what the rulings of 5 Dec 2026 and the reader's notes 15 to 22 added ----
G = 'Gallus gallus'


def readings_file(top, bird, kind):
    """The file of the readings that holds a reading of this kind for this bird. The first three birds' readings are in
    readings.json; what was read of them in a later round is in a file of their own, like every other bird's."""
    folder = os.path.join(top, 'build', 'page', 'sections')
    for path in (os.path.join(folder, 'readings.json'), os.path.join(folder, 'readings', bird + '.json')):
        if os.path.exists(path) and any(r['bird'] == bird and r['kind'] == kind for r in json.loads(slurp(path))['readings']):
            return path
    raise SystemExit('red run: no reading of the kind “%s” for %s' % (kind, bird))


def c_reading_keeps_the_sentence(top):
    """S9: a reading keeps the line and the SHA-256 of what was read, and a reader's note with Wikipedia's rows cut short."""
    path = readings_file(top, W, 'say')
    d = json.loads(slurp(path))
    r = next(x for x in d['readings'] if x['bird'] == W and x['kind'] == 'say')
    r['note'] = 'The sentence says: ' + sentences_of(top, 'Wrybill', 'Distribution_and_habitat', 1)[1]
    spit(path, json.dumps(d, indent=1, ensure_ascii=False))


def c_reading_keeps_the_grounds(top):
    path = readings_file(top, W, 'say')
    d = json.loads(slurp(path))
    r = next(x for x in d['readings'] if x['bird'] == W and x['kind'] == 'say')
    r['grounds'] = ['a passage of a book, as the reader was given it']
    spit(path, json.dumps(d, indent=1, ensure_ascii=False))


def c_spec_note_holds_a_sentence(top):
    sentence = sentences_of(top, 'Wrybill', 'Distribution_and_habitat', 1)[1]

    def change(o):
        if isinstance(o.get('doubts'), list) and 'parts' in o:
            o['doubts'].append('Where it breeds: the article says “%s”' % sentence)
            return True
        return False
    spec(top, W, change)


def c_map_mark_off(top):
    """S1: a place that rests on Wikipedia is marked as Wikipedia's in the legend."""
    edit(page(top, 'peregrine-falcon'), ' <span class="sx-wpmark"><span data-label>Wikipedia</span></span>', '')


def c_map_not_here_painted(top):
    """S1: “not here” leaves the land plain. The rule that does so taken out of the map's style in the page."""
    path = page(top, 'peregrine-falcon')
    s = slurp(path)
    new, n = re.subn(r'#map-peregrine-falcon-b :is\(#a-[^{}]{0,4000}?#a-NZL[^{}]{0,400}\)\{fill:var\(--map-land,#[0-9a-f]{6}\)\}', '', s, count=1)
    if not n:
        raise SystemExit('red run: the Peregrine’s map has no rule that leaves New Zealand plain')
    spit(path, new)


def map_wikipedia(change):
    def walk(o):
        if o.get('part') == 'range' and 'map_wikipedia' in o:
            change(o['map_wikipedia'])
            return True
        return False
    return walk


def c_map_name_not_in_the_sentence(top):
    spec(top, P, map_wikipedia(lambda places: places[0]['word'].update({'from': 'Tasmania'})))


def c_map_another_land(top):
    """The land's name stands in the sentence, and the area filled is another land."""
    spec(top, P, map_wikipedia(lambda places: places[0].update(area='AUS')))


def c_map_over_the_books(top):
    """A sentence of Wikipedia's may add to the books' map or take away from it; it may not say the book's own fill once more."""
    spec(top, W, map_wikipedia(lambda places: places.append(
        {'area': 'NZ-CAN', 'kind': 'breeds', 'word': {'id': 'mapw2', 'wpw': places[0]['word']['wpw'], 'from': 'Canterbury'}})))


def c_map_reading(top):
    path = readings_file(top, P, 'map')
    d = json.loads(slurp(path))
    hits = [r for r in d['readings'] if r['bird'] == P and r['kind'] == 'map']
    if not hits:
        raise SystemExit('red run: no reading of a place of the map')
    for r in hits:
        r['verdict'] = 'doubt'
    spit(path, json.dumps(d, indent=1, ensure_ascii=False))


def c_status_also_false(top):
    spec(top, G, set_key('status-wp', 'say', 'In Singapore it is considered endangered.'))


def c_status_also_off(top):
    """S3: the sentence that states another status is no longer shown beside Wikidata's; the spec says it states none."""
    def change(o):
        if 'status' in o and 'also' in o:
            del o['also']
            return True
        return False
    spec(top, G, change)


def c_canadas_listing_off(top):
    """The second reading's finding 4: the sentence on Canada's own listing of the Peregrine is no longer shown beside the
    status, and the spec does not name it either. The pattern must know it for a sentence that speaks of a status."""
    def change(o):
        if isinstance(o.get('also'), dict) and o['also'].get('id') == 'status-wp':
            del o['also']
            return True
        return False
    spec(top, 'Falco peregrinus', change)


def c_status_read_off(top):
    def change(o):
        if isinstance(o.get('status_read'), list) and o['status_read'] and 'parts' in o:
            o['status_read'] = []
            return True
        return False
    spec(top, W, change)


def c_top_bar(top):
    edit(page(top, 'wrybill'), '<header class="bar sx-bar"><span class="close" aria-hidden="true" data-label>×</span></header>',
         '<header class="bar sx-bar"><span class="all" data-label>All cards</span><span class="close" aria-hidden="true" data-label>×</span></header>')


def c_close_name(top):
    """Note 17: a name over a figure is measured like a line. Six words of a sentence of the article as the name."""
    words = sentences_of(top, 'Sri_Lanka_frogmouth', 'Description', 1)[0].split()
    name = ' '.join(words[:6]).rstrip(',.;:')

    def change(o):
        if o.get('kicker') == 'How long':
            o['kicker'] = name
            return True
        return False
    spec(top, F, change)
    approve(top, name)


def c_status_means(top):
    """S4: the five lines that say what a status means were read as they stand."""
    edit(os.path.join(top, 'build', 'page', 'sections.py'), 'for a species that is not threatened, and not close to it.', 'for a species that is safe.')


def c_pale_end(top):
    edit(os.path.join(top, 'build', 'page', 'sections.py'), 'the fainter end of a bar or a line shows', 'the paler end of a bar or a line shows')


def c_every_line(top):
    """Note 19: the line on the licences allows for a book's own words."""
    edit(os.path.join(top, 'build', 'page', 'sections.py'),
         "    False: (BOOKS_OWN_WORDS + ' The few words of Wikipedia’s quoted behind an “i”, in the map’s legend, under a food picture or as a figure '\n"
         "            'are Wikipedia’s own, under CC BY-SA 4.0. Every other line of this page is this site’s own wording of a fact. '",
         "    False: ('The few words of Wikipedia’s quoted behind an “i”, in the map’s legend, under a food picture or as a figure '\n"
         "            'are Wikipedia’s own, under CC BY-SA 4.0. Every line of this page is this site’s own wording of a fact. '")


def c_book_line_along_wikipedia(top):
    """A line that rests on a book is the page's own wording too: here it is given a sentence of the article's."""
    spec(top, W, set_key('hab3', 'say', sentences_of(top, 'Wrybill', 'Distribution_and_habitat', 1)[1]))


def c_font_list(top):
    """Note 16: the list of what the font files hold is written by the tool, never by hand. Here “ā” is claimed by hand for a Latin file."""
    path = os.path.join(top, 'build', 'page', 'sections', 'fonts', 'fonts.json')
    d = json.loads(slurp(path))
    for name, e in d['files'].items():
        if 'jost-latin-wght' in name and 'U+0101' not in e['holds']:
            e['holds'] += ', U+0101'
            spit(path, json.dumps(d, indent=1, ensure_ascii=False))
            return
    raise SystemExit('red run: the font list has no Latin file of Jost to change by hand')


FONT_TEST = 'the font test (page/test_sections_fonts.py)'

# name: (what is changed, the function, is the page made again from the spec, env, the tests that must be red | 'the generator refuses')
SP = 'Anthus spragueii'        # Sprague's Pipit: its article gives a weight in a list and in no sentence
RWB = 'Agelaius phoeniceus'    # the Red-winged Blackbird: the one page with a figure in Wikipedia's words


def c_not_found_in_a_list(top):
    def change(o):
        if o.get('id') == 'nf-weight' and o.get('stands'):
            del o['stands']
            o['none'] = 'the weight of a grown bird.'
            return True
        return False
    spec(top, SP, change)


def c_a_mean_as_a_count(top):
    def change(o):
        if isinstance(o.get('stat'), dict) and o['stat'].get('id') == 'clutch':
            o['stat'] = {'id': 'clutch', 'wd': 'P7725'}
            return True
        return False
    spec(top, SP, change)


def c_not_shown_said_as_not_found(top):
    edit(page(top, 'spragues-pipit'), '<li class="nf"><span data-label>Not shown:</span>', '<li class="nf"><span data-label>Looked for, and not found:</span>')


def c_note_into_the_line_before_it(top):
    """The first note of what was not found, joined to the line that stands before it in the sources: the map's credit."""
    edit(page(top, 'sri-lanka-frogmouth'), '</li><li class="nf"><span data-label>Looked for, and not found:</span> ', ' ')


def c_two_notes_in_one_line(top):
    """The second note joined to the first (the plant of the second reading's reader, note 20): two notes in one line."""
    path = page(top, 'sri-lanka-frogmouth')
    text = slurp(path)
    cut = '</li><li class="nf"><span data-label>Looked for, and not found:</span> '
    first = text.index(cut)
    second = text.index(cut, first + len(cut))
    spit(path, text[:second] + ' ' + text[second + len(cut):])


# ---- what the build of 6 Dec 2026 added ----
def c_kind_in_other_words(top):
    """Note 16, the reader's plant: the Pipit's note set back to “not found” under a kind named in other words."""
    def change(o):
        if o.get('id') == 'nf-weight' and o.get('stands'):
            del o['stands']
            o['what'] = 'the weight'
            o['none'] = 'the weight of a grown bird.'
            return True
        return False
    spec(top, SP, change)


def c_kind_on_no_list(top):
    def change(o):
        if o.get('id') == 'nf-weight' and o.get('stands'):
            del o['stands']
            o['what'] = 'song'
            o['none'] = 'a description of its song.'
            return True
        return False
    spec(top, SP, change)


def c_readers_kind_off_its_list(top):
    path = os.path.join(top, 'build', 'page', 'sections', 'reader-only-kinds.json')
    doc = json.loads(slurp(path))
    doc['kinds'] = {'threats': ''}
    spit(path, json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def c_land_with_no_clause(top):
    """A land the sentence names as a part (“… the southern …”), filled with no word of by which clause of the rule."""
    def change(o):
        if isinstance(o.get('word'), dict) and o['word'].get('id') == 'mapw1' and 'rule' in o:
            del o['rule']
            return True
        return False
    spec(top, SP, change)


def c_clause_that_is_none(top):
    def change(o):
        if isinstance(o.get('word'), dict) and o['word'].get('id') == 'mapw1' and 'rule' in o:
            o['rule'] = 'whole'
            return True
        return False
    spec(top, SP, change)


def c_no_status_where_there_is_one(top):
    """B5: the note “Wikidata gives no status with a reference” set in the status's place on a page whose item has one."""
    def change(o):
        if isinstance(o.get('tiles'), list) and any(isinstance(t, dict) and 'status' in t for t in o['tiles']):
            o['tiles'] = [{'no_status': {'id': 'nostatus'}} if 'status' in t else t for t in o['tiles']]
            return True
        return False
    spec(top, W, change)


def c_no_map_where_a_land_is_named(top):
    """B1: the Range without its map and the note “a land that the map can fill” not found, on a page whose article names one."""
    def change(o):
        if o.get('part') == 'range' and 'map' in o:
            for k in ('map', 'map_wikipedia', 'which', 'map_note'):
                o.pop(k, None)
            return True
        if isinstance(o.get('not_found'), list) and 'parts' in o:
            o['not_found'].append({'id': 'nf-map', 'what': 'map', 'none': 'a land that the map can fill.',
                                   'looked': 'Wikipedia, “Sri Lanka frogmouth”, the revision read: no sentence names a land of the map’s set.'})
        return False
    spec(top, F, change)


def c_landed_page_changed(top):
    """A page that has landed, made again from a spec in which two lines of one part have changed places: every line is
    the line its reader read, and page, record and generator agree. Only the bytes that landed say that it is another page."""
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json')
    sp = json.loads(slurp(path))
    tiles = next(p for p in sp['parts'] if p['part'] == 'behaviour')['tiles']
    if len(tiles) < 2 or any(sorted(t) != ['line'] for t in tiles[:2]):
        raise SystemExit('red run: the Wrybill’s Behaviour does not begin with two plain lines, as this change expects')
    tiles[0], tiles[1] = tiles[1], tiles[0]
    spit(path, json.dumps(sp, indent=1, ensure_ascii=False) + '\n')


def c_landed_page_changed_on_the_disk(top):
    edit(page(top, 'wrybill'), '</html>', '</html>\n')


def c_dots_where_no_word_follows(top):
    """Note 17: “…” set after a block where the page shows the sentence to its last word."""
    path = page(top, 'sri-lanka-frogmouth')
    text = slurp(path)
    m = re.search(r'(<span class="st q" data-fact="call">[^<]*</span>) …”', text)
    if not m:
        raise SystemExit('red run: the Frogmouth’s block is not built as this change expects')
    spit(path, text.replace(m.group(0), m.group(1) + '”', 1))


def c_sheet_row_not_on_its_page(top):
    """Note 14: the fault put back: the box of a “not shown” note leaves the label of a “not found” note on the page's list."""
    edit(os.path.join(top, 'build', 'page', 'sections.py'), 'self.relabel[READ_NOT_FOUND] = READ_NOT_SHOWN', 'self.relabel[READ_NOT_FOUND] = READ_NOT_SHOWN; self.labels.add(READ_NOT_FOUND)')


def c_picture_line_changed(top):
    """The description of the Wrybill's picture says a thing no reader of pictures was given."""
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json')
    sp = json.loads(slurp(path))
    sp['hero']['alt'] += ' A second bird stands behind it.'
    spit(path, json.dumps(sp, indent=1, ensure_ascii=False) + '\n')


def c_picture_reading_struck(top):
    """The reader's agreement with the Wrybill's picture credit turned into a “does not agree” in the list of readings."""
    path = os.path.join(top, 'build', 'page', 'pictures-read.json')
    doc = json.loads(slurp(path))
    sp = json.loads(slurp(os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json')))
    hit = [r for r in doc['readings'] if r['figure'] == sp['hero']['figure'] and r['text'] == sp['hero']['credit']]
    assert hit, 'no reading of the credit'
    for r in hit:
        r['agrees'] = False
    spit(path, json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def c_passage_not_read_twice(top):
    """A passage of the Wrybill's book that its page rests on is said, in the data file, not to have been read a second time."""
    path = os.path.join(top, 'build', 'data', W + '.json')
    doc = json.loads(slurp(path))
    spec = slurp(os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json'))
    hit = [e for e in doc['items'] if '"%s"' % e['id'] in spec]
    assert hit, 'no passage of the book in the spec'
    hit[0]['checks']['words_second_reading'] = 'not read a second time'
    spit(path, json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def c_passage_reading_left_open(top):
    """A passage of the Wrybill's book that its page rests on carries, in the data file, a difference that the second reader found and
    that nobody has looked at: what tools/build_data.py writes after tools/second_merge.py has taken in such an answer."""
    path = os.path.join(top, 'build', 'data', W + '.json')
    doc = json.loads(slurp(path))
    spec = slurp(os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json'))
    hit = [e for e in doc['items'] if '"%s"' % e['id'] in spec]
    assert hit, 'no passage of the book in the spec'
    words = hit[0]['parts'][0]['text']
    answer = {'same': False, 'differences': [{'words_have': words[:20], 'picture_has': words[:19] + '?', 'class': 'letter'}],
              'note': 'a letter that may be another', 'words': words, 'then': sections.OPEN_ANSWER}
    hit[0]['checks']['words_second_reading'] = sections.READ_TWICE + '; ' + sections.OPEN_ANSWER
    hit[0]['checks']['second_reading_found'] = [answer]
    spit(path, json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def c_second_reading_answer_open(top):
    """The answer of the second reading for one part of a passage the Wrybill's page rests on, turned in the list of answers into a
    difference that nobody has looked at (the data file and the page are not made again: the list alone says it)."""
    path = os.path.join(top, 'build', 'tools', 'in', 'second-reading', W + '.json')
    doc = json.loads(slurp(path))
    spec = slurp(os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json'))
    keys = [k for k in doc['entries'] if '"%s"' % k.rsplit('-', 1)[0] in spec]
    assert keys, 'no answer for a passage of the spec'
    a = doc['entries'][keys[0]]
    a.update(same=False, differences=[{'words_have': a['words'][:20], 'picture_has': a['words'][:19] + '?', 'class': 'letter'}], then=sections.OPEN_ANSWER)
    spit(path, json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def c_second_reading_struck(top):
    """The answer of the second reading for one part of a passage the Wrybill's page rests on, taken out of the list of answers."""
    path = os.path.join(top, 'build', 'tools', 'in', 'second-reading', W + '.json')
    doc = json.loads(slurp(path))
    spec = slurp(os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json'))
    keys = [k for k in doc['entries'] if '"%s"' % k.rsplit('-', 1)[0] in spec]
    assert keys, 'no answer for a passage of the spec'
    del doc['entries'][keys[0]]
    spit(path, json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


ROBIN, SEA_EAGLE = 'Erithacus rubecula', 'Haliaeetus pelagicus'    # two birds after the twenty: one with a book and a figure, one without a book


def c_new_birds_fill_unread(top):
    """A bird after the twenty: the readings of the places its book fills (which no reader of a first layout was given) struck from its file."""
    path = os.path.join(top, 'build', 'page', 'sections', 'readings', ROBIN + '.json')
    doc = json.loads(slurp(path))
    keep = [r for r in doc['readings'] if not (r['kind'] == 'map' and not r['rests_on'][0].startswith('wp:'))]
    assert len(keep) < len(doc['readings']), 'no reading of a place the book fills'
    doc['readings'] = keep
    spit(path, json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def c_new_birds_picture_unread(top):
    """A bird after the twenty: the file in which a reader of pictures agreed with the lines about its figure, taken away."""
    os.unlink(os.path.join(top, 'build', 'page', 'pictures-read', ROBIN + '.json'))


def c_new_birds_name_not_the_cards(top):
    """A bird after the twenty is held to its card: the name over the page written as the card does not write it."""
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', ROBIN + '.json')
    sp = json.loads(slurp(path))
    sp['name'] = 'Robin Redbreast'
    spit(path, json.dumps(sp, indent=1, ensure_ascii=False) + '\n')


def c_new_birds_note_without_its_kind(top):
    """A note of “not found” written with `kind` where `what` belongs: refused in plain words, not by a traceback."""
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', ROBIN + '.json')
    sp = json.loads(slurp(path))
    sp.setdefault('not_found', []).append({'id': 'nfw', 'kind': 'weight', 'none': 'a weight.', 'looked': 'the article, read on the day of its pinned revision'})
    spit(path, json.dumps(sp, indent=1, ensure_ascii=False) + '\n')


def c_no_book_bird_rests_on_a_passage(top):
    """A bird without a book: its first line made to rest on a passage of a book."""
    done = []

    def change(o):
        if not done and 'say' in o and isinstance(o.get('on'), list):
            o['on'] = ['habitat1']
            done.append(1)
            return True
        return False
    spec(top, SEA_EAGLE, change)


def c_no_book_bird_given_a_picture(top):
    """A bird without a book: the Robin's figure set over its page."""
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', SEA_EAGLE + '.json')
    sp = json.loads(slurp(path))
    sp['hero'] = {'figure': 'saunders1899-leaf155', 'alt': 'Two small birds among grass.', 'credit': 'From Saunders, 1899, p. 37.'}
    spit(path, json.dumps(sp, indent=1, ensure_ascii=False) + '\n')


def c_fixed_line_changed(top):
    edit(os.path.join(top, 'build', 'page', 'sections.py'), "NO_STATUS = 'Wikidata gives no status with a reference.'", "NO_STATUS = 'Wikidata gives no status.'")


def c_thin_page(top):
    """A page with less than the least a page must have: every part but the lead taken out of the Wrybill. (A thin page is
    built: no number of statements is asked of it.)"""
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json')
    sp = json.loads(slurp(path))
    sp['parts'] = sp['parts'][:1]
    spit(path, json.dumps(sp, indent=1, ensure_ascii=False) + '\n')


def c_no_range(top):
    """The Range taken out of the Wrybill: it stands on every page, as a map or as the note in its place."""
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', W + '.json')
    sp = json.loads(slurp(path))
    sp['parts'] = [p for p in sp['parts'] if p['part'] != 'range']
    spit(path, json.dumps(sp, indent=1, ensure_ascii=False) + '\n')


# ---- a part that is not written: its heading and one fixed line (the Frogmouth has no Habitat, and its page is one of
# the five that every run of these changes is given) ----
def c_line_in_other_words(top):
    edit(page(top, 'sri-lanka-frogmouth'), sections.E(sections.UNWRITTEN), 'Coming soon: this part is being written.')


def c_line_without_its_mark(top):
    edit(page(top, 'sri-lanka-frogmouth'), ' data-unwritten="habitat"', '')


def c_line_on_a_part_that_stands(top):
    edit(page(top, 'peregrine-falcon'), '<section class="part sx-part sx-food" id="food" data-top="food">',
         '<section class="part sx-part sx-food" id="food" data-top="food"><p class="sx-unwritten-line"><span data-label>%s</span></p>' % sections.E(sections.UNWRITTEN))


def c_line_taken_off(top):
    with open(page(top, 'sri-lanka-frogmouth'), encoding='utf-8') as f:
        s = f.read()
    cut = re.sub(r'<section class="[^"]*" id="habitat" data-unwritten=.*?</section>', '', s, count=1, flags=re.S)
    if cut == s:
        raise SystemExit('red run: the Frogmouth’s page shows no line in the place of its Habitat; the change cannot be made')
    spit(page(top, 'sri-lanka-frogmouth'), cut)


def c_line_changed_in_the_generator(top):
    """The generator's constant in other words, and those words put on the approved list: every page is made with them."""
    edit(os.path.join(top, 'build', 'page', 'sections.py'), "UNWRITTEN = 'Not written yet: no free source was found for this part.'",
         "UNWRITTEN = 'Not written yet: this part will be added.'")
    approve(top, 'Not written yet: this part will be added.')


def c_map_credit(top):
    edit(page(top, 'peregrine-falcon'), sections.E(sections.MAP_LINE_WITH_WIKIPEDIA), sections.E(sections.make.MAP_LINE))


def c_title_in_the_record_alone(top):
    path = os.path.join(top, 'out', 'PAGE-TEXTS.tsv')
    text = slurp(path)
    line = next(l for l in text.split('\n') if l.startswith('sections/wrybill.html\tname\t'))
    cols = line.split('\t')
    cols[3] += ' indeed'
    spit(path, text.replace(line, '\t'.join(cols), 1))


def c_block_a_whole_sentence(top):
    whole = sentences_of(top, 'Sri_Lanka_frogmouth', 'Behaviour', 1)[7]

    def change(o):
        if isinstance(o.get('wp'), dict) and o['wp'].get('id') == 'call':
            o['wp']['from'], o['wp']['to'] = whole, ' '.join(whole.split()[-3:])
            return True
        return False
    spec(top, F, change)


def c_wikipedias_words_unmarked(top):
    edit(page(top, 'red-winged-blackbird'), '<p class="whose" data-label>%s</p>' % sections.E(sections.WIKIPEDIAS_WORDS), '')


# ---- a line of a data set (dataset/): the faults of its own red run that concern a page, each made on the Peregrine's page ----
THE_DATA_SETS_LINES = 'test_every_line_of_a_data_set_is_made_of_the_pinned_cells_by_a_pattern_that_was_read'
DS_TILE = {'line': {'id': 'anage-clutches', 'ds': 'clutches'}, 'more': {'id': 'anage-maturity', 'ds': 'maturity'}}


def ds_read(top):
    """Every pattern of the copy's rule gets a reader's “yes” on the words it has, in the copy's own file of readings."""
    tool = os.path.join(top, 'build', 'dataset', 'anage_read.py')
    with open(os.path.join(top, 'build', 'dataset', 'anage-patterns-read.json'), encoding='utf-8') as f:
        names = [p['pattern'] for p in json.load(f)['patterns']]
    for name in names:
        r = subprocess.run([sys.executable, '-I', '-B', tool, 'take', name, 'yes', '--reason', 'read in a copy, for the red run', '--round', '1'],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
        if r.returncode != 0:
            raise SystemExit('red run: the copy’s pattern “%s” could not be marked as read: %s' % (name, r.stdout.strip()[-200:]))


def ds_unread(top):
    """No pattern of the copy's rule has a reader's answer: every verdict in the copy's own file of readings is taken
    back. (The build holds the answers its patterns were given; a change that wants them unread must say so.)"""
    path = os.path.join(top, 'build', 'dataset', 'anage-patterns-read.json')
    held = json.loads(slurp(path))
    if not any(p.get('verdict') == 'true' for p in held['patterns']):
        raise SystemExit('red run: no pattern of the copy is read; the change cannot be made')
    for p in held['patterns']:
        p['verdict'] = 'not read yet'
    spit(path, json.dumps(held, indent=1, ensure_ascii=False) + '\n')


def ds_lines(top, read=True, build=True):
    """The Peregrine's Nesting asks for two lines of the data set, the way a writer would: a tile with the clutches of a
    year and, under it, the age of maturity. Their patterns are read in the copy; page and record are made again."""
    def change(o):
        if o.get('part') == 'nesting' and 'tiles' in o:
            o['tiles'].insert(next(i for i, t in enumerate(o['tiles']) if 'card' in t), json.loads(json.dumps(DS_TILE)))
            return True
        return False
    spec(top, P, change)
    if read:
        ds_read(top)
    else:
        ds_unread(top)
    if build:
        code, out = run(top, 'sections.py')
        if code != 0:
            raise SystemExit('red run: the copy’s page with two lines of the data set is not built: %s' % out.strip().split('\n')[-1])


def ds_record(top, fid, change):
    """The lines of one statement in the copy's record (FACTS.tsv), each changed as text."""
    path = os.path.join(top, 'out', 'FACTS.tsv')
    lines = slurp(path).split('\n')
    hit = [i for i, line in enumerate(lines) if '\t%s\tds\t' % fid in line]
    if not hit or any(change(lines[i]) == lines[i] for i in hit):
        raise SystemExit('red run: the copy’s record has no line of %s for this change' % fid)
    for i in hit:
        lines[i] = change(lines[i])
    spit(path, '\n'.join(lines))


def c_ds_lines_alone(top):
    ds_lines(top, build=False)


def c_ds_pattern_not_read(top):
    ds_lines(top, read=False, build=False)


def c_ds_recorded_cell(top):
    ds_lines(top)
    ds_record(top, 'anage-clutches', lambda line: re.sub(r'(Litters/Clutches per year: )([0-9]+)', lambda m: m.group(1) + str(int(m.group(2)) + 1), line, 1))


def c_ds_another_birds_key(top):
    def change(line):
        key = re.search(r'\tds:anage:[^:\t]+:([0-9]+):', line).group(1)
        other = '%0*d' % (len(key), int(key) + 1)
        return line.replace(':%s:' % key, ':%s:' % other).replace('entry %s' % key, 'entry %s' % other)
    ds_lines(top)
    ds_record(top, 'anage-clutches', change)


def c_ds_pin_of_another_build(top):
    ds_lines(top, build=False)
    path = os.path.join(top, 'build', 'dataset', 'anage.pin.json')
    pin = json.loads(slurp(path))
    pin['release']['build'] = str(int(pin['release']['build']) - 1)
    spit(path, json.dumps(pin, indent=1, ensure_ascii=False) + '\n')


def c_ds_word_of_a_pattern(top):
    ds_lines(top, build=False)                     # read first, on the words the pattern had; then the word changes
    edit(os.path.join(top, 'build', 'dataset', 'anage_rule.py'), "'clutches': 'AnAge lists {figure} {unit} a year.'", "'clutches': 'AnAge gives {figure} {unit} a year.'")


def c_ds_line_not_its_patterns(top):
    was = []

    def change(line):
        cells = line.split('\t')
        was.append(cells[5])
        return '\t'.join(cells[:5] + [cells[5].replace(' lists ', ' lists about ', 1)] + cells[6:])
    ds_lines(top)
    ds_record(top, 'anage-clutches', change)
    edit(page(top, 'peregrine-falcon'), sections.E(was[0]), sections.E(was[0].replace(' lists ', ' lists about ', 1)), -1)


def c_ds_line_beside_the_pages_figure(top):
    def change(o):
        if o.get('line', {}).get('id') == 'bigger' and 'more' not in o:
            o['more'] = {'id': 'anage-weight', 'ds': 'weight'}
            return True
        return False
    spec(top, P, change)
    ds_read(top)


def c_ds_line_with_words(top):
    def change(o):
        if o.get('id') == 'anage-clutches':
            o['say'] = 'It lays once a year.'
            return True
        return False
    ds_lines(top, build=False)
    spec(top, P, change)


OF_THE_DATA_SET = (c_ds_lines_alone, c_ds_pattern_not_read, c_ds_recorded_cell, c_ds_another_birds_key, c_ds_pin_of_another_build, c_ds_word_of_a_pattern,
                   c_ds_line_not_its_patterns, c_ds_line_beside_the_pages_figure, c_ds_line_with_words)
# a change that must leave a test green: the lines alone, their patterns read, are held by the test of the data set's lines
STAYS_GREEN = {c_ds_lines_alone: [THE_DATA_SETS_LINES]}

# a change that needs a page the usual copies do not hold is run only on a build that has it
NEEDS = {c_wikipedias_words_unmarked: RWB, c_new_birds_fill_unread: ROBIN, c_new_birds_picture_unread: ROBIN, c_new_birds_name_not_the_cards: ROBIN,
         c_new_birds_note_without_its_kind: ROBIN,
         c_no_book_bird_rests_on_a_passage: SEA_EAGLE, c_no_book_bird_given_a_picture: SEA_EAGLE}
NEEDS.update({c: P for c in OF_THE_DATA_SET})

CHANGES = [
    ('a fetched file: one word of the pinned Wikipedia article of the Wrybill', c_fetched_article, False, None,
     ['test_the_pinned_files_are_the_listed_files', 'test_every_line_on_wikipedia_stands_in_the_pinned_revision']),
    ('a fetched file: the status in the pinned entity data of the Peregrine Falcon', c_fetched_entity, False, None,
     ['test_the_pinned_files_are_the_listed_files']),
    ('a line: three words of a sentence in the Peregrine’s page', c_page_line, False, None,
     ['test_each_page_is_what_the_generator_makes_today', 'test_every_statement_has_its_line_and_every_line_its_statement']),
    ('a line: one word of a sentence in the Peregrine’s spec, the page and the record made again from it', c_spec_line, True, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    # the next three were answered by a test alone when the three pages were built; the generator now holds a figure against its
    # sentence itself (its numbers, its unit, its hedge) and refuses to build; the test still holds the same on what was built
    ('a figure in the spec (184 to 194), page and record made again', c_figure, True, None, 'the generator refuses'),
    ('the same figure with the words it is said to stand in changed as well, page and record made again', c_figure_and_its_words, True, None, 'the generator refuses'),
    ('a hedge dropped (“about” of the Wrybill’s 12–26°), page and record made again', c_hedge, True, None, 'the generator refuses'),
    ('the figure changed (184 to 194) with the generator’s own check of figures switched off, made again', c_figure_unheld, True, None,
     ['test_a_figure_stands_in_its_sentence_with_its_unit_and_its_hedge', 'test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('the hedge dropped with the generator’s own check of figures switched off, made again', c_hedge_unheld, True, None,
     ['test_a_figure_stands_in_its_sentence_with_its_unit_and_its_hedge']),
    ('Wikipedia’s sentence set as a line of ours (the Frogmouth’s threat), made again', c_wikipedias_sentence, True, None, 'the generator refuses'),
    ('the same, with the generator told to let it pass', c_wikipedias_sentence, True, {'SECTIONS_LET_CLOSE': '1'},
     ['test_no_plain_line_is_close_to_wikipedias_words', 'test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('the licence mark taken off the block of Wikipedia’s words in the Frogmouth’s page', c_mark_off, False, None,
     ['test_wikipedias_own_words_stand_in_a_block_that_carries_the_licence', 'test_each_page_is_what_the_generator_makes_today']),
    ('a line of the record: one digit of the SHA-256 of a sentence in FACTS.tsv', c_record_row, False, None,
     ['test_the_record_is_what_the_generator_makes_today', 'test_every_line_on_wikipedia_stands_in_the_pinned_revision']),
    ('S9: a sentence of Wikipedia’s written into a row of FACTS.tsv, as the record of the three kept it', c_record_sentence, False, None,
     ['test_no_file_of_the_record_holds_a_sentence_of_wikipedias', 'test_every_line_on_wikipedia_stands_in_the_pinned_revision',
      'test_the_record_is_what_the_generator_makes_today']),
    ('S9: a reader’s note in the record of the readings that quotes Wikipedia’s sentence whole', c_reading_keeps_the_sentence, False, None,
     ['test_the_readings_keep_the_hash_and_not_the_grounds', 'test_no_file_of_the_record_holds_a_sentence_of_wikipedias']),
    ('S9: a reading that keeps the grounds it was read against', c_reading_keeps_the_grounds, False, None,
     ['test_the_readings_keep_the_hash_and_not_the_grounds']),
    ('S9: a sentence of Wikipedia’s quoted in a note of the Wrybill’s spec (doubts), made again', c_spec_note_holds_a_sentence, True, None,
     ['test_the_notes_of_a_spec_hold_no_row_of_wikipedias_words', 'test_no_file_of_the_record_holds_a_sentence_of_wikipedias']),
    ('S1: the mark “Wikipedia” taken off the place “New Zealand” in the legend of the Peregrine’s page', c_map_mark_off, False, None,
     ['test_a_place_that_rests_on_wikipedia_is_marked_read_and_drawn', 'test_each_page_is_what_the_generator_makes_today']),
    ('S1: the rule that leaves New Zealand plain taken out of the map in the Peregrine’s page (“not here” painted like the world)', c_map_not_here_painted, False, None,
     ['test_a_place_that_rests_on_wikipedia_is_marked_read_and_drawn', 'test_each_page_is_what_the_generator_makes_today']),
    ('S1: a land’s name that the sentence does not have (“Tasmania”) given for the Peregrine’s “not here”, made again', c_map_name_not_in_the_sentence, True, None,
     'the generator refuses'),
    ('S1: the sentence’s “New Zealand” set on another land’s area (Australia), made again', c_map_another_land, True, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('S1: a sentence of Wikipedia’s made to fill a land the book already fills the same way (Canterbury, breeds), made again', c_map_over_the_books, True, None,
     'the generator refuses'),
    ('S1: the second reader’s “true” on the place of the Peregrine’s map turned to “doubt”', c_map_reading, False, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('S3: what the Red Junglefowl’s page says of Wikipedia’s other status changed to a false one (“endangered”), made again', c_status_also_false, True, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('S3: the other status no longer shown beside Wikidata’s on the Red Junglefowl’s page, made again', c_status_also_off, True, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('S3: the Wrybill’s spec no longer names the sentences of the article that speak of its status, made again', c_status_read_off, True, None, 'the generator refuses'),
    ('S3: Canada’s own listing of the Peregrine taken from beside the status and named nowhere (a sentence the first pattern let through), made again',
     c_canadas_listing_off, True, None, 'the generator refuses'),
    ('the button “All cards” back in the top bar of the Wrybill’s page', c_top_bar, False, None,
     ['test_the_top_bar_is_only_the_cross', 'test_each_page_is_what_the_generator_makes_today']),
    ('note 17: six words of a sentence of Wikipedia’s as the name over a figure of the Frogmouth, put on the approved list, made again', c_close_name, True, None,
     'the generator refuses'),
    ('the same, with the generator told to let it pass', c_close_name, True, {'SECTIONS_LET_CLOSE': '1'},
     ['test_no_title_and_no_name_is_close_to_wikipedias_words', 'test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('S4: one of the five lines that say what a status means changed in the generator, pages made again', c_status_means, True, None,
     ['test_what_a_status_means_was_read_as_it_stands']),
    ('note 18: the word for the fainter end of a bar changed back to “paler” in the generator, pages made again', c_pale_end, True, None,
     ['test_the_fixed_lines_say_what_holds_in_both_themes']),
    ('note 19: the line “Every line of this page is this site’s own wording” back in the generator, pages made again', c_every_line, True, None,
     ['test_the_fixed_lines_say_what_holds_in_both_themes']),
    ('a line of the Wrybill that rests on a book given a sentence of the article’s, made again', c_book_line_along_wikipedia, True, None, 'the generator refuses'),
    ('note 16: “ā” claimed by hand for a Latin font file in the list of what the font files hold', c_font_list, False, None, FONT_TEST),
    ('a statement of Wikidata’s that names no source shown on the Peregrine’s page (“endemic to: Indonesia”)', c_unreferenced, True, None, 'the generator refuses'),
    ('a figure of Wikidata’s whose own source is the Handbook of the Birds of the World, shown in a box of the Wrybill’s page', c_handbook, True, None,
     'the generator refuses'),
    ('a second reader’s “true” turned to “doubt”', c_reading, False, None, ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('a link to a host that is not listed, in the Wrybill’s page', c_link, False, None,
     ['test_links_go_only_to_the_listed_hosts', 'test_each_page_is_what_the_generator_makes_today']),
    ('a fixed label of the build changed in the generator to words that are not on the approved list (“The item itself”), made again', c_label, True, None,
     ['test_every_label_is_approved']),
    ('a stroke on the land’s areas in the base (a border drawn), pages made again', c_stroke, True, None,
     ['test_the_map_is_drawn_on_the_base_without_borders']),
    ('the map rule made to stroke the land’s areas, as the base with borders did; pages made again', c_old_rule, True, None, 'the generator refuses'),
    ('a part with five tiles', c_five_tiles, True, None, 'the generator refuses'),
    ('a note that says the weight was “not found” where the pinned article gives it in a list (Sprague’s Pipit), made again', c_not_found_in_a_list, True, None,
     'the generator refuses'),
    ('Wikidata’s “litter size” of Sprague’s Pipit, a number with a fraction, set as its figure “Eggs in a clutch”, made again', c_a_mean_as_a_count, True, None,
     'the generator refuses'),
    ('“Not shown:” changed to “Looked for, and not found:” in the Pipit’s page, where the article has the weight in a list', c_not_shown_said_as_not_found, False, None,
     ['test_a_note_of_what_was_not_found_is_held_against_the_whole_article', 'test_each_page_is_what_the_generator_makes_today']),
    ('the Frogmouth’s first note of what was not found run into the line before it, the map’s credit', c_note_into_the_line_before_it, False, None,
     ['test_a_note_of_what_was_not_found_is_held_against_the_whole_article']),
    ('two notes of what was not found run into one line of the Frogmouth’s page (the second joined to the first)', c_two_notes_in_one_line, False, None,
     ['test_a_note_of_what_was_not_found_is_held_against_the_whole_article', 'test_each_page_is_what_the_generator_makes_today']),
    ('the credit of the Peregrine’s map set back to “from the books’ words”, though a sentence of Wikipedia’s leaves New Zealand plain', c_map_credit, False, None,
     ['test_the_maps_credit_says_whose_words_the_map_is_drawn_from']),
    ('a title of the Wrybill’s page changed in PAGE-TEXTS.tsv alone', c_title_in_the_record_alone, False, None,
     ['test_every_title_and_name_of_a_page_has_its_row']),
    ('the Frogmouth’s block of Wikipedia’s words made the whole of its sentence, made again', c_block_a_whole_sentence, True, None, 'the generator refuses'),
    ('the line “Wikipedia’s words.” taken from under the figure that Wikipedia writes in words (the Red-winged Blackbird’s clutch)', c_wikipedias_words_unmarked, False, None,
     ['test_wikipedias_words_as_a_figure_carry_their_mark', 'test_each_page_is_what_the_generator_makes_today']),
    ('a path of a machine in a line of the Wrybill’s page', c_path, False, None,
     ['test_no_word_of_the_workshop_on_a_page_or_in_the_record', 'test_each_page_is_what_the_generator_makes_today']),
    ('a picture a reader said does not fit, set under its word (the sparrow under “songbirds”), made again', c_picture, True, None, 'the generator refuses'),
    ('another picture set under a word in the Peregrine’s page (a chicken under “waterfowl”)', c_picture_in_the_page, False, None,
     ['test_every_picture_was_held_against_its_word_by_a_reader', 'test_each_page_is_what_the_generator_makes_today']),
    ('the sentence that the map draws no borders moved, in the Peregrine’s page, from the box “About this map” into the box of the line under the legend',
     c_borders_sentence_in_another_box, False, None, ['test_the_map_is_drawn_on_the_base_without_borders', 'test_each_page_is_what_the_generator_makes_today']),
    ('make.py made to leave that sentence out of the box “About this map”; pages made again', c_borders_sentence_not_written, True, None, 'the generator refuses'),
    ('a sentence of Wikipedia’s set whole into a box of the Frogmouth’s page', c_sentence_in_a_box, False, None,
     ['test_no_sentence_of_wikipedias_stands_whole_outside_a_marked_block', 'test_each_page_is_what_the_generator_makes_today']),
    ('the generator made to show Wikipedia’s sentence in the box behind an “i” again, not its place; pages made again', c_generator_shows_sentences, True, None,
     ['test_no_sentence_of_wikipedias_stands_whole_outside_a_marked_block', 'test_no_paragraph_of_wikipedias_stands_whole_on_a_page',
      'test_a_box_names_the_place_of_wikipedias_sentence_and_links_it', 'test_no_text_of_a_box_follows_wikipedias_words', 'test_the_words_of_wikipedias_on_a_page_are_few']),
    ('a whole paragraph of Wikipedia’s (four sentences) set into the marked block of the Frogmouth’s page', c_paragraph_in_the_block, False, None,
     ['test_no_paragraph_of_wikipedias_stands_whole_on_a_page', 'test_the_words_of_wikipedias_on_a_page_are_few', 'test_each_page_is_what_the_generator_makes_today']),
    ('the two font files that hold “ā” taken out of the Wrybill’s page', c_fonts_off, False, None,
     ['test_every_character_is_held_by_a_font_the_page_carries', 'test_each_page_is_what_the_generator_makes_today']),
    ('a letter the page’s own font files do not hold (“ę”) in a line of the Peregrine’s page', c_letter_in_the_page, False, None,
     ['test_every_character_is_held_by_a_font_the_page_carries', 'test_each_page_is_what_the_generator_makes_today']),
    ('a character no font of the build holds (“隼”) in a line of the Peregrine’s spec, made again', c_letter_no_font_holds, True, None, 'the generator refuses'),
    ('the name over the block of Wikipedia’s words changed to a false one (“The call of the male, …”) and put on the approved list, made again', c_lead_in, True, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('the line under the Frogmouth’s map taken out of the spec, made again', c_map_note_off, True, None, 'the generator refuses'),
    ('the line under the Frogmouth’s map changed to a false one and put on the approved list, made again', c_map_note_changed, True, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('a figure quoted with thirteen words of its sentence (the Peregrine’s 184 km/h), made again', c_long_quote, True, None, 'the generator refuses'),
    # what the build of 6 Dec 2026 added
    ('the Pipit’s note of the weight set back to “not found” under a kind named in other words (“the weight”), made again', c_kind_in_other_words, True, None,
     'the generator refuses'),
    ('a note of a kind that is on neither list (“song”) in the Pipit’s spec, made again', c_kind_on_no_list, True, None, 'the generator refuses'),
    ('the reason of the kind “threats” struck from the list of the reader’s kinds', c_readers_kind_off_its_list, False, None,
     ['test_the_kind_of_a_note_is_one_the_generator_or_the_reader_holds']),
    ('a land named as a part in its sentence, filled on the Pipit’s map with no word of by which clause, made again', c_land_with_no_clause, True, None,
     'the generator refuses'),
    ('a place of the Pipit’s map filled by a clause that is none (“whole”), made again', c_clause_that_is_none, True, None, 'the generator refuses'),
    ('“Wikidata gives no status with a reference” set in the status’s place on the Wrybill’s page, whose item has one, made again', c_no_status_where_there_is_one, True, None,
     'the generator refuses'),
    ('the Frogmouth’s Range without its map and a note that no land of the map’s set was found, though the article names Sri Lanka, made again',
     c_no_map_where_a_land_is_named, True, None, 'the generator refuses'),
    ('the Wrybill’s page cut down to its lead, less than the least a page must have, made again', c_thin_page, True, None, 'the generator refuses'),
    ('the Range taken out of the Wrybill’s spec, made again', c_no_range, True, None, 'the generator refuses'),
    # what the build of 9 Dec 2026 added: a part that is not written shows its heading and one fixed line
    ('the fixed line of the Frogmouth’s Habitat, which is not written, in other words on the page (“Coming soon: …”)', c_line_in_other_words, False, None,
     ['test_a_part_that_is_not_written_says_so_in_the_one_fixed_line', 'test_each_page_is_what_the_generator_makes_today']),
    ('the mark of a part that is not written taken off the Frogmouth’s Habitat', c_line_without_its_mark, False, None,
     ['test_a_part_that_is_not_written_says_so_in_the_one_fixed_line', 'test_the_parts_keep_one_order_and_are_short']),
    ('the fixed line set into the Peregrine’s Food, a part that stands', c_line_on_a_part_that_stands, False, None,
     ['test_a_part_that_is_not_written_says_so_in_the_one_fixed_line']),
    ('the line taken off the Frogmouth’s page, which has no Habitat: nothing stands in the part’s place', c_line_taken_off, False, None,
     ['test_a_part_that_is_not_written_says_so_in_the_one_fixed_line', 'test_a_landed_page_is_the_bytes_that_landed']),
    ('the fixed line in other words in the generator and on the approved list (“… this part will be added.”), made again', c_line_changed_in_the_generator, True, None,
     ['test_a_part_that_is_not_written_says_so_in_the_one_fixed_line']),
    ('a page that has landed (the Wrybill’s) made again with two lines of its Behaviour in the other order: page, record and generator agree', c_landed_page_changed, True, None,
     ['test_a_landed_page_is_the_bytes_that_landed']),
    ('a line feed added at the end of a landed page on the disk', c_landed_page_changed_on_the_disk, False, None,
     ['test_a_landed_page_is_the_bytes_that_landed', 'test_each_page_is_what_the_generator_makes_today']),
    ('the “…” after the Frogmouth’s block taken off, though words of its sentence follow', c_dots_where_no_word_follows, False, None,
     ['test_a_block_ends_with_dots_only_where_words_of_the_sentence_follow']),
    ('the fault of note 14 put back into the generator: a label on the Pipit’s list that its page does not show', c_sheet_row_not_on_its_page, False, None,
     ['test_every_row_of_the_sheet_for_translation_stands_on_its_page']),
    ('a fixed line of the generator changed and not read again (“Wikidata gives no status.”)', c_fixed_line_changed, False, None,
     ['test_the_fixed_lines_of_this_build_are_the_ones_a_reader_read']),
    ('a sentence added to the description of the Wrybill’s picture that no reader of pictures was given, made again', c_picture_line_changed, True, None,
     'the generator refuses'),
    ('the reader’s agreement with the credit of the Wrybill’s picture struck from the list of readings', c_picture_reading_struck, False, None,
     ['test_every_line_about_a_page_picture_was_held_against_the_picture']),
    ('a passage of the Wrybill’s book said in its data file not to have been read a second time against its picture, made again', c_passage_not_read_twice, True, None,
     'the generator refuses'),
    ('a passage of the Wrybill’s book that carries in its data file a difference of the second reading that nobody has looked at, made again', c_passage_reading_left_open, True, None,
     'the generator refuses'),
    ('the answer of the second reading for a passage of the Wrybill’s book taken out of the list of answers', c_second_reading_struck, False, None,
     ['test_every_passage_of_a_book_was_read_a_second_time_against_its_picture']),
    ('the answer of the second reading for a passage of the Wrybill’s book turned into a difference that nobody has looked at, in the list of answers', c_second_reading_answer_open, False, None,
     ['test_no_difference_that_a_second_reading_found_is_left_open']),
    # on a build that holds two birds after the twenty (the European Robin, the Pacific Sea-Eagle); left out where it does not
    ('new bird: the readings of the places the Robin’s book fills struck from its file', c_new_birds_fill_unread, False, None,
     ['test_every_line_of_ours_was_read_true_as_it_stands_today']),
    ('new bird: the reader’s agreement with the lines about the Robin’s figure taken away, made again', c_new_birds_picture_unread, True, None, 'the generator refuses'),
    ('new bird: the Robin’s name over the page written as its card does not write it, made again', c_new_birds_name_not_the_cards, True, None, 'the generator refuses'),
    ('new bird: a note of “not found” in the Robin’s spec written with “kind” where “what” belongs, made again', c_new_birds_note_without_its_kind, True, None, 'the generator refuses'),
    ('new bird without a book: the Sea-Eagle’s first line made to rest on a passage of a book, made again', c_no_book_bird_rests_on_a_passage, True, None, 'the generator refuses'),
    ('new bird without a book: the Robin’s figure set over the Sea-Eagle’s page, made again', c_no_book_bird_given_a_picture, True, None, 'the generator refuses'),
    # the lines of a data set (dataset/), on the Peregrine's page; they need ANAGE_ARCHIVE
    ('data set: two lines of AnAge asked for in the Peregrine’s Nesting, their patterns read, made again: a landed page that changed, and the test of such lines holds it',
     c_ds_lines_alone, True, None, ['test_a_landed_page_is_the_bytes_that_landed']),
    ('data set: the same two lines, and no reader has read their patterns, made again', c_ds_pattern_not_read, True, None, [THE_DATA_SETS_LINES]),
    ('data set: a cell changed in the record of the Peregrine’s line on its clutches', c_ds_recorded_cell, False, None, [THE_DATA_SETS_LINES]),
    ('data set: the record of the Peregrine’s line names the key of another row', c_ds_another_birds_key, False, None, [THE_DATA_SETS_LINES]),
    ('data set: the pin names the build before, made again', c_ds_pin_of_another_build, True, None, 'the generator refuses'),
    ('data set: a word of a pattern changed after it was read (“gives” for “lists”), made again', c_ds_word_of_a_pattern, True, None, [THE_DATA_SETS_LINES]),
    ('data set: the page and the record show a line that is not its pattern’s (“lists about 1 clutch”)', c_ds_line_not_its_patterns, False, None, [THE_DATA_SETS_LINES]),
    ('data set: AnAge’s weight asked for on the Peregrine’s page, which has a weight, made again', c_ds_line_beside_the_pages_figure, True, None, 'the generator refuses'),
    ('data set: a line of AnAge that carries words of the writer’s, made again', c_ds_line_with_words, True, None, 'the generator refuses'),
]


def red_tests(output):
    return sorted(set(re.findall(r'^(?:FAIL|ERROR): (test_\w+)', output, re.M)))


def main():
    record, only = sys.argv[1], sys.argv[2:]
    lines, answered, total = [], 0, 0
    base = os.environ.get('SECTIONS_ONLY', '')
    if (any(c in OF_THE_DATA_SET and (not only or any(o in what for o in only)) and not (base and NEEDS[c] not in base) for what, c, _, _, _ in CHANGES)
            and not os.path.isfile(os.environ.get('ANAGE_ARCHIVE') or '')):
        raise SystemExit('red run: the changes in the lines of a data set need its pinned archive, which lies in no folder of the build. '
                         'Set ANAGE_ARCHIVE to its place (dataset/README.md), or name the changes to run')
    for what, change, again, more, want in CHANGES:
        if only and not any(o in what for o in only):
            continue
        if base and NEEDS.get(change) and NEEDS[change] not in base:      # its page is not in this build: run on a build that has it
            continue
        total += 1
        top = copy()
        try:
            change(top)
            refused = broke = ''
            if again:
                code, out = run(top, 'sections.py', more)
                if code != 0:
                    refused = out.strip().split('\n')[-1]
                    if 'Traceback (most recent call last)' in out:      # a generator that breaks has not refused in plain words
                        broke = refused
            if want == FONT_TEST:
                r = subprocess.run(['uv', 'run', '--offline', '--no-project', '--python', '3.12', '--with', 'fonttools==4.69.1', '--with', 'brotli==1.2.1', 'python', '-I',
                                    os.path.join(top, 'build', 'page', 'test_sections_fonts.py')], env=env_of(top, more), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                   universal_newlines=True)
                red = red_tests(r.stdout)
                ok = r.returncode != 0 and 'test_the_list_is_what_the_font_files_give' in red
                lines.append('%s  %s\n         red in %s: %s' % ('RED    ' if ok else 'NOT RED', what, FONT_TEST, ', '.join(red) or 'nothing'))
            elif want == 'the generator refuses':
                ok = bool(refused) and not broke
                lines.append('%s  %s\n         the generator: %s' % ('RED    ' if ok else 'NOT RED', what,
                                                                    ('ended in a traceback, not in plain words: ' + broke) if broke else refused or 'built the page'))
            else:
                if refused:
                    ok = False
                    lines.append('NOT RED  %s\n         the generator refused before the checker could run: %s' % (what, refused))
                else:
                    code, out = run(top, 'test_sections.py', more)
                    red = red_tests(out)
                    ok = code != 0 and all(t in red for t in want) and not any(t in red for t in STAYS_GREEN.get(change, ()))
                    lines.append('%s  %s\n         red: %s%s' % ('RED    ' if ok else 'NOT RED', what, ', '.join(red) or 'nothing',
                                                                ('' if ok else '\n         wanted: ' + ', '.join(want))))
                    if STAYS_GREEN.get(change) and not ok:
                        lines[-1] += '\n         and green: ' + ', '.join(STAYS_GREEN[change])
            answered += ok
        finally:
            shutil.rmtree(top, ignore_errors=True)
        print(lines[-1], flush=True)
    top = copy()
    try:
        code, out = run(top, 'test_sections.py')
        green = code == 0
        tail = out.strip().split('\n')[-3:]
    finally:
        shutil.rmtree(top, ignore_errors=True)
    lines.append('%s  an unchanged copy\n         %s' % ('GREEN  ' if green else 'NOT GREEN', ' | '.join(t for t in tail if t.strip())))
    print(lines[-1], flush=True)
    summary = '%d of %d changes answered; the unchanged copy is %s' % (answered, total, 'green' if green else 'NOT GREEN')
    with open(record, 'w', encoding='utf-8') as f:
        f.write('The checker of the pages in sections on changed copies (page/red_run_sections.py)\n\n' + '\n'.join(lines) + '\n\n' + summary + '\n')
    print(summary)
    sys.exit(0 if answered == total and green else 1)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    main()
