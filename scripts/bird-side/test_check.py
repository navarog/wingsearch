#!/usr/bin/env python3
"""test_check.py: plants one fault after the other in the bird pages, in memory, and requires check.py to name each.

    python3 -I scripts/bird-side/test_check.py            every fault; exit 1 when one is not found
    python3 -I scripts/bird-side/test_check.py --list     the faults, without running them

A fault is a change to one or two files of the repository that take-in.py wrote, made in memory (pieces.Repo): no
file on the disk is changed. Every such change is found by the hash of its file, which is the first thing check.py
looks at; that is not what is tested here. Each fault names the kind of finding that must name it beside the hash:
a statement without a line, a line without a statement, a text outside every mark, a reading that is not of the
present words, a line that does not stand in its source, a map that is not the rule's drawing, markup that could
run something. So a fault that take-in.py itself brought in, from a hand-over that had it, is found too.

A finding of the right kind is not enough where the fault has a place of its own. The check is run on the fault's
bird alone, and a fault that changes one statement, one text or one file also says which (the third thing a fault
gives back: the statement's name in the record, the planted words, the file): only a finding of its kind that names
that place counts, so a check that named the right kind of thing at another statement would not pass here. A fault
whose finding is about the whole page (a map that is not the rule's drawing) is known by its kind on its bird. The
test tries its own measure once: the first fault, asked for at another statement of the same page, must not count.

The faults are planted where the pages have the thing they change, looked up when the test runs: none names a
bird, so a newer hand-over is tested by the same list. A fault that cannot be planted on any page fails.

`npm run test:data` runs this (test/bird-side.test.mjs). Standard library only. No request.
"""
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import check  # noqa: E402
import pieces  # noqa: E402

REPO = pieces.Repo()
MANIFEST = REPO.json(pieces.MANIFEST)
BIRDS = MANIFEST['birds']
NAME = {slug: MANIFEST['pages'][slug]['bird'] for slug in BIRDS}


class CannotPlant(Exception):
    pass


def app(slug):
    return '%s/%s.json' % (pieces.APP_DATA, slug)


def facts(slug):
    return '%s/facts/%s.tsv' % (pieces.RECORD, slug)


def texts(slug):
    return '%s/texts/%s.tsv' % (pieces.RECORD, slug)


def doc(slug):
    return REPO.json(app(slug))


def as_file(d):
    return json.dumps(d, ensure_ascii=False, indent=1) + '\n'


def rows(rel):
    lines = REPO.text(rel).split('\n')
    head = lines[0].split('\t')
    return head, [dict(zip(head, line.split('\t'))) for line in lines[1:] if line]


def as_tsv(head, rows_):
    return ''.join('\t'.join(r[c] for c in head) + '\n' for r in [dict(zip(head, head))] + rows_)


def on_page(part, row):
    """The statement of a row as it stands in the part, or None when it does not stand there once and plainly."""
    for quote in (True, False):
        piece = 'data-fact="%s">%s</span>' % (row['fact'], html.escape(row['shown'], quote=quote))
        if part.count(piece) == 1:
            return piece
    return None


def later(slug):
    """A bird after the first twenty: it has no page in the first layout, and the build reads its data file alone."""
    return not REPO.has('%s/%s.json' % (check.SPECS_FIRST, NAME[slug]))


def a_row(pick, birds=None):
    """(slug, the row, its statement in the part) of the first statement that fits and stands plainly on its page."""
    for slug in BIRDS if birds is None else birds:
        head, all_rows = rows(facts(slug))
        part = doc(slug)['part']
        for r in all_rows:
            if pick(r) and sum(1 for x in all_rows if x['fact'] == r['fact']) == 1:
                piece = on_page(part, r)
                if piece:
                    return slug, r, piece
    raise CannotPlant('no page has such a statement')


def changed_doc(slug, key, old, new, count=1):
    d = doc(slug)
    if d[key].count(old) < 1 or (count and d[key].count(old) != count):
        raise CannotPlant('“%s” does not stand %s in the %s of %s' % (old[:50], 'once' if count == 1 else '%d times' % count, key, slug))
    d[key] = d[key].replace(old, new)
    return {app(slug): as_file(d)}


def changed_row(slug, fact, change, rel=None):
    head, all_rows = rows(rel or facts(slug))
    hit = [r for r in all_rows if r['fact'] == fact]
    if not hit:
        raise CannotPlant('no line %s' % fact)
    for r in hit:
        change(r)
    return {rel or facts(slug): as_tsv(head, all_rows)}


def both(slug, row, piece, new_shown):
    """A statement changed on the page and in the record alike."""
    out = changed_doc(slug, 'part', piece, piece.replace('>%s</span>' % piece.split('>', 1)[1][:-len('</span>')], '>%s</span>' % html.escape(new_shown)))
    out.update(changed_row(slug, row['fact'], lambda r: r.update(shown=new_shown)))
    return out


def other_word(text):
    words = text.split(' ')
    at = max(range(len(words)), key=lambda i: len(words[i]))
    words[at] = 'otherwise'
    return ' '.join(words)


def reading_changed(slug, pick, change):
    """The readings of a bird that fit, changed, in whichever file of the readings holds them."""
    out = {}
    for rel in (check.READINGS, '%s/%s.json' % (check.READINGS_FOLDER, NAME[slug])):
        if not REPO.has(rel):
            continue
        data = REPO.json(rel)
        hit = [x for x in data['readings'] if x['bird'] == NAME[slug] and x['verdict'] == 'true' and pick(x)]
        for x in hit:
            change(x)
        if hit:
            out[rel] = as_file(data)
    if not out:
        raise CannotPlant('no such reading of %s' % slug)
    return out


WIKIPEDIA_LINE = lambda r: r['kind'] == 'say' and r['source_kind'] == 'wikipedia' and r['second_reader'].startswith('true (round ') and len(r['shown'].split()) > 5


# ---- the faults: (what is planted, the kinds of finding that must name it, how) ----

def f_word_on_the_page():
    slug, r, piece = a_row(WIKIPEDIA_LINE)
    return slug, changed_doc(slug, 'part', piece, 'data-fact="%s">%s</span>' % (r['fact'], html.escape(other_word(r['shown'])))), ' %s ' % r['fact']


def f_line_out_of_the_record():
    slug, r, _ = a_row(WIKIPEDIA_LINE)
    head, all_rows = rows(facts(slug))
    return slug, {facts(slug): as_tsv(head, [x for x in all_rows if x['fact'] != r['fact']])}, ' %s ' % r['fact']


def f_line_without_a_statement():
    slug, r, _ = a_row(WIKIPEDIA_LINE)
    head, all_rows = rows(facts(slug))
    return slug, {facts(slug): as_tsv(head, all_rows + [dict(r, fact='planted', shown='The bird sings at night, and only then.')])}, 'the line planted '


def f_text_outside_every_mark():
    slug = BIRDS[0]
    return slug, changed_doc(slug, 'part', '</main>', '<p>The bird is the largest of its family.</p></main>'), 'The bird is the largest of its family.'


def f_place_of_a_sentence():
    for slug in BIRDS:
        m = re.search(r'paragraph (\d+), sentence (\d+), as the article stood on ', doc(slug)['boxes'])
        if m:
            d = doc(slug)
            d['boxes'] = d['boxes'].replace(m.group(0), m.group(0).replace('paragraph %s,' % m.group(1), 'paragraph %d,' % (int(m.group(1)) + 7)), 1)
            return slug, {app(slug): as_file(d)}, 'paragraph %d, sentence %s' % (int(m.group(1)) + 7, m.group(2))
    raise CannotPlant('no box names a sentence of Wikipedia’s')


def f_fixed_word():
    for slug in BIRDS:
        if doc(slug)['part'].count(' data-label>Red List status<') == 1:
            return slug, changed_doc(slug, 'part', ' data-label>Red List status<', ' data-label>Red List rank<'), '“Red List rank”'
    raise CannotPlant('no page has the fixed words “Red List status”')


def f_title_among_the_fixed_words():
    """The file names the words the site hands to its translation. A title is the page's own and English."""
    slug, r, _ = a_title()
    d = doc(slug)
    d['labels'] = d['labels'] + [r['text']]
    return slug, {app(slug): as_file(d)}


def f_fixed_word_not_named():
    slug = BIRDS[0]
    d = doc(slug)
    if 'Close' not in d['labels']:
        raise CannotPlant('the first page does not name “Close” among its fixed words')
    d['labels'] = [line for line in d['labels'] if line != 'Close']
    return slug, {app(slug): as_file(d)}


def a_title():
    """(slug, the row of a title in the record, the title as it stands in the part)."""
    for slug in BIRDS:
        head, all_rows = rows(texts(slug))
        part = doc(slug)['part']
        for r in all_rows:
            piece = ' data-label>%s</h2>' % html.escape(r['text'])
            if r['mark'] == 'name' and part.count(piece) == 1 and sum(1 for x in all_rows if x['text'] == r['text']) == 1:
                return slug, r, piece
    raise CannotPlant('no title of a part stands once on its page')


def f_title_in_the_record_alone():
    slug, r, _ = a_title()
    head, all_rows = rows(texts(slug))
    changed = {texts(slug): as_tsv(head, [dict(x, text=x['text'] + ', and how it sings') if x['mark'] == 'name' and x['text'] == r['text'] else x for x in all_rows])}
    return slug, changed, '“%s, and how it sings”' % r['text']


def f_title_on_both():
    slug, r, piece = a_title()
    new = r['text'] + ', and how it sings'
    out = changed_doc(slug, 'part', piece, ' data-label>%s</h2>' % html.escape(new), count=0)
    d = json.loads(out[app(slug)])
    d['part'] = d['part'].replace(' data-label>%s</a>' % html.escape(r['text']), ' data-label>%s</a>' % html.escape(new))
    head, all_rows = rows(texts(slug))
    changed = {app(slug): as_file(d), texts(slug): as_tsv(head, [dict(x, text=new) if x['mark'] == 'name' and x['text'] == r['text'] else x for x in all_rows])}
    return slug, changed, '“%s”' % new


def f_reading_turned_to_doubt():
    slug, r, _ = a_row(WIKIPEDIA_LINE)
    return slug, reading_changed(slug, lambda x: x['kind'] == 'say' and check.fits(x['line'], r['shown']), lambda x: x.update(verdict='doubt')), ' %s ' % r['fact']


def f_statement_changed_on_both():
    slug, r, piece = a_row(WIKIPEDIA_LINE)
    return slug, both(slug, r, piece, other_word(r['shown'])), ' %s ' % r['fact']


def f_record_says_not_read():
    slug, r, _ = a_row(WIKIPEDIA_LINE)
    return slug, changed_row(slug, r['fact'], lambda x: x.update(second_reader='NOT YET READ')), ' %s ' % r['fact']


def f_readings_own_line():
    slug, r, _ = a_row(WIKIPEDIA_LINE)
    changed = reading_changed(slug, lambda x: x['kind'] == 'say' and check.fits(x['line'], r['shown']), lambda x: x.update(line=other_word(x['line'])))
    return slug, changed, ' %s ' % r['fact']


def f_figure_changed_on_both():
    slug, r, piece = a_row(lambda r: r['kind'] == 'fig' and r['source_kind'] == 'wikipedia' and re.search(r'\d', r['shown']))
    return slug, both(slug, r, piece, re.sub(r'\d', lambda m: str((int(m.group(0)) + 3) % 10), r['shown'], count=1)), ' %s ' % r['fact']


def f_second_figure_changed_on_both():
    """A second figure of Wikipedia's under the first of a tile, which its reader was given under the two names together."""
    for slug in BIRDS:
        own = [r['text'] for r in rows(texts(slug))[1] if r['mark'] == 'name' and r['key'].endswith(check.SECOND_FIGURE)]
        lines = []
        for rel in (check.READINGS, '%s/%s.json' % (check.READINGS_FOLDER, NAME[slug])):
            if own and REPO.has(rel):
                lines += [x['line'] for x in REPO.json(rel)['readings']
                          if x['bird'] == NAME[slug] and x['verdict'] == 'true' and x['kind'] == 'fig' and check.CUT_OUT not in x['line']]
        try:
            slug, r, piece = a_row(lambda r: r['kind'] == 'fig' and re.search(r'\d', r['shown'])
                                   and any(line.endswith(' %s: %s' % (words, r['shown'])) for line in lines for words in own), [slug])
        except CannotPlant:
            continue
        return slug, both(slug, r, piece, re.sub(r'\d', lambda m: str((int(m.group(0)) + 3) % 10), r['shown'], count=1)), ' %s ' % r['fact']
    raise CannotPlant('no page has a second figure under a tile whose reading is kept whole')


def f_note_of_nothing_found_changed():
    slug, r, piece = a_row(lambda r: r['kind'] == 'none')
    return slug, both(slug, r, piece, other_word(r['shown'])), ' %s ' % r['fact']


def f_wikipedias_sentence_kept():
    slug, r, _ = a_row(WIKIPEDIA_LINE)
    return slug, changed_row(slug, r['fact'], lambda x: x.update(passage='The bird is found in forests and scrub across much of the region.')), ' %s:' % r['fact']


def f_wikipedias_revision():
    slug, r, _ = a_row(WIKIPEDIA_LINE)
    return slug, changed_row(slug, r['fact'], lambda x: x.update(source_revision=str(int(x['source_revision']) + 1))), ' %s:' % r['fact']


def f_wikipedias_place_in_the_record():
    slug, r, _ = a_row(lambda r: WIKIPEDIA_LINE(r) and re.search(r'sentence \d+$', r['book']))
    return slug, changed_row(slug, r['fact'], lambda x: x.update(book=re.sub(r'sentence (\d+)$', lambda m: 'sentence %d' % (int(m.group(1)) + 9), x['book']))), ' %s:' % r['fact']


def f_books_words_changed_on_both():
    slug, r, piece = a_row(lambda r: r['kind'] in ('word', 'quote') and r['source_kind'] == 'book' and len(r['shown'].split()) > 1)
    return slug, both(slug, r, piece, other_word(r['shown'])), ' %s:' % r['fact']


def f_books_passage_in_the_record():
    slug, r, _ = a_row(lambda r: r['source_kind'] == 'book' and r['kind'] == 'say')
    return slug, changed_row(slug, r['fact'], lambda x: x.update(passage=other_word(x['passage']))), ' %s:' % r['fact']


def f_later_birds_passage_in_the_record():
    slug, r, _ = a_row(lambda r: r['source_kind'] == 'book' and r['passage'], [b for b in BIRDS if later(b)])
    return slug, changed_row(slug, r['fact'], lambda x: x.update(passage=other_word(x['passage']))), ' %s:' % r['fact']


def f_books_figure_changed_on_both():
    slug, r, piece = a_row(lambda r: r['kind'] == 'number' and r['source_kind'] == 'book' and re.search(r'\d', r['shown']))
    return slug, both(slug, r, piece, re.sub(r'\d', lambda m: str((int(m.group(0)) + 3) % 10), r['shown'], count=1)), ' %s:' % r['fact']


def f_status_changed_on_both():
    slug, r, piece = a_row(lambda r: r['kind'] == 'wd' and r['entry'] == 'wd:P141')
    new = 'Vulnerable' if r['shown'] != 'Vulnerable' else 'Endangered'
    return slug, both(slug, r, piece, new), 'the status “%s”' % new


def f_what_the_status_means():
    slug, r, _ = a_row(lambda r: r['kind'] == 'wd' and r['entry'] == 'wd:P141')
    means = check.build().sections.STATUS_MEANS[r['shown'].lower()]
    return slug, changed_doc(slug, 'part', html.escape(means), html.escape(means.replace('the Red List’s name', 'the usual name'))), 'the status “%s”' % r['shown']


def f_cards_nest_changed_on_both():
    slug, r, piece = a_row(lambda r: r['kind'] == 'card')
    return slug, both(slug, r, piece, 'platform' if r['shown'] != 'platform' else 'bowl'), ' %s:' % r['fact']


CARDS = {}
for _rel in check.CARDS:
    for _card in REPO.json(_rel):
        CARDS.setdefault(_card['Scientific name'], _card)
# The build's fixed words for a card that prints no nest type (page/sections.py, since its fourth build), which the
# check takes from the build. A build that has none shows the card's word on every page, and so does the test.
PRINTS_NO_NEST = getattr(check.build().sections, 'CARD_PRINTS_NO_NEST', None)


def prints_no_nest(slug):
    """Whether the bird's card is of a kind that prints no nest type: not a bird card (a hummingbird card), with “none” in the data."""
    card = CARDS.get(NAME[slug], {})
    return card.get('CardType', 'Bird') != 'Bird' and str(card.get('Nest type')).lower() == 'none'


def a_cards_nest(pick):
    """(slug, the row of what the card prints of the nest, its statement in the part) on the first page whose card fits."""
    return a_row(lambda r: r['kind'] == 'card' and r['entry'] == 'card:nest', [b for b in BIRDS if NAME[b] in CARDS and pick(b)])


def f_no_nest_words_on_a_card_that_prints_a_nest():
    """The fixed words are for a card that prints no nest type, and for no other: not for a bird card with a nest."""
    slug, r, piece = a_cards_nest(lambda b: not prints_no_nest(b) and str(CARDS[NAME[b]].get('Nest type')).lower() != 'none')
    return slug, both(slug, r, piece, PRINTS_NO_NEST or 'The game card prints no nest type.'), ' %s:' % r['fact']


def f_no_nest_words_on_a_bird_card_whose_nest_is_none():
    """A bird card whose nest is “none” (a cuckoo's) prints that: its page shows the card's word, not the fixed words."""
    slug, r, piece = a_cards_nest(lambda b: not prints_no_nest(b) and str(CARDS[NAME[b]].get('Nest type')).lower() == 'none')
    return slug, both(slug, r, piece, PRINTS_NO_NEST or 'The game card prints no nest type.'), ' %s:' % r['fact']


def f_other_words_on_a_card_that_prints_no_nest():
    """The page of a card that prints no nest type says so in the build's fixed words. The data's own word in their place,
    “none”, is what such a page showed before the build had the words, and what the check must no longer take for them.
    (With a build that has no such words the page shows the data's word, and another nest's word is planted.)"""
    slug, r, piece = a_cards_nest(prints_no_nest)
    return slug, both(slug, r, piece, 'none' if PRINTS_NO_NEST and r['shown'] == PRINTS_NO_NEST else 'bowl'), ' %s:' % r['fact']


# ---- a part that is not written: its section shows one fixed line, and the row of names at the top does not name it

A_SECTION = r'<section class="part[^"]*" id="%s"[^>]*>.*?</section>'
NOT_WRITTEN = r'<section class="part[^"]*" id="([a-z]+)"[^>]*\sdata-unwritten="[a-z]+"[^>]*>'
A_NAME = r'<a href="#%s" data-label>[^<]*</a>'


def with_the_line():
    """(slug, the file the site is given, the part that is not written, its heading): a page that shows the fixed line of
    a part that is not written. Where no page of the repository shows the line, one is made here, in memory: the last
    part of a page before its sources gives way to its heading and the line, as the build writes them, and its name
    leaves the row. (The check then names the statements that went with the part, which is not what is asked here.)"""
    for slug in BIRDS:
        d = doc(slug)
        m = re.search(NOT_WRITTEN, d['part'])
        if m:
            title = re.search(r'<h2 data-label>([^<]*)</h2>', re.search(A_SECTION % m.group(1), d['part'], re.S).group(0))
            return slug, d, m.group(1), title.group(1)
    for slug in BIRDS:
        d = doc(slug)
        ids = re.findall(r'<section class="part[^"]*" id="([a-z]+)"', d['part'])
        key = ids[-2] if len(ids) > 3 else None
        section = key and re.search(A_SECTION % key, d['part'], re.S)
        title = section and re.search(r'<h2 data-label>([^<]*)</h2>', section.group(0))
        name = key and re.search(A_NAME % key, d['part'])
        if not (section and title and name) or d['part'].count(section.group(0)) != 1 or d['part'].count(name.group(0)) != 1:
            continue
        d['part'] = d['part'].replace(name.group(0), '').replace(section.group(0), (
            '<section class="part sx-part sx-%s sx-unwritten" id="%s" data-unwritten="%s" data-propose="bird-page-correction.yml"><h2 data-label>%s</h2>'
            '<p class="sx-unwritten-line"><span data-label>Not written yet: no free source was found for this part.</span></p></section>')
            % (key, key, key, title.group(1)))
        return slug, d, key, title.group(1)
    raise CannotPlant('no page shows the line of a part that is not written, and none could be given one')


def f_row_names_a_part_that_is_not_written():
    """The row names the parts that stand. A name there for a part that shows the line would lead to that line alone."""
    slug, d, key, title = with_the_line()
    names = re.findall(r'<a href="#([a-z]+)" data-label>[^<]*</a>', re.search(r'<nav class="sx-jump".*?</nav>', d['part'], re.S).group(0))
    order = check.build().sections.ORDER
    after = [n for n in names if order.index(n) < order.index(key)][-1]
    last = re.search(A_NAME % after, d['part']).group(0)
    d['part'] = d['part'].replace(last, last + '<a href="#%s" data-label>%s</a>' % (key, title), 1)
    return slug, {app(slug): as_file(d)}


def f_row_lacks_a_part_that_stands_beside_one_that_is_not_written():
    """A page that shows the line still names every part that stands."""
    slug, d, key, _ = with_the_line()
    m = re.search(A_NAME % 'range', d['part'])
    if not m:
        raise CannotPlant('the row of names has no “range”')
    d['part'] = d['part'].replace(m.group(0), '', 1)
    return slug, {app(slug): as_file(d)}


def the_row_may_leave_out_a_part_that_is_not_written():
    """The other side of the two faults above: the page as the build writes it, the line in the part's place and no name
    for it in the row, is not named for its row of names."""
    slug, d, _, _ = with_the_line()
    return not named(check.problems(REPO.with_({app(slug): as_file(d)}), only=[slug]), ('order',), None)


def a_map(pick=lambda bm: True):
    for slug in BIRDS:
        bm = REPO.json('%s/map/%s.json' % (pieces.RECORD, NAME[slug]))
        if pick(bm):
            return slug, bm
    raise CannotPlant('no page has such a map')


WITH_WIKIPEDIA = lambda bm: any(f.get('source') == 'wikipedia' for f in bm.get('fills', []) + bm.get('not_here', []))


def f_maps_mark_off():
    slug, _ = a_map(WITH_WIKIPEDIA)
    mark = ' <span class="sx-wpmark"><span data-label>Wikipedia</span></span>'
    d = doc(slug)
    if mark not in d['part']:
        raise CannotPlant('the mark “Wikipedia” is not written as this test knows it')
    d['part'] = d['part'].replace(mark, '', 1)
    return slug, {app(slug): as_file(d)}


def f_maps_stroke():
    slug, _ = a_map()
    d = doc(slug)
    m = re.search(r'(#map-%s-b :is\([^)]*\)\{fill:var\(--map-[a-z]+\))\}' % re.escape(slug), d['part'])
    if not m:
        raise CannotPlant('the map has no rule of its own')
    d['part'] = d['part'].replace(m.group(0), m.group(1) + ';stroke:#3d362f;stroke-width:1px}', 1)
    return slug, {app(slug): as_file(d)}


def f_maps_list():
    slug, bm = a_map(lambda bm: any(f['kind'] == 'lives' for f in bm['fills']))
    next(f for f in bm['fills'] if f['kind'] == 'lives')['kind'] = 'winters'
    return slug, {'%s/map/%s.json' % (pieces.RECORD, NAME[slug]): as_file(bm)}


def f_maps_not_here_painted():
    slug, bm = a_map(lambda bm: bm.get('not_here'))
    d = doc(slug)
    m = re.search(r'#map-%s-b :is\([^)]*\)\{fill:var\(--map-land[^}]*\}' % re.escape(slug), d['part'])
    if not m:
        raise CannotPlant('the map has no rule that leaves a land plain')
    d['part'] = d['part'].replace(m.group(0), '', 1)
    return slug, {app(slug): as_file(d)}


def f_base_with_a_border():
    base = REPO.text(pieces.MAP_BASE)
    if base.count('</style>') < 1:
        raise CannotPlant('the base has no style')
    return BIRDS[0], {pieces.MAP_BASE: base.replace('</style>', '.land path{stroke:#3d362f;stroke-width:.5px}</style>', 1)}, pieces.MAP_BASE


def f_maps_reading_turned_to_doubt():
    slug, _ = a_map(WITH_WIKIPEDIA)
    return slug, reading_changed(slug, lambda x: x['kind'] == 'map', lambda x: x.update(verdict='doubt'))


BOOK_FILLS = lambda bm: any(f.get('source') != 'wikipedia' for f in bm.get('fills', []))


def fixed_words_changed(slug, was, now):
    """The file the site is given, with one of the map's fixed words changed wherever it stands (the part or the boxes)."""
    d = doc(slug)
    if html.escape(was) not in d['part'] + d['boxes']:
        raise CannotPlant('the page does not hold “%s …”' % was[:40])
    d['part'], d['boxes'] = (d[k].replace(html.escape(was), html.escape(now)) for k in ('part', 'boxes'))
    return {app(slug): as_file(d)}


def f_map_no_book_fills_speaks_of_the_book():
    slug, _ = a_map(lambda bm: bm.get('fills') and not BOOK_FILLS(bm))
    sections = check.build().sections
    return slug, fixed_words_changed(slug, sections.MAP_WITHOUT_A_BOOK[sections.MAP_DRAWS_NO_BORDERS], sections.MAP_DRAWS_NO_BORDERS)


def f_map_a_book_fills_speaks_of_the_sentence_alone():
    slug, _ = a_map(BOOK_FILLS)
    sections = check.build().sections
    return slug, fixed_words_changed(slug, sections.MAP_LIVES_WORDS, sections.MAP_WITHOUT_A_BOOK[sections.MAP_LIVES_WORDS]), 'do not say whose words fill it'


def f_no_borders_sentence():
    slug = BIRDS[0]
    return slug, changed_doc(slug, 'boxes', 'This map draws no borders.', 'This map draws the borders of 2026.')


def f_script():
    slug = BIRDS[1]
    return slug, changed_doc(slug, 'part', '</main>', '<script>document.title = "planted"</script></main>'), '<script>document.title = "planted"'


def f_handler():
    slug = BIRDS[2]
    d = doc(slug)
    d['part'] = d['part'].replace('<button type="button" ', '<button type="button" onclick="document.title=1" ', 1)
    return slug, {app(slug): as_file(d)}, 'onclick="document.title=1"'


def f_handler_on_a_picture():
    slug = BIRDS[2]
    return slug, changed_doc(slug, 'part', '</main>', '<img width="1" height="1" data-figure="x" onerror="document.title=1" alt=""></main>'), 'onerror="document.title=1"'


def a_link():
    for slug in BIRDS:
        m = re.search(r'href="https://en\.wikipedia\.org/[^"]*"', doc(slug)['part'] + doc(slug)['boxes'])
        if m:
            return slug, m.group(0), 'part' if m.group(0) in doc(slug)['part'] else 'boxes'
    raise CannotPlant('no page links Wikipedia')


def f_javascript_link():
    slug, link, key = a_link()
    d = doc(slug)
    d[key] = d[key].replace(link, 'href="javascript:document.title=1"', 1)
    return slug, {app(slug): as_file(d)}, 'href="javascript:document.title=1"'


def f_javascript_link_in_entities():
    slug, link, key = a_link()
    d = doc(slug)
    d[key] = d[key].replace(link, 'href="jav&#x61;script&colon;document.title=1"', 1)
    return slug, {app(slug): as_file(d)}, 'javascript:document.title=1'


def f_link_to_another_host():
    slug, link, key = a_link()
    d = doc(slug)
    d[key] = d[key].replace(link, 'href="https://en.wikipedia.org.example.net/wiki/Bird"', 1)
    return slug, {app(slug): as_file(d)}, 'https://en.wikipedia.org.example.net/wiki/Bird'


def f_picture_from_another_host():
    slug = BIRDS[3]
    return slug, changed_doc(slug, 'part', '</main>', '<img src="https://example.net/bird.webp" width="640" height="464" data-figure="x" alt=""></main>'), 'src on <img>'


def f_frame():
    slug = BIRDS[4]
    return slug, changed_doc(slug, 'part', '</main>', '<iframe></iframe></main>'), '<iframe>'


def f_style_that_covers_the_page():
    slug = BIRDS[5]
    d = doc(slug)
    m = re.search(r'style="width:[\d.]+%"', d['part'] + d['boxes'])
    if not m:
        raise CannotPlant('no bar on the page')
    key = 'part' if m.group(0) in d['part'] else 'boxes'
    d[key] = d[key].replace(m.group(0), 'style="position:fixed;inset:0;background:url(https://example.net/x)"', 1)
    return slug, {app(slug): as_file(d)}, 'background:url(https://example.net/x)'


def f_maps_style_reaches_the_page():
    """A style in a drawing holds for the whole page. It fetches nothing and runs nothing, and restyles the page around the part."""
    slug, _ = a_map()
    d = doc(slug)
    m = re.search(r'#map-%s-b :is\(' % re.escape(slug), d['part'])
    if not m:
        raise CannotPlant('the map has no rule of its own')
    d['part'] = d['part'].replace(m.group(0), '.page-bar{display:none}' + m.group(0), 1)
    return slug, {app(slug): as_file(d)}, 'does not begin at a map: .page-bar'


def f_maps_style_asks_for_a_file():
    """A map's own id holds its bird's name, which the gate reads as a name; what a rule of that map sets is read as before."""
    slug, _ = a_map()
    d = doc(slug)
    m = re.search(r'(#map-%s-b :is\([^)]*\)\{fill:)var\(--map-[a-z]+\)\}' % re.escape(slug), d['part'])
    if not m:
        raise CannotPlant('the map has no rule of its own')
    d['part'] = d['part'].replace(m.group(0), m.group(1) + 'url(https://example.org/x.svg#a)}', 1)
    return slug, {app(slug): as_file(d)}, 'holds more than rules of fill and stroke: url'


def f_maps_style_lays_the_map_over_the_page():
    slug, _ = a_map()
    d = doc(slug)
    m = re.search(r'(#map-%s-b :is\([^)]*\)\{fill:var\(--map-[a-z]+\))\}' % re.escape(slug), d['part'])
    if not m:
        raise CannotPlant('the map has no rule of its own')
    d['part'] = d['part'].replace(m.group(0), m.group(1) + ';position:fixed}', 1)
    return slug, {app(slug): as_file(d)}, 'position:fixed'


def f_machine_path():
    slug = BIRDS[6]
    d = doc(slug)
    lead = html.escape(check.build().sections.NOT_FOUND)
    # Put together here, so that this file holds no path for a reader of the repository to trip over.
    path = '/' + 'home' + '/reader/notes'
    if lead in d['part']:
        d['part'] = d['part'].replace(lead, lead.replace('Looked for', 'Looked for in ' + path), 1)
    else:
        d['part'] = d['part'].replace('</main>', '<p data-label>%s</p></main>' % path)
    return slug, {app(slug): as_file(d)}, path


def f_machine_path_in_a_working_list():
    rels = sorted(r for r in MANIFEST['files'] if r.startswith(pieces.BUILD + '/tools/') and r.endswith('.json'))
    if not rels:
        raise CannotPlant('no working list of the build was taken in')
    rel = next((r for r in rels if '/tools/in/' in r), rels[0])
    path = '/' + 'home' + '/reader/scans'
    return BIRDS[0], {rel: REPO.text(rel).replace('{', '{"kept at": "%s", ' % path, 1)}, rel


def f_file_changed_by_hand():
    rel = sorted(r for r in MANIFEST['files'] if r.startswith(pieces.BUILD + '/page/sections/specs/'))[0]
    return BIRDS[0], {rel: REPO.text(rel).replace('"', '“', 1)}, rel


def f_stray_file():
    return BIRDS[0], {pieces.APP_DATA + '/planted.json': '{}\n'}, pieces.APP_DATA + '/planted.json'


def f_picture_swapped():
    pictures = sorted(r for r in MANIFEST['files'] if r.startswith(pieces.APP_FILES + '/') and r.endswith('.webp'))
    if len(pictures) < 2:
        raise CannotPlant('fewer than two pictures')
    slug = next(s for s in BIRDS if os.path.basename(pictures[0])[:-5] in doc(s)['part'] + doc(s)['boxes'])
    return slug, {pictures[0]: REPO.bytes(pictures[1])}


def f_row_of_names():
    slug = BIRDS[7]
    d = doc(slug)
    m = re.search(r'<a href="#size" data-label>[^<]*</a>', d['part'])
    if not m:
        raise CannotPlant('the row of names has no “size”')
    d['part'] = d['part'].replace(m.group(0), '', 1)
    return slug, {app(slug): as_file(d)}


def f_another_birds_name():
    slug = BIRDS[8]
    rel = '%s/pages/%s.html' % (pieces.RECORD, slug)
    page = REPO.text(rel)
    piece = 'data-card="scientific">%s<' % html.escape(NAME[slug])
    if page.count(piece) != 1:
        raise CannotPlant('the frame does not carry the scientific name once')
    return slug, {rel: page.replace(piece, 'data-card="scientific">Avis nova<')}


def f_style_sheet_reaches_the_site():
    css = REPO.text(pieces.PART_CSS)
    return BIRDS[0], {pieces.PART_CSS: css + 'body{background:#000}\n'}, pieces.PART_CSS


def f_dark_rules_served():
    css = REPO.text(pieces.PART_CSS)
    return BIRDS[0], {pieces.PART_CSS: css + '@media (prefers-color-scheme: dark){app-bird-side:not(.no-sheet){--paper:#22201d}}\n'}, pieces.PART_CSS


FAULTS = (
    ('a word of a statement changed on the page', ('statement',), f_word_on_the_page),
    ('a line of a statement taken out of the record', ('statement',), f_line_out_of_the_record),
    ('a line added to the record that no statement of the page says', ('line',), f_line_without_a_statement),
    ('a sentence written into the page outside every mark', ('loose',), f_text_outside_every_mark),
    ('the place of a sentence of Wikipedia’s changed in a box (another paragraph)', ('text',), f_place_of_a_sentence),
    ('a fixed word of the pages changed to one that is not approved', ('label',), f_fixed_word),
    ('a title of the page named among the fixed words the site translates', ('label',), f_title_among_the_fixed_words),
    ('a fixed word left out of those the file names for the translation', ('label',), f_fixed_word_not_named),
    ('a title changed in the record alone', ('name',), f_title_in_the_record_alone),
    ('a second reading: a title changed on the page and in the record alike', ('reading',), f_title_on_both),
    ('a second reading: the reader’s “true” on a line turned to “doubt”', ('reading',), f_reading_turned_to_doubt),
    ('a second reading: a line changed on the page and in the record alike, so that its reading is of other words', ('reading',), f_statement_changed_on_both),
    ('a second reading: the record says of a line “NOT YET READ”', ('reading',), f_record_says_not_read),
    ('a second reading: the line a reader read changed in the readings', ('reading',), f_readings_own_line),
    ('a second reading: a figure changed on the page and in the record alike', ('reading',), f_figure_changed_on_both),
    ('a second reading: a second figure under a tile changed on the page and in the record alike', ('reading',), f_second_figure_changed_on_both),
    ('a second reading: a note of what was not found changed on the page and in the record alike', ('reading',), f_note_of_nothing_found_changed),
    ('Wikipedia: a sentence kept as a passage in a line of the record', ('source',), f_wikipedias_sentence_kept),
    ('Wikipedia: the revision of the article changed in a line of the record', ('source',), f_wikipedias_revision),
    ('Wikipedia: the place of the sentence changed in a line of the record', ('source',), f_wikipedias_place_in_the_record),
    ('a book: exact words changed on the page and in the record alike', ('source',), f_books_words_changed_on_both),
    ('a book: the passage changed in a line of the record', ('source',), f_books_passage_in_the_record),
    ('a book, of a bird after the first twenty: the passage changed in a line of the record', ('source',), f_later_birds_passage_in_the_record),
    ('a book: a figure changed on the page and in the record alike', ('source',), f_books_figure_changed_on_both),
    ('Wikidata, the status: changed on the page and in the record alike', ('source',), f_status_changed_on_both),
    ('Wikidata, the status: what it means reworded on the page', ('source',), f_what_the_status_means),
    ('the card: the nest changed on the page and in the record alike', ('source',), f_cards_nest_changed_on_both),
    ('the card: the build’s words for a card that prints no nest type, on the page of a card that prints one', ('source',), f_no_nest_words_on_a_card_that_prints_a_nest),
    ('the card: the same words on the page of a bird card whose nest is “none”', ('source',), f_no_nest_words_on_a_bird_card_whose_nest_is_none),
    ('the card: other words in their place on the page of a card that prints no nest type', ('source',), f_other_words_on_a_card_that_prints_no_nest),
    ('the map: the mark “Wikipedia” taken off a place of the legend', ('map',), f_maps_mark_off),
    ('the map: a stroke in the bird’s own rules', ('map',), f_maps_stroke),
    ('the map: a place of the list given another kind', ('map',), f_maps_list),
    ('the map: the rule that leaves a land plain where the bird is “not here” taken out', ('map',), f_maps_not_here_painted),
    ('the map: a stroke on the lands in the base the site serves', ('map',), f_base_with_a_border),
    ('the map: the reader’s “true” on a place that rests on Wikipedia turned to “doubt”', ('reading',), f_maps_reading_turned_to_doubt),
    ('the map: the sentence that the map draws no borders changed', ('map',), f_no_borders_sentence),
    ('the map: a map that no book fills given the first sentence of a map a book fills', ('map',), f_map_no_book_fills_speaks_of_the_book),
    ('the map: a map that a book fills says what its kinds mean in the words of a map no book fills', ('map',), f_map_a_book_fills_speaks_of_the_sentence_alone),
    ('markup: a script', ('markup',), f_script),
    ('markup: a handler on a button (onclick)', ('markup',), f_handler),
    ('markup: a handler on a picture (onerror)', ('markup',), f_handler_on_a_picture),
    ('markup: a link that runs a script (javascript:)', ('markup',), f_javascript_link),
    ('markup: the same link written in entities', ('markup',), f_javascript_link_in_entities),
    ('markup: a link to a host that is not listed', ('markup',), f_link_to_another_host),
    ('markup: a picture asked from another host', ('markup',), f_picture_from_another_host),
    ('markup: a frame', ('markup',), f_frame),
    ('markup: a style on an element that covers the page and asks for a file', ('markup',), f_style_that_covers_the_page),
    ('markup: a rule for the page’s own bar in a map’s style', ('markup',), f_maps_style_reaches_the_page),
    ('markup: a rule in a map’s style that lays the map over the page', ('markup',), f_maps_style_lays_the_map_over_the_page),
    ('markup: a rule of a map’s own that asks for a file', ('markup',), f_maps_style_asks_for_a_file),
    ('a path of a machine on the page', ('path',), f_machine_path),
    ('a path of a machine in a working list of the build', ('path',), f_machine_path_in_a_working_list),
    ('a file of the build changed by hand', ('files',), f_file_changed_by_hand),
    ('a file put into the folder the site serves', ('files',), f_stray_file),
    ('a picture replaced by another', ('page',), f_picture_swapped),
    ('a name taken out of the row of names at the top', ('order',), f_row_of_names),
    ('a name in the row of names for a part that is not written and shows the fixed line', ('order',), f_row_names_a_part_that_is_not_written),
    ('a name of a part that stands taken out of the row, on a page that shows the fixed line in another part', ('order',),
     f_row_lacks_a_part_that_stands_beside_one_that_is_not_written),
    ('the frame names another bird than the card', ('card',), f_another_birds_name),
    ('the style sheet the site serves given a rule for the site’s own page', ('markup',), f_style_sheet_reaches_the_site),
    ('the style sheet the site serves given the dark theme’s rules', ('markup',), f_dark_rules_served),
)


# Two measures of the check that no planted page can hold, tried on words of their own: when a reading's line with a
# row cut out is the present words, and what the check takes for an address that carries its own content.
MEASURES = (
    ('a cut line fits the words it was cut from', check.fits('It nests in a hole […] of a tree.', 'It nests in a hole that it digs in the trunk of a tree.')),
    ('a cut that follows a figure fits where the words go on without a space', check.fits('The young fly within: 6 […]', 'The young fly within: 6–7 weeks')),
    ('a cut line does not fit other words before the cut', not check.fits('The young fly within: 6 […]', 'The young fly within: 7–8 weeks')),
    ('a cut line does not fit where nothing stands in the cut’s place', not check.fits('The young fly within: 6 […]', 'The young fly within: 6')),
    ('a line without a cut fits its own words alone', check.fits('It sings.', 'It sings.') and not check.fits('It sings.', 'It sings at night.')),
    ('a word of the page that ends in “data” before a colon is no address', not check.markup_problems('<p data-label>its weight on Wikidata:</p>', '')),
    ('an address that carries its own content is named', any('data:' in w for w in check.markup_problems('<a href="data:text/html,planted">x</a>', ''))),
    ('so is one in a style', any('data:' in w for w in check.markup_problems('<p style="background:url( data:image/png;base64,AAAA)">x</p>', ''))),
    ('a map’s own id is its bird’s name, whatever letters it has: “url” in “curlew” is no word of the style',
     not check.map_style_problems('#map-eurasian-curlew-b :is(#a-GBR,#a-IRL){fill:var(--map-lives)}#map-eurasian-curlew-b #a-FRA{fill:var(--map-winters)}')),
    ('a file asked for in a rule of such a map is named', any(w.endswith(': url') for w in check.map_style_problems('#map-eurasian-curlew-b #a-FRA{fill:url(https://example.org/x.svg#a)}'))),
    ('so is the word where a map’s id does not end', any(w.endswith(': url') for w in check.map_style_problems('#map-made-up-burl{fill:none}'))),
    ('and in a class of a rule', any(w.endswith(': url') for w in check.map_style_problems('.rangemap .curlew{fill:none}'))),
    # ... and one that is asked of a page when the test runs: what the check must leave alone.
    ('a page that shows the fixed line of a part that is not written, and does not name the part in its row of names, is not named for its row',
     the_row_may_leave_out_a_part_that_is_not_written),
)


def main(argv):
    if '--list' in argv:
        for words, kinds, _ in FAULTS:
            print('%s  [%s]' % (words, ', '.join(kinds)))
        return 0
    off = [words for words, right in MEASURES if not (right() if callable(right) else right)]
    if off:
        print('test_check: a measure of the check is not what it should be:')
        for words in off:
            print('  NOT SO  %s' % words)
        return 1
    print('test_check: %d measures of the check tried on words of their own' % len(MEASURES))
    clean = check.problems(REPO, only=BIRDS[:1])
    if clean:
        print('test_check: the repository is not clean before any fault is planted:')
        for kind, words in clean[:20]:
            print('  [%s] %s' % (kind, words))
        return 1
    missed, placed, measured = 0, 0, None
    for words, kinds, plant in FAULTS:
        try:
            slug, changed, where = (plant() + (None,))[:3]
        except CannotPlant as e:
            missed += 1
            print('NOT PLANTED  %s: %s' % (words, e))
            continue
        said = check.problems(REPO.with_(changed), only=[slug])
        hit = named(said, kinds, where)
        placed += 1 if where else 0
        if hit:
            print('found        %s (%s)\n               [%s] %s' % (words, slug, kinds[0], hit[0][:170]))
        else:
            missed += 1
            elsewhere = named(said, kinds, None)
            print('NOT FOUND    %s (%s): the check %s' % (words, slug, (
                'names a thing of this kind, and not at “%s”: %s' % (where.strip(), elsewhere[0][:120]) if elsewhere
                else 'says ' + ('; '.join('[%s] %s' % (k, w[:80]) for k, w in said[:4]) or 'nothing'))))
        # The measure itself, once: the first fault that changes one statement is no fault of another statement of
        # its page. A finding of the right kind at another place must not count.
        if measured is None and where and where.strip(' :') in {r['fact'] for r in rows(facts(slug))[1]}:
            other = next(r['fact'] for r in rows(facts(slug))[1] if r['fact'] != where.strip(' :') and where.strip(' :') not in r['fact'])
            measured = (words, where.strip(' :'), other, not named(said, kinds, ' %s ' % other) and not named(said, kinds, ' %s:' % other))
    print('test_check: %d faults planted, %d found%s' % (len(FAULTS), len(FAULTS) - missed, '' if not missed else ', %d NOT FOUND' % missed))
    print('test_check: %d of them are known by their place too (a statement, a text or a file), the others by their kind on their bird' % placed)
    if not measured:
        print('test_check: THE MEASURE WAS NOT TRIED: no fault changes one statement')
    elif measured[3]:
        print('test_check: a finding of the right kind at another place does not count (tried: “%s” at the statement %s, asked for at %s)' % measured[:3])
    else:
        print('test_check: THE MEASURE IS BLIND TO THE PLACE: “%s” at the statement %s also counts at %s' % measured[:3])
    return 1 if missed or not measured or not measured[3] else 0


def named(said, kinds, where):
    """The findings that name a planted fault: of one of its kinds, and at its place where it has one."""
    return [w for k, w in said if k in kinds and (where is None or where in w)]


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
