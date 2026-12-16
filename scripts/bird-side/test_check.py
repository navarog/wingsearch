#!/usr/bin/env python3
"""test_check.py: plants one fault after the other in the bird pages, in memory, and requires check.py to name each.

    python3 -I scripts/bird-side/test_check.py            every fault; exit 1 when one is not found
    python3 -I scripts/bird-side/test_check.py --list     the faults, without running them
    python3 -I scripts/bird-side/test_check.py --part 2/3            the second of three shares of the faults
    python3 -I scripts/bird-side/test_check.py --list --part 2/3     that share's faults, without running them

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

Where no page of the repository need have the thing, a page with it is made in memory, of a page that is there and
in the generator's own lines, read from the repository's copy of the build: a part that is not written, a line of
an open data set, a Range without a map, a page that shows no status, a line of the page's own that rests on a
value of the game card. A page that shows no status is made once for each wording in which the build says what was
read for the status, and its measure and its faults are tried on the page of each wording, named with it: the
wordings are read from the build when the test runs. For each such page a measure says the other side of its
faults: the page as the build makes it is named for nothing but its hashes.

A share is for a run that is one of several, side by side: fault number i of the list, counted from 0, is of
share i mod n + 1. So the shares of one n hold every fault once, each in the list's order, whatever the list
holds, and a fault that is added to the list changes no line of a share. The measures are not shared: every share
tries all of them, and tries the test's own measure once, on its first fault that changes one statement. What is
no share (`--part 0/3`, `--part 4/3`, `--part x`) ends with 2 and plants nothing. Without `--part` the list is whole.

`npm run test:data` runs this (test/bird-side.test.mjs), and the workflow's job bird-pages runs it as the shares
its matrix names (test/ci-bird-pages-parts.test.mjs holds them to the list). Standard library only. No request.
"""
import html
import json
import os
import re
import sys
import tempfile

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


def f_part_that_stands_is_marked_as_not_written():
    """A part that stands, with its statements, is given the mark of a part that is not written, and its name leaves the
    row. By the marks the row is then the parts that stand. The mark is not taken at its word: a section under it has
    no statement, and the record has no line in its part."""
    for slug in BIRDS:
        d = doc(slug)
        ids = re.findall(r'<section class="part[^"]*" id="([a-z]+)"', d['part'])
        for key in ids[1:-1]:
            section = re.search(A_STANDING_SECTION % key, d['part'], re.S)
            name = re.search(A_NAME % key, d['part'])
            if not section or not name or ' data-fact="' not in section.group(0) or d['part'].count(name.group(0)) != 1:
                continue
            opening = re.match(r'<section class="part[^"]*" id="%s"[^>]*>' % key, section.group(0)).group(0)
            if d['part'].count(opening) != 1:
                continue
            marked = '%s data-unwritten="%s" data-propose="bird-page-correction.yml">' % (opening[:-1], key)
            d['part'] = d['part'].replace(name.group(0), '', 1).replace(opening, marked, 1)
            return slug, {app(slug): as_file(d)}, '“%s”' % key
    raise CannotPlant('no page has a part that stands with a statement and a name in the row')


def the_row_may_leave_out_a_part_that_is_not_written():
    """The other side of the two faults above: the page as the build writes it, the line in the part's place and no name
    for it in the row, is not named for its row of names."""
    slug, d, _, _ = with_the_line()
    return not named(check.problems(REPO.with_({app(slug): as_file(d)}), only=[slug]), ('order',), None)


# ---- a line that rests on a row of an open data set (build/dataset) ----
#
# Such a line is made by one of the build's fixed patterns from the cells of the bird's row, and its record is made
# by the build's own module. The faults below are planted on a page that has such a line, and where no page has one
# (the first come with later pages) on a line made up in memory: what the build's rule makes of a made-up row, set
# into a real page as the build's writer sets one (the statement in the part of its fact, its box, its line among
# the sources, its name among the page's sources, and its lines of the two records). The row is no row of the file:
# the archive is in no repository, and the check holds such a line from its record and the page alone.
DATASET = check.dataset_record()
A_STANDING_SECTION = r'<section class="part[^"]*" id="%s"(?![^>]*\sdata-unwritten=)[^>]*>.*?</section>'


def of_the_data_set(slug):
    """{fact: its lines} of a page's statements that rest on a row of the data set, in the record's order."""
    out = {}
    for r in rows(facts(slug))[1]:
        if r['source_kind'] == 'dataset':
            out.setdefault(r['fact'], []).append(r)
    return out


def a_made_up_line(in_part=None):
    """(slug, the changed files, the line's rows of the record) for a line made up in memory: a maturity of 730 days
    for females alone, which has a second unit in brackets. `in_part`: the part of the page the statement is set into,
    where that is to be another than the part of its fact."""
    if DATASET is None:
        raise CannotPlant('the build has no module of an open data set (build/dataset)')
    anage, rule = sys.modules['anage'], sys.modules['anage_rule']
    pin = anage.read_pin()
    fid = 'maturity'
    part_of_it = rule.fact(fid)[1]
    for slug in BIRDS:
        d = doc(slug)
        if ' ' in NAME[slug] and not of_the_data_set(slug) and all(re.search(A_STANDING_SECTION % k, d['part'], re.S) for k in (part_of_it, in_part or part_of_it)):
            break
    else:
        raise CannotPlant('no page has the part “%s” to set a made-up line into' % part_of_it)
    genus, species = NAME[slug].split(' ', 1)
    row = dict.fromkeys(rule.COLUMNS + rule.QUALIFYING, '')
    row.update({pin['table']['key']: '00000', 'Genus': genus, 'Species': species, 'Female maturity (days)': '730',
                'Specimen origin': 'wild', 'Sample size': 'medium', 'Data quality': 'acceptable', 'References': '1,2'})
    made = rule.write(fid, row)
    lines = DATASET.rows_of(made, row, pin, 'sections/%s.html' % slug)
    entry, shown, box_id = lines[0]['entry'], made['line'], 'p-%s-%s' % (slug, lines[0]['fact'])
    E = html.escape
    where_from = E('Where this is from: %s…' % ' '.join(shown.split(' ')[:7]))
    box = dict((what, text) for what, text, _ in rule.box(made, row, pin) if what != 'link')
    links = ''.join(' <a href="%s" data-label>%s</a>' % (E(address), E(text)) for what, text, address in rule.box(made, row, pin) if what == 'link')
    sources_line, sources_links = rule.sources_line(pin)
    tile = ('<div class="sx-tile sx-l"><p class="sx-line"><span class="st" data-fact="%s">%s</span><span class="tie"> <button type="button" class="i" '
            'popovertarget="%s" aria-label="%s"><span aria-hidden="true" data-label>i</span></button></span></p></div>' % (E(lines[0]['fact']), E(shown), box_id, where_from))
    section = re.search(A_STANDING_SECTION % (in_part or part_of_it), d['part'], re.S).group(0)
    d['part'] = d['part'].replace(section, section[:-len('</section>')] + tile + '</section>', 1)
    ends = '</ul>'
    sources = re.search(r'<section class="part p-sources.*?</section>', d['part'], re.S)
    from_line = re.search(r'<p class="from">.*?</p>', d['part'], re.S)
    if not sources or sources.group(0).count(ends) != 1 or not from_line:
        raise CannotPlant('the sources of %s are not written as this test knows them' % slug)
    d['part'] = d['part'].replace(sources.group(0), sources.group(0).replace(ends, '<li><span data-source="anage">%s</span>%s</li>%s' % (
        E(sources_line), ''.join(' <a href="%s" data-label>%s</a>' % (E(address), E(text)) for text, address in sources_links), ends)), 1)
    d['part'] = d['part'].replace(from_line.group(0), from_line.group(0)[:-len('</p>')] + ' · <span data-source="from">%s</span></p>' % E(pin['name']), 1)
    d['boxes'] += ('<div popover id="%s" class="pop" aria-label="%s"><button type="button" class="shut" popovertarget="%s" popovertargetaction="hide" data-label>Close</button>'
                   '<p class="kicker" data-label>%s</p><p class="looked" data-passage="%s">%s</p><p class="conv" data-label>%s</p>'
                   '<p class="src"><span data-source="anage" data-of="%s">%s</span>%s</p></div>' % (
                       box_id, where_from, box_id, E(box['title']), E(entry), E(box['cells']), E(box['references']), E(entry), E(box['source']), links))
    d['labels'] = pieces.fixed_words(REPO.approved_words(), d['part'], d['boxes'])
    f_head, f_rows = rows(facts(slug))
    t_head, t_rows = rows(texts(slug))
    page = 'sections/%s.html' % slug
    t_rows += [dict(zip(t_head, (page, mark, key, text, 'made up for this test'))) for mark, key, text in (
        ('data-passage', entry, box['cells']), ('data-source', 'anage', box['source']), ('data-source', 'anage', sources_line), ('data-source', 'from', pin['name']))]
    return slug, {app(slug): as_file(d), facts(slug): as_tsv(f_head, f_rows + [dict(zip(f_head, (r[c] for c in f_head))) for r in lines]),
                  texts(slug): as_tsv(t_head, t_rows)}, lines


def a_line_of_the_data_set(fits=lambda lines: True):
    """(slug, the files changed to have it, the line's rows of the record) of a statement that rests on the data set: one
    of a page's own where a page has one that fits, else one made up in memory."""
    for slug in BIRDS:
        for lines in of_the_data_set(slug).values():
            if fits(lines):
                return slug, {}, lines
    slug, changed, lines = a_made_up_line()
    if not fits(lines):
        raise CannotPlant('neither a page’s line of the data set nor the made-up one fits')
    return slug, changed, lines


def with_the_line_changed(slug, changed, fact, change=None, shown=None):
    """The files of a page with a line of the data set, with that line's rows of the record changed, and where `shown`
    is given its statement on the page and in the record alike."""
    repo = REPO.with_(changed)
    lines = repo.text(facts(slug)).split('\n')
    head = lines[0].split('\t')
    all_rows = [dict(zip(head, line.split('\t'))) for line in lines[1:] if line]
    was = next(r['shown'] for r in all_rows if r['fact'] == fact)
    for r in all_rows:
        if r['fact'] == fact:
            if change:
                change(r)
            if shown is not None:
                r['shown'] = shown
    out = dict(changed, **{facts(slug): as_tsv(head, all_rows)})
    if shown is not None:
        d = repo.json(app(slug))
        piece = 'data-fact="%s">%s</span>' % (html.escape(fact), html.escape(was))
        if d['part'].count(piece) != 1:
            raise CannotPlant('the statement %s does not stand once and plainly on the page of %s' % (fact, slug))
        d['part'] = d['part'].replace(piece, 'data-fact="%s">%s</span>' % (html.escape(fact), html.escape(shown)))
        out[app(slug)] = as_file(d)
    return out


HAS_BRACKETS = lambda lines: re.search(r' \([^()]+\)', lines[0]['shown']) is not None


def f_data_set_brackets_are_another_sum():
    slug, changed, lines = a_line_of_the_data_set(HAS_BRACKETS)
    shown = lines[0]['shown']
    inner = re.search(r' \(([^()]+)\)', shown).group(1)
    other = re.sub(r'\d[\d,.]*', lambda m: '%s9' % m.group(0), inner, count=1)
    return slug, with_the_line_changed(slug, changed, lines[0]['fact'], shown=shown.replace('(%s)' % inner, '(%s)' % other, 1)), 'the line %s:' % lines[0]['fact']


def f_data_set_brackets_where_no_sum_gives_any():
    """730 days are two years; 731 days are no whole years, and the line still says so in brackets."""
    slug, changed, lines = a_made_up_line()
    fact = lines[0]['fact']
    new = lines[0]['shown'].replace('730', '731')

    def cell(r):
        r['entry'], r['passage'] = r['entry'], r['passage'].replace(': 730;', ': 731;')
    return slug, with_the_line_changed(slug, changed, fact, cell, shown=new), 'the line %s:' % fact


def f_data_set_part_in_the_record():
    slug, changed, lines = a_line_of_the_data_set()
    other = next(k for k in ('size', 'nesting', 'conservation') if k != lines[0]['part'])
    return slug, with_the_line_changed(slug, changed, lines[0]['fact'], lambda r: r.update(part=other)), 'the line %s:' % lines[0]['fact']


def f_data_set_part_on_the_page():
    """The made-up line, set into another part of the page than the part of its fact; the record says the fact's part."""
    if DATASET is None:
        raise CannotPlant('the build has no module of an open data set (build/dataset)')
    its_part = DATASET.NAMED['anage-maturity'][1]
    for other in ('behaviour', 'food', 'size', 'habitat'):
        if other == its_part:
            continue
        try:
            slug, changed, lines = a_made_up_line(in_part=other)
        except CannotPlant:
            continue
        return slug, changed, 'the line %s:' % lines[0]['fact']
    raise CannotPlant('no page has a second part to set the made-up line into')


def f_data_set_names_a_person():
    slug, changed, lines = a_line_of_the_data_set()

    def person(r):
        r['passage'] = re.sub(r'; Source: [^;]*; References: ', '; Source: J. Smith, pers. comm.; References: ', r['passage'])
    out = with_the_line_changed(slug, changed, lines[0]['fact'], person)
    if 'pers. comm.' not in out[facts(slug)]:
        raise CannotPlant('the passage of the line is not written as this test knows it')
    return slug, out, 'the line %s:' % lines[0]['fact']


def f_data_set_record_says_not_read():
    slug, changed, lines = a_line_of_the_data_set()
    pattern = DATASET.fits(lines[0]['shown'], lines[0]['fact'])[0]
    return slug, with_the_line_changed(slug, changed, lines[0]['fact'], lambda r: r.update(second_reader=DATASET.NOT_READ % pattern)), 'the line %s:' % lines[0]['fact']


def f_data_set_pattern_read_on_other_words():
    """The pattern's reading is of other words than the pattern has today: a verdict on other words is no verdict."""
    slug, changed, lines = a_line_of_the_data_set()
    pattern = DATASET.fits(lines[0]['shown'], lines[0]['fact'])[0]
    read = REPO.json(check.DATASET_READINGS)
    for entry in read['patterns']:
        if entry['pattern'] == pattern:
            entry['read_sha256'] = '0' * 64
    return slug, dict(changed, **{check.DATASET_READINGS: as_file(read)}), 'the line %s:' % lines[0]['fact']


def f_data_set_words_of_no_pattern():
    slug, changed, lines = a_line_of_the_data_set()
    return slug, with_the_line_changed(slug, changed, lines[0]['fact'], shown=lines[0]['shown'].replace('AnAge lists', 'AnAge says', 1)), 'the line %s:' % lines[0]['fact']


def f_data_set_kind_of_the_line():
    slug, changed, lines = a_line_of_the_data_set()
    return slug, with_the_line_changed(slug, changed, lines[0]['fact'], lambda r: r.update(entry=r['entry'].replace('ds:anage:', 'ds:another:', 1))), 'the line %s:' % lines[0]['fact']


def f_data_set_line_behind_a_line_of_another_kind():
    """A statement that rests on Wikipedia is given a second line of the record, of the data set, behind its own: the
    made-up line's row, under that statement's name and words. A statement of the data set rests on its row alone, and
    the check looks at one at the first of its lines of that kind, wherever that line stands."""
    slug, _, lines = a_made_up_line()
    head, all_rows = rows(facts(slug))
    one = next((r for r in all_rows if r['source_kind'] == 'wikipedia' and sum(x['fact'] == r['fact'] for x in all_rows) == 1), None)
    if one is None:
        raise CannotPlant('the page of %s has no statement that rests on one line of Wikipedia’s' % slug)
    behind = dict(zip(head, (lines[0][c] for c in head)), fact=one['fact'], shown=one['shown'], part=one['part'])
    at = all_rows.index(one) + 1
    return slug, {facts(slug): as_tsv(head, all_rows[:at] + [behind] + all_rows[at:])}, 'the line %s:' % one['fact']


def f_data_set_word_of_the_box():
    """A fixed word of the line's box that neither of the build's two lists approves."""
    slug, changed, lines = a_line_of_the_data_set()
    repo = REPO.with_(changed)
    d = repo.json(app(slug))
    title = sys.modules['anage_rule'].BOX_TITLE
    piece = '<p class="kicker" data-label>%s</p>' % html.escape(title)
    if piece not in d['boxes']:
        raise CannotPlant('the box of the line is not written as this test knows it')
    d['boxes'] = d['boxes'].replace(piece, '<p class="kicker" data-label>AnAge’s own row</p>', 1)
    return slug, dict(changed, **{app(slug): as_file(d)}), 'AnAge’s own row'


def beyond_the_hashes(said):
    """The findings that are about more than a file's hash: a change in memory is always found by the hash of its file,
    and by the page no longer being the page that was taken in."""
    return [(k, w) for k, w in said if k not in ('files', 'page')]


def a_line_of_the_data_set_is_taken():
    """The other side of the faults above: a page with a line as the build's rule makes it is named for nothing but
    its hashes. So the kind is one the check knows, the words of the line's box are approved, the file names them
    for the translation, and each text of the line has its line of the record."""
    if DATASET is None:
        return True
    slug, changed, lines = a_made_up_line()
    said = beyond_the_hashes(check.problems(REPO.with_(changed), only=[slug]))
    named_for_translation = set(json.loads(changed[app(slug)])['labels'])
    rule = sys.modules['anage_rule']
    return not said and {rule.BOX_TITLE, rule.BOX_REFERENCES, rule.BOX_LINK, rule.SOURCES_LINK} <= named_for_translation


def the_data_sets_own_list_approves_its_words():
    """With the data set's list of approved words emptied the same page is named for the fixed words of the line's box:
    it is that list which approves them, and not the pages' own."""
    if DATASET is None:
        return True
    slug, changed, lines = a_made_up_line()
    said = check.problems(REPO.with_(dict(changed, **{pieces.DATASET_WORDS: ''})), only=[slug])
    return any(k == 'label' and sys.modules['anage_rule'].BOX_TITLE in w for k, w in said)


def a_map(pick=lambda bm: True):
    for slug in BIRDS:
        if not REPO.has('%s/map/%s.json' % (pieces.RECORD, NAME[slug])):         # a page whose Range draws no map
            continue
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


# ---- a Range without a map ----
# Where no sentence of a bird's article names a land that the map has, the build draws no map: the Range has its lines
# and, in the map's place, one note that a land for the map was looked for and not found, and no list for the map lies
# beside the page. Such a page is made here, in memory, of a page that has a map: the map gives way to the note as
# the build writes it, with the note's line of the record, its box and a reading of it, the map's credit leaves the
# sources and the list leaves the record. The lines of the record whose statement or text went with the map are taken
# out with it, read by the build's own reader of a page, so that what is left is a page and its record as a hand-over
# would bring them.

A_RANGE = r'<section class="part[^"]*" id="range"[^>]*>.*?</section>'
THE_MAP = r'<div class="sx-map">.*?</div>(?=<div class="sx-tile|</section>)'
THE_MAPS_CREDIT = r'<li data-source="naturalearth">[^<]*</li>'
NO_LAND = ('nomap', 'a land that the map can fill.', 'Made up for this test: the article’s sentences name no land of the map’s set.')
A_ROUND_OF_THIS_TEST = '9000'


def the_note(slug, lead):
    """The note in the map's place as the build writes it (page/sections.py, no_map), and its box."""
    fact, shown, looked = NO_LAND
    box_id, where_from = 'p-%s-%s' % (slug, fact), html.escape('Where this is from: %s' % shown)
    tile = ('<div class="sx-tile sx-l"><p class="sx-more"><span data-label>%s</span> <span class="st" data-fact="%s">%s</span><span class="tie"> '
            '<button type="button" class="i" popovertarget="%s" aria-label="%s"><span aria-hidden="true" data-label>i</span></button></span></p></div>'
            % (html.escape(lead), fact, html.escape(shown), box_id, where_from))
    box = ('<div popover id="%s" class="pop" aria-label="%s"><button type="button" class="shut" popovertarget="%s" popovertargetaction="hide" data-label>Close</button>'
           '<p class="kicker" data-label>%s</p><p class="looked" data-looked="%s">%s</p></div>'
           % (box_id, where_from, box_id, html.escape(check.build().sections.READ_NOT_FOUND), fact, html.escape(looked)))
    return tile, box


def the_notes_record(slug, d, f_head, t_head, lead):
    """The note's line of the record, its text and its reading, as the build records a note of the kind."""
    fact, shown, looked = NO_LAND
    title = re.search(r'<h2 data-label>([^<]*)</h2>', re.search(A_RANGE, d['part'], re.S).group(0))
    line = dict.fromkeys(f_head, '')
    line.update(bird=NAME[slug], page='sections/%s.html' % slug, section=html.unescape(title.group(1)), fact=fact, kind='none', shown=shown,
                note='nothing was found; read for it: %s' % looked, part='range', source_kind='none', second_reader='true (round %s)' % A_ROUND_OF_THIS_TEST)
    text = dict(zip(t_head, ('sections/%s.html' % slug, 'data-looked', fact, looked, 'made up for this test')))
    reading = {'bird': NAME[slug], 'fact': fact, 'kind': 'none', 'round': A_ROUND_OF_THIS_TEST, 'verdict': 'true',
               'line': '%s %s Read for it: %s' % (lead, shown, looked), 'key_sha256': '0' * 64, 'note': 'made up for this test'}
    return line, text, reading


def with_a_reading(slug, reading):
    """The readings of a bird with one more, in the file that holds the bird's."""
    own = '%s/%s.json' % (check.READINGS_FOLDER, NAME[slug])
    rel = own if REPO.has(own) else check.READINGS
    data = REPO.json(rel)
    data['readings'].append(reading)
    return {rel: as_file(data)}


def pruned_to_the_page(slug, changed):
    """The record of a page that was changed in memory, without the lines whose statement, text or title the page no
    longer has: what the build's own reader of a page finds on the page is what the record keeps."""
    theirs = check.build()
    _, page = check.Check(REPO.with_(changed)).page(slug)
    with tempfile.TemporaryDirectory(prefix='bird-side-test-') as folder:
        path = os.path.join(folder, slug + '.html')
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(page)
        p = theirs.first.Page(path)
    norm = theirs.first.norm
    stated = {i for i, _ in p.of('data-fact')}
    marked = {(m, v, t) for m, v, t in p.marked if m in theirs.TEXT_MARKS} | {('alt', fig, alt) for fig, alt in p.alts}
    marked |= {('map-words', i[:-2], t) for i, t in p.svg_titles if i == 'map-%s-t' % slug}
    words = {t for _, t in p.of('data-label')} | set(p.names)
    files = dict(changed)
    for rel, keeps in ((facts(slug), lambda r: r['fact'] in stated),
                       (texts(slug), lambda r: norm(r['text']) in words if r['mark'] == 'name' else (r['mark'], r['key'], norm(r['text'])) in marked)):
        head = files[rel].split('\n')[0].split('\t') if rel in files else rows(rel)[0]
        lines = [dict(zip(head, line.split('\t'))) for line in files[rel].split('\n')[1:] if line] if rel in files else rows(rel)[1]
        files[rel] = as_tsv(head, [r for r in lines if keeps(r)])
    return files


def a_page_without_a_map(says_so=True, keeps_the_list=False, keeps_the_credit=False, keeps_a_piece=False):
    """(slug, the changed files) of a page whose Range draws no map, made in memory as said above. The other names are
    the faults: a page that does not say that no land was found, one that keeps its list for the map, one whose
    sources still credit a map, and one that keeps a piece of a map (an empty legend)."""
    lead = check.build().sections.NOT_FOUND
    for slug in BIRDS:
        d = doc(slug)
        the_range = re.search(A_RANGE, d['part'], re.S)
        maps = re.findall(THE_MAP, the_range.group(0), re.S) if the_range else []
        f_head, f_rows = rows(facts(slug))
        if (len(maps) != 1 or not pieces.has_map(maps[0]) or d['part'].count(maps[0]) != 1 or len(re.findall(THE_MAPS_CREDIT, d['part'])) != 1
                or not REPO.has('%s/map/%s.json' % (pieces.RECORD, NAME[slug])) or any(r['fact'] == NO_LAND[0] or (r['kind'] == 'none' and r['part'] == 'range') for r in f_rows)):
            continue
        beside = set(re.findall(r'data-fact="([^"]+)"', the_range.group(0).replace(maps[0], '')))
        if any(r['kind'] == 'say' and r['part'] == 'range' and r['fact'] in beside for r in f_rows):          # a Range without a map has lines
            break
    else:
        raise CannotPlant('no page has a Range with a map and with lines beside it, to make a page without a map of')
    tile, box = the_note(slug, lead)
    gone = set(re.findall(r'popovertarget="([^"]+)"', maps[0]))
    d['part'] = d['part'].replace(maps[0], (tile if says_so else '') + ('<ul class="legend"></ul>' if keeps_a_piece else ''))
    if not keeps_the_credit:
        d['part'] = re.sub(THE_MAPS_CREDIT, '', d['part'])
    boxes = [b for b in re.split(r'(?=<div popover id=")', d['boxes']) if b]
    d['boxes'] = ''.join(b for b in boxes if re.match(r'<div popover id="([^"]+)"', b).group(1) not in gone) + (box if says_so else '')
    d['labels'] = pieces.fixed_words(REPO.approved_words(), d['part'], d['boxes'])
    t_head, t_rows = rows(texts(slug))
    line, text, reading = the_notes_record(slug, d, f_head, t_head, lead)
    changed = {app(slug): as_file(d)}
    if says_so:
        changed.update({facts(slug): as_tsv(f_head, f_rows + [line]), texts(slug): as_tsv(t_head, t_rows + [text])})
        changed.update(with_a_reading(slug, reading))
    if not keeps_the_list:
        changed['%s/map/%s.json' % (pieces.RECORD, NAME[slug])] = None
    return slug, pruned_to_the_page(slug, changed)


def f_no_map_and_a_list_beside_it():
    slug, changed = a_page_without_a_map(keeps_the_list=True)
    return slug, changed, 'a list for the map lies beside it'


def f_no_map_and_no_note():
    slug, changed = a_page_without_a_map(says_so=False)
    return slug, changed, 'does not say once that a land for the map was looked for and not found'


def f_no_map_and_the_note_twice():
    """The note stands in the Range a second time, with a second line of the record, as a statement of its own."""
    slug, changed = a_page_without_a_map()
    d = json.loads(changed[app(slug)])
    tile, _ = the_note(slug, check.build().sections.NOT_FOUND)
    again = tile.replace('data-fact="%s"' % NO_LAND[0], 'data-fact="%s-again"' % NO_LAND[0])
    if d['part'].count(tile) != 1:
        raise CannotPlant('the note does not stand once in the made-up page')
    d['part'] = d['part'].replace(tile, tile + again)
    head = changed[facts(slug)].split('\n')[0].split('\t')
    lines = [dict(zip(head, l.split('\t'))) for l in changed[facts(slug)].split('\n')[1:] if l]
    lines.append(dict(next(r for r in lines if r['fact'] == NO_LAND[0]), fact=NO_LAND[0] + '-again'))
    changed.update({app(slug): as_file(d), facts(slug): as_tsv(head, lines)})
    return slug, changed, 'does not say once that a land for the map was looked for and not found'


def f_no_map_and_the_maps_credit():
    slug, changed = a_page_without_a_map(keeps_the_credit=True)
    return slug, changed, 'its sources credit one'


def f_no_map_and_a_piece_of_one():
    slug, changed = a_page_without_a_map(keeps_a_piece=True)
    return slug, changed, 'holds a piece of one: class="legend"'


def f_a_map_and_the_note_that_no_land_was_found():
    """A page that draws its map, and whose Range says as well that no land was found for one."""
    slug, _ = a_map()
    d = doc(slug)
    lead = check.build().sections.NOT_FOUND
    the_range = re.search(A_RANGE, d['part'], re.S)
    f_head, f_rows = rows(facts(slug))
    t_head, t_rows = rows(texts(slug))
    if not the_range or d['part'].count(the_range.group(0)) != 1 or any(r['fact'] == NO_LAND[0] for r in f_rows):
        raise CannotPlant('the Range of %s is not written as this test knows it' % slug)
    tile, box = the_note(slug, lead)
    d['part'] = d['part'].replace(the_range.group(0), the_range.group(0)[:-len('</section>')] + tile + '</section>')
    d['boxes'] += box
    d['labels'] = pieces.fixed_words(REPO.approved_words(), d['part'], d['boxes'])
    line, text, reading = the_notes_record(slug, d, f_head, t_head, lead)
    changed = {app(slug): as_file(d), facts(slug): as_tsv(f_head, f_rows + [line]), texts(slug): as_tsv(t_head, t_rows + [text])}
    changed.update(with_a_reading(slug, reading))
    return slug, changed, 'the Range has a map, and a line of the record says that no land was found for one'


def a_page_without_a_map_is_taken():
    """The other side of the faults above: a page whose Range shows the note in the map's place, with the note's line
    of the record and no list for the map, is named for nothing but its hashes and the list that is no longer there."""
    slug, changed = a_page_without_a_map()
    return not beyond_the_hashes(check.problems(REPO.with_(changed), only=[slug]))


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


# ---- a map that no book fills, whose box lists what the bird's book names and the map does not draw ----
# A bird can have a book whose words name no land of the map's set. Its map is then filled for sentences of Wikipedia's
# alone, and the box “About this map” still lists, under “Named in the book, not drawn”, each place the book names
# with why it is not drawn. That list is the one place of such a box, beside the sentence on the mark “Wikipedia”,
# that speaks of a book. Where the repository has such a page the faults are planted on it. Where it has none, one is
# made here, in memory, of a page whose map no book fills and whose record has exact words of a book: those words
# become a place of the list, with a ground made up for this test, in the box, in the record and in the list for the
# map, and the map is drawn again by the rule, whose words for a screen reader name what is not drawn.

NOT_DRAWN_WHY = 'made up for this test: these words name no land of the map’s set'
NOT_DRAWN_FACT = 'ndmade'
A_BOOKS_CITE = r'<span data-source="(?!from\b|wikipedia\b|wikidata\b|card\b|naturalearth\b|site\b|icons\b)[a-z0-9-]+"[^>]*>[^<]*</span>'
NO_BOOK_FILLS_AND_A_LIST = lambda bm: bool(bm.get('fills')) and not BOOK_FILLS(bm) and bool(bm.get('not_drawn'))


def the_maps_box(slug, d):
    """The box “About this map” of a page, as it stands among the page's boxes."""
    box = [b for b in re.split(r'(?=<div popover id=")', d['boxes']) if b.startswith('<div popover id="p-%s-map"' % slug)]
    if len(box) != 1 or d['boxes'].count(box[0]) != 1:
        raise CannotPlant('the box “About this map” of %s is not written as this test knows it' % slug)
    return box[0]


def a_map_no_book_fills_with_its_list():
    """(slug, the changed files, the file the site is given, the box “About this map”) of a page whose map no book's
    words fill and whose box lists what the bird's book names and the map does not draw: a page of the repository as it
    is, with nothing changed, or one made in memory as said above."""
    try:
        slug, _ = a_map(NO_BOOK_FILLS_AND_A_LIST)
        d = doc(slug)
        return slug, {}, d, the_maps_box(slug, d)
    except CannotPlant:
        pass
    theirs = check.build()
    note = '<p class="mapnote" data-label>%s</p>' % html.escape(theirs.sections.MAP_WITHOUT_A_BOOK[theirs.sections.MAP_WIKIPEDIA_NOTE])
    for slug in BIRDS:
        rel = '%s/map/%s.json' % (pieces.RECORD, NAME[slug])
        if not REPO.has(rel):
            continue
        bm = REPO.json(rel)
        if not bm.get('fills') or BOOK_FILLS(bm) or bm.get('not_drawn'):
            continue
        d = doc(slug)
        f_head, f_rows = rows(facts(slug))
        words = [r for r in f_rows if r['source_kind'] == 'book' and r['kind'] == 'word' and on_page(d['part'], r)]
        cites = re.findall(A_BOOKS_CITE, d['part'] + d['boxes'])
        drawn = re.findall(r'<svg id="map-%s" class="rangemap".*?</svg>' % re.escape(slug), d['part'], re.S)
        if (words and cites and len(drawn) == 1 and d['boxes'].count(note) == 1 and re.search(A_RANGE, d['part'], re.S)
                and not any(r['fact'] == NOT_DRAWN_FACT for r in f_rows)):
            break
    else:
        raise CannotPlant('no page has a map that no book fills and exact words of a book, to make a page of that lists what its book names and the map does not draw')
    row = words[0]
    the_list = ('<p class="kicker" data-label>Named in the book, not drawn</p><ul><li>“<span class="st" data-fact="%s">%s</span>” <span data-mapnote="%s">%s.</span> %s</li></ul>'
                % (NOT_DRAWN_FACT, html.escape(row['shown'], quote=False), NOT_DRAWN_FACT, html.escape(NOT_DRAWN_WHY), cites[0]))
    bm['not_drawn'] = [{'words': row['shown'], 'why': NOT_DRAWN_WHY, 'fact': NOT_DRAWN_FACT}]
    block = pieces.base_block(REPO.text(pieces.MAP + '/base.svg'))
    d['part'] = d['part'].replace(drawn[0], theirs.sections.map_rule.render(bm, 'map-' + slug, shared_css=True).replace(block, pieces.BASE_FROM + pieces.BASE_TO))
    d['boxes'] = d['boxes'].replace(note, note + the_list)
    d['labels'] = pieces.fixed_words(REPO.approved_words(), d['part'], d['boxes'])
    title = re.search(r'<h2 data-label>([^<]*)</h2>', re.search(A_RANGE, d['part'], re.S).group(0))
    line = dict(row, fact=NOT_DRAWN_FACT, part='range', section=html.unescape(title.group(1)))
    t_head, t_rows = rows(texts(slug))
    for r in t_rows:                                      # the map in words, for a screen reader: the rule's own, of the list as it is now
        if r['mark'] == 'map-words':
            r['text'] = theirs.sections.map_rule.text_alternative(bm)
    why = dict(zip(t_head, ('sections/%s.html' % slug, 'data-mapnote', NOT_DRAWN_FACT, NOT_DRAWN_WHY + '.', 'made up for this test')))
    changed = {app(slug): as_file(d), facts(slug): as_tsv(f_head, f_rows + [line]), texts(slug): as_tsv(t_head, t_rows + [why]), rel: as_file(bm)}
    return slug, changed, d, the_maps_box(slug, d)


def box_changed(slug, changed, d, box, new_box):
    d = dict(d, boxes=d['boxes'].replace(box, new_box))
    return dict(changed, **{app(slug): as_file(d)})


def f_map_no_book_fills_speaks_of_a_book_beside_its_list():
    """The list is the one place where such a box may speak of a book: a heading of the box given the word is named."""
    slug, changed, d, box = a_map_no_book_fills_with_its_list()
    was = '<p class="kicker" data-label>How the map is made</p>'
    if box.count(was) != 1:
        raise CannotPlant('the box “About this map” of %s has not the heading “How the map is made” once' % slug)
    return slug, box_changed(slug, changed, d, box, box.replace(was, '<p class="kicker" data-label>How the book’s map is made</p>')), 'speaks of a book'


def f_map_no_book_fills_and_its_list_has_a_place_more():
    """The list in the box has as many places as the list for the map names: a place written into the box a second time."""
    slug, changed, d, box = a_map_no_book_fills_with_its_list()
    places = check.NOT_DRAWN_LIST.findall(box)
    first = re.match(r'<li>(?:(?!</?ul>).)*?</li>', places[0], re.S) if len(places) == 1 else None
    if not first or box.count(places[0]) != 1:
        raise CannotPlant('the list of what is not drawn does not stand once in the box of %s' % slug)
    return slug, box_changed(slug, changed, d, box, box.replace(places[0], first.group(0) + places[0])), 'has other places than the list of the map names'


def f_map_no_book_fills_and_its_list_is_taken_out_of_the_box():
    """The list for the map names what the book names and the map does not draw, and the box no longer lists it."""
    slug, changed, d, box = a_map_no_book_fills_with_its_list()
    whole = check.NOT_DRAWN_LIST.search(box)
    if not whole:
        raise CannotPlant('the box of %s has no list of what is not drawn' % slug)
    return slug, box_changed(slug, changed, d, box, box.replace(whole.group(0), '')), 'does not list once what the book names and the map does not draw'


def a_map_no_book_fills_may_list_what_its_book_names():
    """The other side of the three faults above: such a page, as the build makes it, is named for nothing but the
    hashes of what was changed to make it (for nothing at all where it is a page of the repository)."""
    slug, changed, _, _ = a_map_no_book_fills_with_its_list()
    return not beyond_the_hashes(check.problems(REPO.with_(changed), only=[slug]))


def the_list_is_read_as_the_builds_checker_reads_it():
    """The pattern by which the check knows the list is the one the build's own checker has (page/test_sections.py)."""
    theirs = getattr(check.build(), 'NOT_DRAWN_LIST', None)
    return theirs is not None and (theirs.pattern, theirs.flags) == (check.NOT_DRAWN_LIST.pattern, check.NOT_DRAWN_LIST.flags)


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


# ---- the search for a path of a machine, from one run of the check to the next ----
# This test runs the check once for each fault, in one process, and a fault changes one or two of the texts that were
# taken in. The check keeps what its search for a path of a machine found in a text for as long as its process runs,
# under the SHA-256 of the text's bytes, so that a text is searched once and a text with other bytes again. The six
# measures below hold that from both sides, over one sequence of runs of the check on one bird, made once: a text that
# was searched is not searched again, and what was kept is never the answer for other bytes, for another name or for
# a text that was not read. The searches are counted where they are made: while the sequence runs, a stand-in that
# counts and passes on takes the place of the check's pattern.
class CountedSearch:
    """Stands in for the check's pattern of a machine's path: counts the searches of a run, keeps the first few texts
    that were searched, and passes each search on to the pattern."""

    def __init__(self, pattern):
        self.pattern, self.count, self.texts = pattern, 0, []

    def search(self, text):
        self.count += 1
        if len(self.texts) < 8:
            self.texts.append(text)
        return self.pattern.search(text)


class ChangedUnderTheCheck(pieces.Repo):
    """The repository with one file that is another at its second read than at its first, and from then on: what a
    file is to the check when it is changed on the disk while the check runs."""

    def __init__(self, rel, first, then):
        pieces.Repo.__init__(self)
        self.rel, self.reads = rel, [first.encode('utf-8'), then.encode('utf-8')]

    def bytes(self, rel):
        if rel != self.rel:
            return pieces.Repo.bytes(self, rel)
        return self.reads.pop(0) if len(self.reads) > 1 else self.reads[0]


def the_runs_of_the_search():
    """The sequence of runs, and what each of the six statements asks of it: {'a': whether it is so, …}."""
    slug, _, rel = f_machine_path_in_a_working_list()
    readme = pieces.BUILD + '/README.md'
    others = [r for r in sorted(MANIFEST['files']) if r.startswith(pieces.BUILD + '/tools/') and r.endswith('.json') and r != rel]
    # The path is put together here, as in the faults above, and written over as many letters of the working list:
    # the text has as many bytes as before, and a memory that knew a text by its name and its length would not see it.
    path = '/' + 'home' + '/reader/scans'
    text = REPO.text(rel)
    room = re.search(r'[A-Za-z ]{%d,}' % len(path), text)
    if not others or not REPO.has(readme) or not room:
        raise CannotPlant('no second working list of the build, no README of the build, or no run of letters in %s to write a path over' % rel)
    other, planted = others[0], text[:room.start()] + path + text[room.start() + len(path):]
    # The build's README holds no path. The bytes that hold one, for it and another name in one run, are its text and a line more.
    with_a_line = REPO.text(readme) + 'Kept at %s.\n' % path
    d = doc(slug)
    own = [d['part'] + d['boxes'], REPO.text(facts(slug)), REPO.text(texts(slug))]      # what the check searches of the bird itself, in its order
    counted = CountedSearch(check.MACHINE)

    def run(changed, repo=None):
        """One run of the check on the bird: (its findings of a path, how many searches it made, the first texts it searched)."""
        counted.count, counted.texts = 0, []
        said = check.problems(repo or REPO.with_(changed), only=[slug])
        return [w for k, w in said if k == 'path'], counted.count, counted.texts

    def stops(changed):
        try:
            run(changed)
        except UnicodeDecodeError:
            return True
        return False

    def names(paths, name):
        """The one finding of a path names this file, at its beginning."""
        return len(paths) == 1 and paths[0].startswith(name + ' holds ')

    check.MACHINE = counted
    try:
        run({})
        second, third = run({}), run({})
        # Before the changed text is run: a run in which the file has the changed bytes when the check first reads it
        # and is as it is from then on. What that run searched, if it searched, is the text as it is; an answer kept
        # from it under the sum of the changed bytes would be the answer for a text that was not searched.
        changed_while_it_ran = run(None, ChangedUnderTheCheck(rel, planted, text))
        with_the_path = run({rel: planted})
        as_it_is_again = run({})
        under_another_name = run({other: planted})
        readme_alone = run({readme: planted})
        both = run({readme: with_a_line, other: with_a_line})
        # Bytes that are no UTF-8: under the working list's name, and in the next run under the README's, which is let
        # off only after its text was read and searched.
        not_utf8 = text.encode('utf-8') + b'\xff'
        unread = [stops({rel: not_utf8}), stops({readme: not_utf8})]
    finally:
        check.MACHINE = counted.pattern
    return {
        'a': second[1:] == (len(own), own) and third[1:] == (len(own), own),
        'b': (len(planted.encode('utf-8')) == len(text.encode('utf-8')) and not changed_while_it_ran[0]
              and with_the_path[1] == second[1] + 1 and with_the_path[2][len(own):] == [planted] and names(with_the_path[0], rel) and path in with_the_path[0][0]),
        'c': as_it_is_again == ([],) + second[1:],
        'd': names(under_another_name[0], other),
        'e': names(both[0], other) and names(under_another_name[0], other) and not readme_alone[0],
        'f': unread == [True, True],
    }


SEARCH_RUNS = {}


def of_the_search(statement):
    """Whether a statement of the sequence is so. The sequence is run at the first asking, and once."""
    if not SEARCH_RUNS:
        try:
            SEARCH_RUNS.update(the_runs_of_the_search())
        except CannotPlant:
            SEARCH_RUNS.update(dict.fromkeys('abcdef', False))
    return SEARCH_RUNS[statement]


def a_text_is_searched_once_a_process():
    return of_the_search('a')


def a_text_changed_at_the_same_length_is_searched():
    return of_the_search('b')


def the_text_as_it_was_is_not_judged_by_the_changed_one():
    return of_the_search('c')


def a_path_is_named_under_the_name_whose_bytes_hold_it():
    return of_the_search('d')


def a_name_that_is_let_off_lets_off_no_other():
    return of_the_search('e')


def a_text_that_cannot_be_read_stops_every_run():
    return of_the_search('f')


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
    ('the map: a map that no book fills, whose box lists what the bird’s book names and the map does not draw, speaks of a book in another place of the box', ('map',),
     f_map_no_book_fills_speaks_of_a_book_beside_its_list),
    ('the map: the same box lists a place more than the list for the map names', ('map',), f_map_no_book_fills_and_its_list_has_a_place_more),
    ('the map: the same box without its list, which the list for the map still names', ('map',), f_map_no_book_fills_and_its_list_is_taken_out_of_the_box),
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
    ('a part that stands, with its statements, marked as not written and taken out of the row of names', ('order',),
     f_part_that_stands_is_marked_as_not_written),
    ('a page without a map: a list for the map lies beside it', ('map',), f_no_map_and_a_list_beside_it),
    ('a page without a map: its Range does not say that a land for the map was looked for and not found', ('map',), f_no_map_and_no_note),
    ('a page without a map: its Range says so twice', ('map',), f_no_map_and_the_note_twice),
    ('a page without a map: its sources still credit a map', ('map',), f_no_map_and_the_maps_credit),
    ('a page without a map: a piece of a map is left on it', ('map',), f_no_map_and_a_piece_of_one),
    ('a page with its map: its Range says as well that no land was found for one', ('map',), f_a_map_and_the_note_that_no_land_was_found),
    ('the frame names another bird than the card', ('card',), f_another_birds_name),
    ('the style sheet the site serves given a rule for the site’s own page', ('markup',), f_style_sheet_reaches_the_site),
    ('the style sheet the site serves given the dark theme’s rules', ('markup',), f_dark_rules_served),
)
# The faults of a line that rests on a row of an open data set. They need the build's module of the data set, which
# comes in with the pages' build: in a repository whose build is from before it they are not planted, and the test
# says so.
DATA_SET_FAULTS = (
    ('the data set: in brackets after a figure, another number than the fixed sum of its cell', ('source',), f_data_set_brackets_are_another_sum),
    ('the data set: a second unit in brackets where no sum gives one', ('source',), f_data_set_brackets_where_no_sum_gives_any),
    ('the data set: the record has the fact in another part than the part of its kind', ('source',), f_data_set_part_in_the_record),
    ('the data set: the statement stands in another part of the page than the part of its fact', ('source',), f_data_set_part_on_the_page),
    ('the data set: the record writes out a “Source” that names a person', ('source',), f_data_set_names_a_person),
    ('the data set: the record says that the line’s pattern was not read', ('reading',), f_data_set_record_says_not_read),
    ('the data set: the pattern’s reading is of other words than the pattern has today', ('reading',), f_data_set_pattern_read_on_other_words),
    ('the data set: a line that has not the words of a pattern of its fact', ('source',), f_data_set_words_of_no_pattern),
    ('the data set: a line whose entry is no place of the data set', ('source',), f_data_set_kind_of_the_line),
    ('the data set: a line of the data set behind a line of another kind, for one statement', ('source',), f_data_set_line_behind_a_line_of_another_kind),
    ('the data set: a fixed word of the line’s box that neither of the build’s lists approves', ('label',), f_data_set_word_of_the_box),
)
if DATASET is not None:
    FAULTS += DATA_SET_FAULTS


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
    ('a page with a line of an open data set, as the build’s rule makes one, is named for nothing but its hashes, and its file names the words of the '
     'line’s box for the translation', a_line_of_the_data_set_is_taken),
    ('with the data set’s own list of approved words emptied, such a page is named for the fixed words of the line’s box', the_data_sets_own_list_approves_its_words),
    ('a page whose Range shows, in the map’s place, the note that no land was found for the map, with the note’s line of the record and no list '
     'for the map beside it, is named for nothing but its hashes', a_page_without_a_map_is_taken),
    ('a page whose map no book fills, and whose box “About this map” lists what the bird’s book names and the map does not draw, is named for '
     'nothing but its hashes', a_map_no_book_fills_may_list_what_its_book_names),
    ('the check reads that list by the pattern of the build’s own checker', the_list_is_read_as_the_builds_checker_reads_it),
)
# What the check keeps of its search for a path of a machine from one run to the next of one process (the sequence of
# runs above, made once for the six of them).
MEASURES += (
    ('a text that was searched for a path of a machine is not searched again in the same process: after one run of the repository as it is, a second run '
     'and a third search the bird’s own three texts and no other', a_text_is_searched_once_a_process),
    ('a text changed to hold a path of a machine, with as many bytes as before, is searched: one search more, and one finding of a path, which names that '
     'file and holds the path; and so it is after a run in which the file had those bytes when it was first read and was as it is when it was searched',
     a_text_changed_at_the_same_length_is_searched),
    ('the repository as it is, run after that, is searched as before the change and is named for no path', the_text_as_it_was_is_not_judged_by_the_changed_one),
    ('the changed text’s bytes under another text’s name, the first text as it is, are named once: under the other name', a_path_is_named_under_the_name_whose_bytes_hold_it),
    ('a name that is let off lets off no other: the build’s README and another text with the same bytes, which hold a path, are named once in one run, '
     'under the other name; and the other text in one run, then the README alone with the same bytes in the next, are named once and then not at all',
     a_name_that_is_let_off_lets_off_no_other),
    ('a text that cannot be read as UTF-8 stops the run, and so do the same bytes in the next run, under the name of the build’s README, which is let off',
     a_text_that_cannot_be_read_stops_every_run),
)


# ---- a page that shows no status ----
# Where Wikidata's item gives a bird no Red List status with a reference, the build writes none: the Conservation part
# says so in fixed words of the build's, in a tile of its own, and the record has, in the place of the status's line,
# one line that none was found. No page of the repository need be such a page: one is made here, in memory, of a page
# that shows a status, in the build's own words (the names of page/sections.py) and by the generator's own lines, read
# from the repository's copy of the build. The status's tile gives way to the tile the generator writes for such a
# page, with the item, its address as it stood and the day as the page's own box of the status has them; the status's
# box gives way to the note's; the record gets the note's line, its text and a reading of it; and the lines of the
# record whose statement or text went with the status are taken out, read by the build's own reader of a page.
#
# What was read for the status is said in one of the build's wordings, by what the pinned item has: no statement of a
# status, one that names no source, or none but of a rank that is not to be used (page/sections.py, NO_STATUS_LOOKED;
# the generator picks one in wd_status). The wordings are read from the repository's copy of the build when the test
# runs, and none is typed here: the page is made once for each, and the measure and every fault below are tried on
# the page of each wording, named with it. A wording that a newer build brings is tried by the same list.

NO_STATUS_FACT = 'nostatus'
THE_STATUS_TILE = r'<div class="sx-tile sx-status" data-status="[^"]*">.*?</div>'
THE_TILE_BEGINS, THE_I_BEGINS = '<div class="sx-tile sx-status" data-status="none">', '<span class="tie">'
ITS_ITEM = r'<a href="(https://www\.wikidata\.org/w/index\.php\?title=(Q\d+)&amp;oldid=\d+)" data-label>([^<]*)</a>'
_WITHOUT_A_STATUS = {}
WORDINGS = tuple(check.build().sections.NO_STATUS_LOOKED)


def the_generators_line(file, begins):
    """A line of the build's generator that writes markup, read from the repository's copy of the build: the one
    string of the file that begins so, as Python reads it."""
    import ast
    found = re.findall(r"'%s[^'\n]*'" % re.escape(begins), REPO.text('%s/page/%s' % (pieces.BUILD, file)))
    if len(found) != 1:
        raise CannotPlant('the build’s %s has not one line that begins %s' % (file, begins))
    return ast.literal_eval(found[0])


def a_page_without_a_status(wording):
    """(slug, the changed files, what it was made with) of a page that shows no status, made in memory as said above,
    with what was read for it said in one of the build's wordings. What it was made with: the tile, the note's box,
    the item, what was read, the row of the status that left the record, the tile and the box of the status that
    left the page."""
    if wording in _WITHOUT_A_STATUS:
        slug, changed, made = _WITHOUT_A_STATUS[wording]
        return slug, dict(changed), dict(made)
    sections, E = check.build().sections, html.escape
    tile_line, i_line = the_generators_line('sections.py', THE_TILE_BEGINS), the_generators_line('make.py', THE_I_BEGINS)
    for slug in BIRDS:
        d = doc(slug)
        f_head, f_rows = rows(facts(slug))
        status = [r for r in f_rows if r['kind'] == 'wd' and r['entry'] == 'wd:P141']
        tiles = re.findall(THE_STATUS_TILE, d['part'], re.S)
        if len(status) != 1 or len(tiles) != 1 or d['part'].count(tiles[0]) != 1:
            continue
        boxes = [b for b in re.split(r'(?=<div popover id=")', d['boxes']) if b]
        box = [b for b in boxes if b.startswith('<div popover id="p-%s-%s"' % (slug, status[0]['fact']))]
        title = re.match(r'<div class="sx-tile sx-status" data-status="[^"]*">(<p class="kicker" data-label>[^<]*</p>)', tiles[0])
        link = re.search(ITS_ITEM, box[0]) if len(box) == 1 else None
        day = re.search(r'Wikidata, item %s, as it stood on (\d{1,2} [A-Z][a-z]+ \d{4})\.' % link.group(2), box[0]) if link else None
        # a tile that holds the status alone (no second line of the article's, no words of a tie), on a page none of
        # whose own lines speaks of a status: such a line may not stand on a page that shows none
        if (title and day and 'sx-also' not in tiles[0] and 'sx-tie' not in tiles[0] and d['boxes'].count(box[0]) == 1
                and not any(r['fact'].startswith(NO_STATUS_FACT) or (r['kind'] == 'say' and sections.STATUS_SENTENCE.search(r['shown'])) for r in f_rows)):
            break
    else:
        raise CannotPlant('no page shows a status in a tile of its own, with its box, to make a page without a status of')
    fact, item = NO_STATUS_FACT, link.group(2)
    looked = sections.NO_STATUS_LOOKED[wording] % (item, day.group(1))
    words = sections.NO_STATUS.split()
    box_id, name = 'p-%s-%s' % (slug, fact), E('Where this is from: ' + ' '.join(words[:7]) + ('…' if len(words) > 7 else ''))      # page/make.py, info
    note = '<span class="st" data-fact="%s">%s</span>%s' % (fact, E(sections.NO_STATUS), i_line % (box_id, name, 'i'))
    tile = tile_line % (title.group(1), note, '<span data-label>%s</span>' % E(sections.NO_STATUS_FROM), link.group(1), link.group(3))
    its_box = ('<div popover id="%s" class="pop" aria-label="%s"><button type="button" class="shut" popovertarget="%s" popovertargetaction="hide" data-label>Close</button>'
               '<p class="kicker" data-label>%s</p><p class="looked" data-looked="%s">%s</p></div>' % (box_id, name, box_id, E(sections.READ_NOT_FOUND), fact, E(looked)))
    d['part'] = d['part'].replace(tiles[0], tile)
    d['boxes'] = d['boxes'].replace(box[0], '') + its_box
    d['labels'] = pieces.fixed_words(REPO.approved_words(), d['part'], d['boxes'])
    line = dict.fromkeys(f_head, '')
    line.update(bird=NAME[slug], page='sections/%s.html' % slug, section=status[0]['section'], fact=fact, kind='none', shown=sections.NO_STATUS,
                note='nothing was found; read for it: %s' % looked, part='conservation', source_kind='none', second_reader='true (round %s)' % A_ROUND_OF_THIS_TEST)
    t_head, t_rows = rows(texts(slug))
    text = dict(zip(t_head, ('sections/%s.html' % slug, 'data-looked', fact, looked, 'made up for this test')))
    reading = {'bird': NAME[slug], 'fact': fact, 'kind': 'none', 'round': A_ROUND_OF_THIS_TEST, 'verdict': 'true',
               'line': '%s %s Read for it: %s' % (sections.NOT_FOUND, sections.NO_STATUS, looked), 'key_sha256': '0' * 64, 'note': 'made up for this test'}
    changed = {app(slug): as_file(d), facts(slug): as_tsv(f_head, [r for r in f_rows if r is not status[0]] + [line]), texts(slug): as_tsv(t_head, t_rows + [text])}
    changed.update(with_a_reading(slug, reading))
    made = {'tile': tile, 'box': its_box, 'item': item, 'looked': looked, 'status': status[0], 'its tile': tiles[0], 'its box': box[0]}
    _WITHOUT_A_STATUS[wording] = (slug, pruned_to_the_page(slug, changed), made)
    return a_page_without_a_status(wording)


def in_other_words(looked):
    """What was read for a status, in words that are not the build's: the words of its wording, after the item and the
    day, with one word of them changed. Written from the wording, whichever it is; the outcome is no wording of the
    build's."""
    before, colon, after = looked.partition(': ')
    now = before + colon + after.replace('statement', 'entry', 1)
    wordings = check.build().sections.NO_STATUS_LOOKED.values()
    if now == looked or any(re.fullmatch(check.as_pattern(words, r'Q\d+', check.A_DAY), now) for words in wordings):
        raise CannotPlant('the build’s words for what was read have no word that this test changes, or are another wording of the build’s when it is changed')
    return now


def lines_in(changed, rel):
    """(the head, the lines) of a file of the record as a page changed in memory has it."""
    head = changed[rel].split('\n')[0].split('\t')
    return head, [dict(zip(head, line.split('\t'))) for line in changed[rel].split('\n')[1:] if line]


def on_the_made_page(slug, changed, old, new, key='part'):
    """The files of a page changed in memory, with one piece of its part (or of its boxes) changed once more."""
    d = json.loads(changed[app(slug)])
    if d[key].count(old) != 1:
        raise CannotPlant('“%s” does not stand once in the %s of the made-up page' % (old[:50], key))
    d[key] = d[key].replace(old, new)
    return dict(changed, **{app(slug): as_file(d)})


def in_the_made_record(slug, changed, fact, change, rel=None):
    rel = rel or facts(slug)
    head, lines = lines_in(changed, rel)
    hit = [r for r in lines if r['fact' if rel == facts(slug) else 'key'] == fact]
    if not hit:
        raise CannotPlant('the made-up page has no line %s' % fact)
    for r in hit:
        change(r)
    return dict(changed, **{rel: as_tsv(head, lines)})


def f_no_status_and_a_status_in_the_record(wording):
    slug, changed, made = a_page_without_a_status(wording)
    head, lines = lines_in(changed, facts(slug))
    return slug, dict(changed, **{facts(slug): as_tsv(head, lines + [made['status']])}), 'a status, read from Wikidata, and a line in the build’s words that Wikidata gives none'


def f_no_status_tile_and_the_status_in_the_record(wording):
    """The page shows the tile that says none, and the record still has the status and no line that none was found."""
    slug, changed, made = a_page_without_a_status(wording)
    head, lines = lines_in(changed, facts(slug))
    kept = as_tsv(head, [r for r in lines if r['fact'] != NO_STATUS_FACT] + [made['status']])
    return slug, dict(changed, **{facts(slug): kept}), 'the page says that Wikidata gives no status with a reference, and its record has the status'


def f_a_status_and_the_tile_that_says_none(wording):
    """A page that shows its status, as the repository has it, and beside it the tile that says that Wikidata gives none."""
    slug, _, made = a_page_without_a_status(wording)
    d = doc(slug)
    d['part'] = d['part'].replace(made['its tile'], made['its tile'] + made['tile'])
    d['boxes'] += made['box']
    return slug, {app(slug): as_file(d)}, 'the page says that Wikidata gives no status with a reference, and its record has the status'


def f_neither_a_status_nor_the_words_that_none_was_found(wording):
    slug, changed, made = a_page_without_a_status(wording)
    changed = on_the_made_page(slug, on_the_made_page(slug, changed, made['tile'], ''), made['box'], '', key='boxes')
    for rel, name in ((facts(slug), 'fact'), (texts(slug), 'key')):
        head, lines = lines_in(changed, rel)
        changed[rel] = as_tsv(head, [r for r in lines if r[name] != NO_STATUS_FACT])
    return slug, changed, 'not one status, read from Wikidata, and no line in the build’s words that Wikidata gives none'


def f_no_status_words_changed_on_both(wording):
    """Words near the build's, on the page and in the record alike: they are not the build's, so the page says nothing of a status."""
    slug, changed, _ = a_page_without_a_status(wording)
    was, now = check.build().sections.NO_STATUS, 'Wikidata gives no status.'
    changed = on_the_made_page(slug, changed, 'data-fact="%s">%s</span>' % (NO_STATUS_FACT, html.escape(was)), 'data-fact="%s">%s</span>' % (NO_STATUS_FACT, now))
    return slug, in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(shown=now)), 'not one status, read from Wikidata, and no line in the build’s words that Wikidata gives none'


def f_no_status_words_changed_on_the_page(wording):
    slug, changed, _ = a_page_without_a_status(wording)
    was = 'data-fact="%s">%s</span>' % (NO_STATUS_FACT, html.escape(check.build().sections.NO_STATUS))
    return slug, on_the_made_page(slug, changed, was, 'data-fact="%s">Wikidata gives no status.</span>' % NO_STATUS_FACT), 'the tile does not say in the build’s words that Wikidata gives none (%s)' % NO_STATUS_FACT


def f_no_status_without_where_it_was_looked_for(wording):
    slug, changed, _ = a_page_without_a_status(wording)
    line = '<span data-label>%s</span> ' % html.escape(check.build().sections.NO_STATUS_FROM)
    return slug, on_the_made_page(slug, changed, line, ''), 'the tile does not say that it was looked for on Wikidata alone'


def f_no_status_links_another_item(wording):
    slug, changed, made = a_page_without_a_status(wording)
    other = 'Q%d' % (int(made['item'][1:]) + 1)
    link = re.search(ITS_ITEM, made['tile']).group(0)
    return slug, on_the_made_page(slug, changed, link, link.replace('title=%s&amp;' % made['item'], 'title=%s&amp;' % other)), 'does not link the item the record says was read (%s)' % made['item']


def f_no_status_another_item_in_the_record(wording):
    slug, changed, made = a_page_without_a_status(wording)
    other = 'Q%d' % (int(made['item'][1:]) + 1)
    return slug, in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(note=r['note'].replace('item %s,' % made['item'], 'item %s,' % other))), \
        'does not link the item the record says was read (%s)' % other


def f_no_status_and_a_line_that_states_one(wording):
    """A line of the page's own, on the page and in the record alike, given words that state a status."""
    slug, changed, _ = a_page_without_a_status(wording)
    part = json.loads(changed[app(slug)])['part']
    lines = lines_in(changed, facts(slug))[1]
    for r in lines:
        piece = on_page(part, r)
        if r['kind'] == 'say' and piece and sum(1 for x in lines if x['fact'] == r['fact']) == 1:
            break
    else:
        raise CannotPlant('the made-up page has no line of its own that stands once and plainly')
    now = 'It is listed as endangered on the Red List.'
    changed = on_the_made_page(slug, changed, piece, 'data-fact="%s">%s</span>' % (r['fact'], now))
    return slug, in_the_made_record(slug, changed, r['fact'], lambda x: x.update(shown=now)), 'no status: the line %s of the page states a status' % r['fact']


def f_no_status_a_second_line_of_the_record(wording):
    slug, changed, _ = a_page_without_a_status(wording)
    head, lines = lines_in(changed, facts(slug))
    again = dict(next(r for r in lines if r['fact'] == NO_STATUS_FACT), fact=NO_STATUS_FACT + '-again')
    return slug, dict(changed, **{facts(slug): as_tsv(head, lines + [again])}), 'no status: not one line of the record, in the Conservation part, that none was found'


def f_no_status_line_in_another_part(wording):
    slug, changed, _ = a_page_without_a_status(wording)
    return slug, in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(part='sources')), 'no status: not one line of the record, in the Conservation part, that none was found'


def f_no_status_tile_marked_with_a_status(wording):
    slug, changed, _ = a_page_without_a_status(wording)
    return slug, on_the_made_page(slug, changed, THE_TILE_BEGINS, THE_TILE_BEGINS.replace('"none"', '"least concern"')), 'has not one tile of the status, marked “none”'


def f_no_status_and_what_a_status_means(wording):
    slug, changed, _ = a_page_without_a_status(wording)
    sections = check.build().sections
    line = '<p class="whose"><span data-label>%s</span>' % html.escape(sections.NO_STATUS_FROM)
    means = '<p class="sx-means"><span data-label>%s</span></p>' % html.escape(sections.STATUS_MEANS['least concern'])
    return slug, on_the_made_page(slug, changed, line, means + line), 'the page says what a status means'


def f_no_status_and_more_in_the_tile(wording):
    """A line more in the tile, of fixed words that the pages' list approves: the tile is the build's lines and nothing else."""
    slug, changed, made = a_page_without_a_status(wording)
    title = re.search(r'<p class="kicker" data-label>[^<]*</p>', made['tile']).group(0)
    line = '<p class="whose"><span data-label>%s</span>' % html.escape(check.build().sections.NO_STATUS_FROM)
    return slug, on_the_made_page(slug, changed, line, title.replace('class="kicker"', 'class="sx-statusword"') + line), 'the tile is not written as the build writes it'


def f_no_status_and_an_i_named_by_other_words(wording):
    """The “i” of the note is named, for a screen reader, by other words than the note's own."""
    slug, changed, made = a_page_without_a_status(wording)
    name = re.search(r'<button type="button" class="i" popovertarget="[^"]*" aria-label="([^"]*)">', made['tile'])
    return slug, on_the_made_page(slug, changed, name.group(0), name.group(0).replace(name.group(1), 'Where this is from: Endangered')), 'the tile is not written as the build writes it'


def f_no_status_and_a_box_that_says_other_words(wording):
    """What was read for it, changed in the note's box and in the record's text of the box alike, and not in the record's line."""
    slug, changed, made = a_page_without_a_status(wording)
    now = in_other_words(made['looked'])
    changed = on_the_made_page(slug, changed, '>%s</p>' % html.escape(made['looked']), '>%s</p>' % html.escape(now), key='boxes')
    return slug, in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(text=now), rel=texts(slug)), \
        'no status: no box of the page says what the line %s of the record says was read for it' % NO_STATUS_FACT


def a_tile_without_a_mark(made, opens='<div class="sx-tile sx-status">'):
    """A second tile of the status: an element of the status's class that holds the tile's small title and nothing else."""
    return opens + re.search(r'<p class="kicker" data-label>[^<]*</p>', made['tile']).group(0) + '</div>'


def a_second_tile(opens, in_the_box=False):
    """A fault: such a tile after the tile that says none, or in the note's box; its tag written in one way or another."""
    def plant(wording):
        slug, changed, made = a_page_without_a_status(wording)
        if in_the_box:
            changed = on_the_made_page(slug, changed, made['box'], made['box'][:-len('</div>')] + a_tile_without_a_mark(made, opens) + '</div>', key='boxes')
        else:
            changed = on_the_made_page(slug, changed, made['tile'], made['tile'] + a_tile_without_a_mark(made, opens))
        return slug, changed, 'has not one tile of the status, marked “none”'
    return plant


def the_tile_in_another_part(leaving=lambda made: ''):
    """A fault: the tile that says none stands in another part than the Conservation part, as that part's first thing;
    where it stood, nothing is left, or what the fault leaves there."""
    def plant(wording):
        slug, changed, made = a_page_without_a_status(wording)
        other = re.search(r'<section class="part[^"]*" id="(?!conservation")[a-z]+"[^>]*>', json.loads(changed[app(slug)])['part'])
        if not other:
            raise CannotPlant('the made-up page has no part but its Conservation part')
        changed = on_the_made_page(slug, changed, made['tile'], leaving(made))
        return slug, on_the_made_page(slug, changed, other.group(0), other.group(0) + made['tile']), 'has not one tile of the status, marked “none”, in its Conservation part'
    return plant


def an_i_named(name):
    """A fault: the “i” of the note is named by a beginning of the note's words, by none of them, or by more than them."""
    def plant(wording):
        slug, changed, made = a_page_without_a_status(wording)
        was = re.search(r'<button type="button" class="i" popovertarget="[^"]*" aria-label="([^"]*)">', made['tile'])
        if html.escape(name) == was.group(1):
            raise CannotPlant('the “i” of the made-up page is named so already')
        return slug, on_the_made_page(slug, changed, was.group(0), was.group(0).replace(was.group(1), html.escape(name))), 'the tile is not written as the build writes it'
    return plant


def in_the_tile(place, word='Close'):
    """A fault: a fixed word of the tile gives way to another fixed word of the pages' list, one that this page shows
    elsewhere, so that the page's list of its fixed words stays what it is and the tile alone can say it."""
    def plant(wording):
        slug, changed, made = a_page_without_a_status(wording)
        was = [m for m in re.finditer(place, made['tile'])]
        if len(was) != 1 or 'data-label>%s</' % word not in made['box'] or was[0].group(1) == word:
            raise CannotPlant('the tile does not hold such a fixed word once, or the page does not show the word “%s” elsewhere' % word)
        now = made['tile'][:was[0].start(1)] + word + made['tile'][was[0].end(1):]
        return slug, on_the_made_page(slug, changed, made['tile'], now), 'the tile is not written as the build writes it'
    return plant


def f_no_status_and_what_was_read_in_other_words(wording):
    """What was read for it in words that are not the build's, in the record's line, in the record's text of the box and
    in the box alike: the three agree, and the record's line is held to the build's words."""
    slug, changed, made = a_page_without_a_status(wording)
    now = in_other_words(made['looked'])
    changed = on_the_made_page(slug, changed, '>%s</p>' % html.escape(made['looked']), '>%s</p>' % html.escape(now), key='boxes')
    changed = in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(text=now), rel=texts(slug))
    return slug, in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(note=r['note'].replace(made['looked'], now))), \
        'no status: the line %s of the record does not say in the build’s words what was read for one' % NO_STATUS_FACT


def f_no_status_note_begins_in_other_words(wording):
    """The record's note has the build's words for what was read, after other words than the record's for a thing not found."""
    slug, changed, made = a_page_without_a_status(wording)
    return slug, in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(note='it was looked for; read for it: %s' % made['looked'])), \
        'no status: the line %s of the record does not say in the build’s words what was read for one' % NO_STATUS_FACT


def a_line_on_a_status(words):
    """A fault: a line in fixed words of the build's about a status that was read, written into the tile that says none."""
    def plant(wording):
        slug, changed, _ = a_page_without_a_status(wording)
        sections = check.build().sections
        line = '<p class="whose"><span data-label>%s</span>' % html.escape(sections.NO_STATUS_FROM)
        return slug, on_the_made_page(slug, changed, line, '<p class="sx-also"><span data-label>%s</span></p>' % html.escape(words(sections)) + line), 'the page says what a status means'
    return plant


def a_status_and(more):
    """A fault: a page that shows its status, as the repository has it, and in the tile of its status one thing of a
    page that shows none."""
    def plant(wording):
        slug, _, made = a_page_without_a_status(wording)
        d = doc(slug)
        now = more(made['its tile'], check.build().sections)
        if now == made['its tile']:
            raise CannotPlant('the tile of the status is not written as this test knows it')
        d['part'] = d['part'].replace(made['its tile'], now)
        return slug, {app(slug): as_file(d)}, 'the page says that Wikidata gives no status with a reference, and its record has the status'
    return plant


def f_no_status_line_read_from_wikidata(wording):
    slug, changed, _ = a_page_without_a_status(wording)
    return slug, in_the_made_record(slug, changed, NO_STATUS_FACT, lambda r: r.update(source_kind='wikidata')), 'no status: not one line of the record, in the Conservation part, that none was found'


def f_no_status_and_the_year_of_a_status(wording):
    """The line that gives the year of a status, as the page had it in its status's tile, written into the tile that says none."""
    slug, changed, made = a_page_without_a_status(wording)
    year = re.search(r'<span data-wd="wd:P141:year">[^<]*</span>', made['its tile'])
    line = '<p class="whose"><span data-label>%s</span>' % html.escape(check.build().sections.NO_STATUS_FROM)
    if not year:
        raise CannotPlant('the tile of the status that the made-up page lost gives no year')
    return slug, on_the_made_page(slug, changed, line, '<p class="whose">%s</p>' % year.group(0) + line), 'the page says what a status means, where one was read or of which year it is'


def f_no_status_and_a_tie_of_a_status(wording):
    """The line that says where a status was read, tied to Wikidata's statement of one, as the page had it in the box of
    its status, written into the note's box."""
    slug, changed, made = a_page_without_a_status(wording)
    tie = re.search(r'<span data-source="wikidata" data-of="wd:P141">[^<]*</span>', made['its box'])
    if not tie:
        raise CannotPlant('the box of the status that the made-up page lost has no line tied to Wikidata’s statement')
    return slug, on_the_made_page(slug, changed, made['box'], made['box'][:-len('</div>')] + '<p class="src">%s</p></div>' % tie.group(0), key='boxes'), \
        'the page says what a status means, where one was read or of which year it is'


def a_page_without_a_status_is_taken(wording):
    """The other side of the faults below: a page that says in the build's words, in the tile the generator writes for
    it, that Wikidata gives no status with a reference, with the note's line of the record and no line of a status,
    is named for nothing but its hashes."""
    slug, changed, _ = a_page_without_a_status(wording)
    return not beyond_the_hashes(check.problems(REPO.with_(changed), only=[slug]))


def the_tile_is_read_by_the_generators_own_lines():
    """The form by which the check knows the tile, and the “i” in it, are the lines of the repository's copy of the generator."""
    return (check.NO_STATUS_TILE, check.THE_I_OF_A_NOTE) == (the_generators_line('sections.py', THE_TILE_BEGINS), the_generators_line('make.py', THE_I_BEGINS))


def the_i_is_named_as_the_generator_names_it():
    """The check's name of an “i” against the line of the repository's copy of the generator that names an “i” and its
    box (page/make.py, info), for a statement of one word, of seven, of eight and of twelve."""
    lines = re.findall(r"^ +name = ('Where this is from: ' \+ .+)$", REPO.text('%s/page/make.py' % pieces.BUILD), re.M)
    if len(lines) != 1:
        raise CannotPlant('the build’s make.py has not one line that names an “i” and its box')
    several = (['one'], list('abcdefg'), list('abcdefgh'), ['w%d' % n for n in range(12)])
    # the line is the repository's own, of a file this test loads and runs as it is (check.build())
    return all(check.name_of_an_i(' '.join(of)) == eval(lines[0], {'__builtins__': {}, 'len': len}, {'of': of}) for of in several)


def the_tiles_fixed_words_are_the_generators():
    """The tile's small title, the words of its link and the letter of an “i”, which the check knows the tile by, are
    what the repository's copy of the generator fills its two lines with, as Python reads the two files."""
    import ast

    def filled(file, line):
        with_it = [n.right for n in ast.walk(ast.parse(REPO.text('%s/page/%s' % (pieces.BUILD, file))))
                   if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Mod) and isinstance(n.left, ast.Constant) and n.left.value == line]
        if len(with_it) != 1 or not isinstance(with_it[0], ast.Tuple):
            raise CannotPlant('the build’s %s does not fill its line once: %s' % (file, line[:50]))
        return [ast.unparse(e) for e in with_it[0].elts]

    return (filled('sections.py', check.NO_STATUS_TILE) == ["self.L(%r, 'p', 'kicker')" % check.THE_STATUS_TITLE, 'note', 'self.L(NO_STATUS_FROM)',
                                                             "E(self.wds['permalink'])", 'E(self._label(%r))' % check.SEE_THE_ITEM]
            and filled('make.py', check.THE_I_OF_A_NOTE) == ['pid', 'E(name)', 'self._label(%r)' % check.THE_I])


def the_pages_of_the_wordings_differ_in_what_was_read_alone():
    """The build has one wording or more, and the page made for each is the page made for the first with other words
    for what was read: in the record's note, in the record's text of the note's box, in the box and in the reading, and
    in no other place. Each says the words of its own wording."""
    sections = check.build().sections
    if not WORDINGS or len(set(sections.NO_STATUS_LOOKED.values())) != len(WORDINGS):
        return False
    slug, first, made = a_page_without_a_status(WORDINGS[0])
    for wording in WORDINGS:
        its_slug, changed, its = a_page_without_a_status(wording)
        said = re.fullmatch(check.as_pattern(sections.NO_STATUS_LOOKED[wording], r'Q\d+', check.A_DAY), its['looked'])
        if its_slug != slug or not said or sorted(changed) != sorted(first):
            return False
        if any(changed[rel].replace(its['looked'], made['looked']).replace(html.escape(its['looked']), html.escape(made['looked'])) != first[rel] for rel in first):
            return False
    return True


# The faults of a page that shows no status: what is planted, the kinds of finding that must name it, and how, for the
# page of one wording.
NO_STATUS_FAULTS = (
    ('the record has the line that none was found and a status as well', ('source',), f_no_status_and_a_status_in_the_record),
    ('the page shows the tile that says none, and the record has the status and no line that none was found', ('source',),
     f_no_status_tile_and_the_status_in_the_record),
    ('a page that shows its status, with the tile that says none beside it', ('source',), f_a_status_and_the_tile_that_says_none),
    ('a page that shows its status, and the tile of the status is marked “none”', ('source',),
     a_status_and(lambda tile, sections: re.sub(r'data-status="[^"]*"', 'data-status="none"', tile, count=1))),
    ('a page that shows its status, and in the tile the words that Wikidata gives none', ('source',),
     a_status_and(lambda tile, sections: tile.replace('<p class="whose">', '<p class="sx-also">%s</p><p class="whose">' % html.escape(sections.NO_STATUS), 1))),
    ('a page that shows its status, and in the tile the line that it was looked for on Wikidata alone', ('source',),
     a_status_and(lambda tile, sections: tile.replace('<p class="whose">', '<p class="sx-also"><span data-label>%s</span></p><p class="whose">' % html.escape(sections.NO_STATUS_FROM), 1))),
    ('neither a status nor the words that none was found', ('source',), f_neither_a_status_nor_the_words_that_none_was_found),
    ('the words that none was found changed on the page and in the record alike', ('source',), f_no_status_words_changed_on_both),
    ('the words that none was found changed in the tile', ('source',), f_no_status_words_changed_on_the_page),
    ('the line that it was looked for on Wikidata alone taken out of the tile', ('source',), f_no_status_without_where_it_was_looked_for),
    ('the tile links another item than the line of the record names', ('source',), f_no_status_links_another_item),
    ('another item named in the line of the record', ('source',), f_no_status_another_item_in_the_record),
    ('a line of the page’s own states a status', ('source',), f_no_status_and_a_line_that_states_one),
    ('a second line of the record that none was found', ('source',), f_no_status_a_second_line_of_the_record),
    ('the line that none was found stands in another part of the record', ('source',), f_no_status_line_in_another_part),
    ('the tile marked with a status', ('source',), f_no_status_tile_marked_with_a_status),
    ('a line on what a status means written into the tile', ('source',), f_no_status_and_what_a_status_means),
    ('a line more in the tile, of words the pages’ list approves', ('source',), f_no_status_and_more_in_the_tile),
    ('the “i” of the note named by other words than the note’s', ('source',), f_no_status_and_an_i_named_by_other_words),
    ('the note’s box says other words than the line of the record says were read', ('source',), f_no_status_and_a_box_that_says_other_words),
    ('what was read for it in other words than the build’s, in the record’s line, its text of the box and the box alike', ('source',),
     f_no_status_and_what_was_read_in_other_words),
    ('the record’s note has the build’s words for what was read after another beginning than the record’s', ('source',),
     f_no_status_note_begins_in_other_words),
    ('the line that none was found is said to be read from Wikidata', ('source',), f_no_status_line_read_from_wikidata),
    ('a second tile of the status after the tile, without a mark', ('source',), a_second_tile('<div class="sx-tile sx-status">')),
    ('such a second tile with another attribute', ('source',), a_second_tile('<div class="sx-tile sx-status" data-status-was="endangered">')),
    ('such a second tile with its classes in another order', ('source',), a_second_tile('<div class="sx-status sx-tile">')),
    ('such a second tile with its classes in other quotes', ('source',), a_second_tile("<div class='sx-tile sx-status'>")),
    ('such a second tile in the note’s box', ('source',), a_second_tile('<div class="sx-tile sx-status">', in_the_box=True)),
    ('the tile stands in another part than the Conservation part', ('source',), the_tile_in_another_part()),
    ('the tile stands in another part, and a tile without a mark is left in the Conservation part', ('source',),
     the_tile_in_another_part(a_tile_without_a_mark)),
    ('the “i” of the note named by the first letter of the note’s words', ('source',), an_i_named('Where this is from: W')),
    ('the “i” named by the note’s first three words', ('source',), an_i_named('Where this is from: Wikidata gives no')),
    ('the “i” named by the note’s first four words and “…”', ('source',), an_i_named('Where this is from: Wikidata gives no status…')),
    ('the “i” named by “…” alone', ('source',), an_i_named('Where this is from: …')),
    ('the “i” named by the note’s words and “…” after them', ('source',), an_i_named('Where this is from: Wikidata gives no status with a reference.…')),
    ('the tile’s small title is another fixed word of the page', ('source',),
     in_the_tile(r'<p class="kicker" data-label>([^<]*)</p>')),
    ('the words of the tile’s link are another fixed word of the page', ('source',), in_the_tile(r'<a href="[^"]*" data-label>([^<]*)</a>')),
    ('the letter of the tile’s “i” is another fixed word of the page', ('source',),
     in_the_tile(r'<span aria-hidden="true" data-label>([^<]*)</span>')),
    ('the line that a status was read from Wikidata alone written into the tile', ('source',), a_line_on_a_status(lambda sections: sections.STATUS_FROM)),
    ('the line of a status’s box that it was read from Wikidata alone written into the tile', ('source',),
     a_line_on_a_status(lambda sections: sections.STATUS_READ_NOTE)),
    ('the small title of what Wikipedia’s article says of a status written into the tile', ('source',), a_line_on_a_status(lambda sections: sections.STATUS_ALSO)),
    ('the line that gives the year of a status written into the tile', ('source',), f_no_status_and_the_year_of_a_status),
    ('a line tied to Wikidata’s statement of a status written into the note’s box', ('source',), f_no_status_and_a_tie_of_a_status),
)
FAULTS += tuple(('Wikidata, no status, said in the wording “%s”: %s' % (wording, words), kinds, (lambda plant=plant, wording=wording: plant(wording)))
                for wording in WORDINGS for words, kinds, plant in NO_STATUS_FAULTS)
MEASURES += tuple(
    ('a page that says in the build’s fixed words, in the tile the generator writes for it, that Wikidata gives no status with a reference, with the '
     'note’s line of the record and no line of a status, is named for nothing but its hashes: what was read for it said in the wording “%s”' % wording,
     (lambda wording=wording: a_page_without_a_status_is_taken(wording))) for wording in WORDINGS)
MEASURES += (
    ('the wordings are the build’s own, read from the repository’s copy of the generator: there is one or more, and the pages made for them differ '
     'in what their record and their box say was read, and in nothing else', the_pages_of_the_wordings_differ_in_what_was_read_alone),
    ('the check reads that tile, and the “i” in it, by the lines of the repository’s copy of the generator', the_tile_is_read_by_the_generators_own_lines),
    ('and it knows the tile’s small title, the words of its link and the letter of an “i” by what that generator fills the two lines with', the_tiles_fixed_words_are_the_generators),
    ('it names an “i” as the generator’s own line names one: by the first seven words of its statement, and “…” only where there are more',
     the_i_is_named_as_the_generator_names_it),
    ('the elements of a class are counted as a browser’s reader finds them: in whichever order and quotes the classes are written, on any tag',
     check.elements_of('<div class="a b"><p class=\'b a\'>x</p><i CLASS="B">x</i><b class="ab">x</b><u class=b>x</u><s>class="b"</s></div>', 'b')
     == ['<div class="a b">', "<p class='b a'>", '<i CLASS="B">', '<u class=b>']),
)


# ---- a line of the page's own that rests on a value of the game card ----
# The build lets a line of a page name a value of the card among its grounds (page/sections.py: a spec's line says
# "on": ["card:nest"]). The line is a sentence in the page's own words, read by a second reader like every other; its
# row of the record is of the kind `say` on the source `card`, the line's box holds the card's block, and the sources
# at the page's end have the card's line. No page of the repository need have such a line: one is made here, in
# memory, of a page that shows the card's own word. The line's words are this test's own and say nothing of a bird.
# The card's block is written by the generator itself: its own writer of a box (page/sections.py, passage_html), run
# on a stand-in that holds a card and nothing else. The row has, where the generator writes fixed words, the words of
# the page's own row of the card's own word, which the generator wrote; the tile and the box around the block are
# written as the generator writes those of every line. Where the line rests on a sentence of Wikipedia's as well, the
# sentence is one the page already rests on, with its row and its block as the page has them.

A_LINE_ON_THE_CARD = 'Made up for this test: this line of the page’s own names the game card among its grounds.'
ON_THE_CARD = 'cardline'
THE_CARDS_COLUMN = {'nest': 'Nest type', 'common': 'Common name', 'points': 'Victory points'}      # the site's card data, by the build's name of a value
THE_CARD_AMONG_THE_SOURCES = r'<li><span data-label>[^<]*</span> <span data-source="card">Read from ([^<]*)\.</span></li>'
# The names by which the check knows the generator's words for the card. A check that has none of them knows no line of
# the page's own on the card, and the measures below say so.
THE_CHECKS_WORDS_FOR_THE_CARD = ('CARD_VALUES', 'CARD_PASSAGE', 'CARD_BOOK', 'CARD_BLOCK', 'CARD_AMONG_THE_SOURCES')
A_BOX = (r'<div popover id="%s" class="pop" aria-label="[^"]*"><button type="button" class="shut" popovertarget="%s" popovertargetaction="hide" data-label>Close</button>'
         r'(.*)</div>')
_ON_THE_CARD = {}


def a_stand_in(card):
    """A bird of the build's that holds a card and nothing else: what the generator's writer of a box needs for the
    card's block, and its writers of a fixed word and of a marked text (page/sections.py: passage_html, L, T)."""
    sections = check.build().sections
    bird = sections.SBird.__new__(sections.SBird)
    bird.name, bird.data, bird.relabel, bird.labels, bird.texts = 'made up for this test', {'card': card}, {}, set(), []
    return bird


def the_generators_block(key, value, read_from):
    """The card's block in the box of a line that rests on a value of the card, as the generator writes it."""
    return a_stand_in({key: value, 'from': read_from}).passage_html('card:' + key)


def boxes_of(d):
    """{id: the box} of the file the site is given."""
    return {re.match(r'<div popover id="([^"]+)"', b).group(1): b for b in re.split(r'(?=<div popover id=")', d['boxes']) if b}


def a_page_with_a_line_on_the_card(key='nest', beside_wikipedia=False):
    """(slug, the changed files, what it was made with) of a page with a line of its own that rests on a value of the
    card, made in memory as said above: on the card alone, or, after a sentence of Wikipedia's that the page already
    rests on, on that sentence and the card. What it was made with: the line's name in the record, its entry, the
    card's value, the passage, where the card's values were read, the card's block and the line's box."""
    if (key, beside_wikipedia) in _ON_THE_CARD:
        slug, changed, made = _ON_THE_CARD[(key, beside_wikipedia)]
        return slug, dict(changed), dict(made)
    E, entry, fact, shown = html.escape, 'card:' + key, ON_THE_CARD, A_LINE_ON_THE_CARD
    for slug in BIRDS:
        card, d = CARDS.get(NAME[slug]), doc(slug)
        f_head, f_rows = rows(facts(slug))
        own = [r for r in f_rows if r['source_kind'] == 'card']
        sources = re.search(r'<section class="part p-sources.*?</section>', d['part'], re.S)
        among = re.findall(THE_CARD_AMONG_THE_SOURCES, sources.group(0)) if sources else []
        # a page that shows the card's own word once, and names the card among its sources: the generator wrote both
        if (card is None or card.get(THE_CARDS_COLUMN[key]) is None or len(own) != 1 or own[0]['kind'] != 'card' or len(among) != 1
                or not own[0]['book'].endswith(html.unescape(among[0])) or any(r['fact'] == fact for r in f_rows)):
            continue
        boxes, beside, its_block = boxes_of(d), None, ''
        if beside_wikipedia:
            for r in f_rows:        # a line that rests on one sentence of Wikipedia's, whose box holds that sentence's block and nothing else
                box = re.fullmatch(A_BOX % ((re.escape('p-%s-%s' % (slug, r['fact'])),) * 2), boxes.get('p-%s-%s' % (slug, r['fact']), ''), re.S)
                if (WIKIPEDIA_LINE(r) and sum(1 for x in f_rows if x['fact'] == r['fact']) == 1 and box
                        and box.group(1).count(' data-of="') == 1 and ' data-source="wikipedia" data-of="%s"' % E(r['entry']) in box.group(1)):
                    beside, its_block = r, box.group(1)
                    break
            if beside is None:
                continue
        part_of_it = (beside or own[0])['part']
        section = re.search(A_STANDING_SECTION % part_of_it, d['part'], re.S)
        if section and d['part'].count(section.group(0)) == 1:
            break
    else:
        raise CannotPlant('no page shows the card’s own word once and names the card among its sources%s, to give a line that rests on the card'
                          % (', and has a line that rests on one sentence of Wikipedia’s' if beside_wikipedia else ''))
    value, read_from = card[THE_CARDS_COLUMN[key]], html.unescape(among[0])
    block = the_generators_block(key, value, read_from)
    passage = html.unescape(re.search(r' data-passage="%s">([^<]*)<' % re.escape(E(entry)), block).group(1))
    box_id, name = 'p-%s-%s' % (slug, fact), E(check.name_of_an_i(shown))
    tile = ('<div class="sx-tile sx-l"><p class="sx-line"><span class="st" data-fact="%s">%s</span><span class="tie"> <button type="button" class="i" '
            'popovertarget="%s" aria-label="%s"><span aria-hidden="true" data-label>i</span></button></span></p></div>' % (fact, E(shown), box_id, name))
    box = ('<div popover id="%s" class="pop" aria-label="%s"><button type="button" class="shut" popovertarget="%s" popovertargetaction="hide" data-label>Close</button>'
           '%s%s</div>' % (box_id, name, box_id, its_block, block))
    d['part'] = d['part'].replace(section.group(0), section.group(0)[:-len('</section>')] + tile + '</section>', 1)
    d['boxes'] += box
    d['labels'] = pieces.fixed_words(REPO.approved_words(), d['part'], d['boxes'])
    read = 'true (round %s)' % A_ROUND_OF_THIS_TEST
    on_the_card = dict(dict.fromkeys(f_head, ''), bird=NAME[slug], page='sections/%s.html' % slug, section=(beside or own[0])['section'], fact=fact, kind='say',
                       shown=shown, passage_no='1 of 1', entry=entry, passage=passage, book=own[0]['book'], note=own[0]['note'], part=part_of_it,
                       source_kind='card', second_reader=read)
    lines = [on_the_card] if beside is None else [dict(beside, fact=fact, shown=shown, passage_no='1 of 2', second_reader=read), dict(on_the_card, passage_no='2 of 2')]
    t_head, t_rows = rows(texts(slug))
    for mark, of, text in (('data-passage', entry, passage), ('data-source', 'card', 'From %s.' % read_from)):
        if not any((r['mark'], r['key'], r['text']) == (mark, of, text) for r in t_rows):
            t_rows.append(dict(zip(t_head, ('sections/%s.html' % slug, mark, of, text, 'made up for this test'))))
    changed = {app(slug): as_file(d), facts(slug): as_tsv(f_head, f_rows + lines), texts(slug): as_tsv(t_head, t_rows)}
    changed.update(with_a_reading(slug, {'bird': NAME[slug], 'fact': fact, 'kind': 'say', 'round': A_ROUND_OF_THIS_TEST, 'verdict': 'true', 'line': shown,
                                         'key_sha256': '0' * 64, 'note': 'made up for this test'}))
    made = {'fact': fact, 'entry': entry, 'key': key, 'value': value, 'passage': passage, 'read from': read_from, 'block': block, 'box': box}
    _ON_THE_CARD[(key, beside_wikipedia)] = (slug, changed, made)
    return a_page_with_a_line_on_the_card(key, beside_wikipedia)


def with_a_text(slug, changed, mark, key, text):
    """The files of a page changed in memory, with one more line among the record's texts."""
    head, lines = lines_in(changed, texts(slug))
    return dict(changed, **{texts(slug): as_tsv(head, lines + [dict(zip(head, ('sections/%s.html' % slug, mark, key, text, 'made up for this test')))])})


def the_line_on_the_card(words):
    """How a finding names the made-up line: by its name in the record, by what it rests on, and by what is wrong."""
    return 'the line %s: %s' % (ON_THE_CARD, words)


def f_cards_line_value_changed_in_the_record_and_the_box():
    """Another value than the card data has, in the record's passage, in the line's box and in the record's text of the
    box alike: the three agree with each other, and not with the site's card data."""
    slug, changed, made = a_page_with_a_line_on_the_card()
    other = 'platform' if str(made['value']) != 'platform' else 'bowl'
    block = the_generators_block(made['key'], other, made['read from'])
    passage = html.unescape(re.search(r' data-passage="[^"]*">([^<]*)<', block).group(1))
    changed = on_the_made_page(slug, changed, made['box'], made['box'].replace(made['block'], block), key='boxes')
    changed = in_the_made_record(slug, changed, ON_THE_CARD, lambda r: r.update(passage=passage))
    return slug, with_a_text(slug, changed, 'data-passage', made['entry'], passage), \
        the_line_on_the_card('a line of the page’s own rests on “%s”, and the record’s passage is not what the build writes for that value' % made['entry'])


def f_cards_line_rests_on_a_value_the_check_does_not_read():
    """The line rests on another value of the card, one the build's card data may hold and the check does not read in
    the site's: in the record's entry and passage, in the line's box and in the record's text of the box alike."""
    slug, changed, made = a_page_with_a_line_on_the_card()
    key = 'points'
    value = CARDS[NAME[slug]].get(THE_CARDS_COLUMN[key])
    if value is None:
        raise CannotPlant('the card of %s has no “%s”' % (slug, THE_CARDS_COLUMN[key]))
    block = the_generators_block(key, value, made['read from'])
    passage = html.unescape(re.search(r' data-passage="[^"]*">([^<]*)<', block).group(1))
    changed = on_the_made_page(slug, changed, made['box'], made['box'].replace(made['block'], block), key='boxes')
    changed = in_the_made_record(slug, changed, ON_THE_CARD, lambda r: r.update(entry='card:' + key, passage=passage))
    return slug, with_a_text(slug, changed, 'data-passage', 'card:' + key, passage), \
        the_line_on_the_card('a line of the page’s own rests on “card:%s”, which is no value of the card that this check reads' % key)


def f_cards_line_without_the_cards_block():
    slug, changed, made = a_page_with_a_line_on_the_card()
    return slug, on_the_made_page(slug, changed, made['box'], made['box'].replace(made['block'], ''), key='boxes'), \
        the_line_on_the_card('a line of the page’s own rests on “%s”, and its box does not hold the game card’s block' % made['entry'])


def f_cards_line_without_the_card_among_the_sources():
    slug, changed, made = a_page_with_a_line_on_the_card()
    line = re.search(THE_CARD_AMONG_THE_SOURCES, json.loads(changed[app(slug)])['part'])
    return slug, on_the_made_page(slug, changed, line.group(0), ''), \
        the_line_on_the_card('a line of the page’s own rests on “%s”, and the sources at the page’s end do not have the game card’s line' % made['entry'])


def f_cards_line_of_another_kind():
    """A row on the card that is neither the card's own word nor a line of the page's own: a book's figure, by its kind."""
    slug, changed, made = a_page_with_a_line_on_the_card()
    return slug, in_the_made_record(slug, changed, ON_THE_CARD, lambda r: r.update(kind='number')), \
        the_line_on_the_card('a row of the kind “number” rests on the game card (%s)' % made['entry'])


def f_cards_line_said_to_be_a_books():
    slug, changed, made = a_page_with_a_line_on_the_card()
    return slug, in_the_made_record(slug, changed, ON_THE_CARD, lambda r: r.update(book='A History of Birds Made Up For This Test, volume 1')), \
        the_line_on_the_card('a line of the page’s own rests on “%s”, and its row of the record is not the game card’s alone' % made['entry'])


def f_cards_line_with_a_licence_and_an_address():
    """The row keeps what a row of Wikipedia's keeps, a licence and an address, beside the card's `book`."""
    slug, changed, made = a_page_with_a_line_on_the_card()
    return slug, in_the_made_record(slug, changed, ON_THE_CARD, lambda r: r.update(licence='CC BY-SA 4.0', scan='https://en.wikipedia.org/w/index.php?title=Bird&oldid=1')), \
        the_line_on_the_card('a line of the page’s own rests on “%s”, and its row of the record is not the game card’s alone' % made['entry'])


def f_cards_line_that_no_second_reader_read():
    """The line is the page's own, whatever it rests on: without a reading of its present words it is named as every
    line of the page's own is, by the readings."""
    slug, changed, made = a_page_with_a_line_on_the_card()
    files = {}
    for rel in changed:
        if rel == check.READINGS or rel.startswith(check.READINGS_FOLDER + '/'):
            data = json.loads(changed[rel])
            data['readings'] = [x for x in data['readings'] if not (x['bird'] == NAME[slug] and x['fact'] == ON_THE_CARD)]
            files[rel] = as_file(data)
    if not files:
        raise CannotPlant('the made-up page has no reading of its line')
    return slug, dict(changed, **files), 'the line %s has no reading of round %s on the words it has today' % (ON_THE_CARD, A_ROUND_OF_THIS_TEST)


CARDS_LINE_FAULTS = (
    ('the card, a line of the page’s own: another value than the card data has, in the record’s passage and in the line’s box alike', ('source',),
     f_cards_line_value_changed_in_the_record_and_the_box),
    ('the card, a line of the page’s own: it rests on a value of the card that the check does not read (card:points), in the record and in the box alike', ('source',),
     f_cards_line_rests_on_a_value_the_check_does_not_read),
    ('the card, a line of the page’s own: the card’s block taken out of the line’s box', ('source',), f_cards_line_without_the_cards_block),
    ('the card, a line of the page’s own: the card’s line taken out of the sources at the page’s end', ('source',), f_cards_line_without_the_card_among_the_sources),
    ('the card, a line of the page’s own: its row of the record given another kind (a book’s figure)', ('source',), f_cards_line_of_another_kind),
    ('the card, a line of the page’s own: its row of the record names a book where it names the card', ('source',), f_cards_line_said_to_be_a_books),
    ('the card, a line of the page’s own: its row of the record keeps a licence and an address', ('source',), f_cards_line_with_a_licence_and_an_address),
)
FAULTS += CARDS_LINE_FAULTS + (
    ('the card, a line of the page’s own: no second reader read it on the words it has today', ('reading',), f_cards_line_that_no_second_reader_read),
)


def a_line_on_the_card_is_taken(key='nest', beside_wikipedia=False):
    """The other side of the faults above: a page with a line of its own that rests on a value of the card, with the
    line's row, its box, the card's line among the sources and a reading, is named for nothing but its hashes."""
    def taken():
        slug, changed, _ = a_page_with_a_line_on_the_card(key, beside_wikipedia)
        return not beyond_the_hashes(check.problems(REPO.with_(changed), only=[slug]))
    return taken


def the_cards_block_is_read_by_the_generators_own_lines():
    """The words by which the check knows a line that rests on the card are the generator's. The card's block in a box
    is what the generator's own writer of a box makes of a card (run here on a stand-in, for a value with a sign that
    is escaped in markup); the card's line among the sources is what its writers of a fixed word and of a marked text
    make of the line of the generator that writes it; and the record's passage and the beginning of its `book` are
    what the generator's line of the record has, as Python reads the file."""
    import ast
    if not all(hasattr(check, name) for name in THE_CHECKS_WORDS_FOR_THE_CARD):
        return False
    E, sections = html.escape, check.build().sections
    key, value, read_from = 'nest', 'a nest & “made up”', 'a place <made up> for this test'
    block = check.CARD_BLOCK % (E('card:' + key), E(check.CARD_PASSAGE % (key, value)), E('card:' + key), E(read_from))
    tree = ast.parse(REPO.text('%s/page/sections.py' % pieces.BUILD))
    # the generator's line among the sources: '<li>%s %s</li>' % (self.L(CARD_LINE), self.T('data-source', 'card', 'Read from %s.' % …, …))
    among = [n for n in ast.walk(tree) if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Mod) and isinstance(n.right, ast.Tuple)
             and [ast.unparse(e) for e in n.right.elts[:1]] == ['self.L(CARD_LINE)']]
    if len(among) != 1 or not isinstance(among[0].left, ast.Constant) or len(among[0].right.elts) != 2 or not isinstance(among[0].right.elts[1], ast.Call):
        return False
    its_text = among[0].right.elts[1]
    if ast.unparse(its_text.func) != 'self.T' or [ast.unparse(a) for a in its_text.args[:2]] != ["'data-source'", "'card'"] or its_text.keywords:
        return False
    read = its_text.args[2]
    if not (isinstance(read, ast.BinOp) and isinstance(read.op, ast.Mod) and isinstance(read.left, ast.Constant) and ast.unparse(read.right) == "self.data['card']['from']"):
        return False
    stand_in = a_stand_in({key: value, 'from': read_from})
    line = among[0].left.value % (stand_in.L(sections.CARD_LINE), stand_in.T('data-source', 'card', read.left.value % read_from, ''))
    # the generator's line of the record for a row on the card: row.update(passage=…, book=…, source_kind='card', note=…)
    rows_ = [{k.arg: ast.unparse(k.value) for k in n.keywords} for n in ast.walk(tree)
             if isinstance(n, ast.Call) and ast.unparse(n.func) == 'row.update' and any(k.arg == 'source_kind' and ast.unparse(k.value) == "'card'" for k in n.keywords)]
    return (the_generators_block(key, value, read_from) == block and line == check.CARD_AMONG_THE_SOURCES % (E(sections.CARD_LINE), E(read_from))
            and len(rows_) == 1 and rows_[0].get('passage') == repr(check.CARD_PASSAGE) + " % (e['key'], e['value'])"
            and rows_[0].get('book') == repr(check.CARD_BOOK) + " + bird.data['card']['from']")


def the_cards_block_stands_on_the_pages_as_the_check_knows_it():
    """On the repository's own pages: every row of the record on the card has the passage that the check makes of the
    site's card data; the box of its statement holds the card's block as the check knows it, and the sources at the
    page's end the card's line. (Every such row is the card's own word, whose box the same line of the generator
    writes; a page with a line of its own on the card is held to the same by the check itself.)"""
    if not all(hasattr(check, name) for name in THE_CHECKS_WORDS_FOR_THE_CARD):
        return False
    E, checked = html.escape, 0
    line = check.build().sections.CARD_LINE
    for slug in BIRDS:
        own = [r for r in rows(facts(slug))[1] if r['source_kind'] == 'card']
        if not own:
            continue
        d = doc(slug)
        boxes = boxes_of(d)
        sources = re.search(r'<section class="part p-sources.*?</section>', d['part'], re.S)
        for r in own:
            column = check.CARD_VALUES.get(r['entry'])
            if column is None or NAME[slug] not in CARDS or not r['book'].startswith(check.CARD_BOOK):
                return False
            passage, read_from = check.CARD_PASSAGE % (r['entry'][len('card:'):], CARDS[NAME[slug]][column]), r['book'][len(check.CARD_BOOK):]
            if (r['passage'] != passage or check.CARD_BLOCK % (E(r['entry']), E(passage), E(r['entry']), E(read_from)) not in boxes.get('p-%s-%s' % (slug, r['fact']), '')
                    or not sources or check.CARD_AMONG_THE_SOURCES % (E(line), E(read_from)) not in sources.group(0)):
                return False
            checked += 1
    return checked > 0


def no_finding_prints_the_line_on_the_card():
    """What the check says of a line of the page's own that rests on the card names what it rests on and never prints
    the line: of each fault above the rule is asked as it can be asked of any row, with the page's boxes, its sources
    and the bird's card (Check.cards_line), and what it says holds none of the line's words."""
    checker = check.Check(REPO)
    if not hasattr(checker, 'cards_line'):
        return False
    for _, _, plant in CARDS_LINE_FAULTS:
        slug, changed, _ = plant()
        d = json.loads(changed[app(slug)])
        sources = re.search(r'<section class="part p-sources.*?</section>', d['part'], re.S)
        said = [words for r in lines_in(changed, facts(slug))[1] if r['fact'] == ON_THE_CARD and r['source_kind'] == 'card'
                for words in checker.cards_line(r, boxes_of(d), sources.group(0) if sources else '', CARDS.get(NAME[slug]))]
        if not said or any(piece in words for words in said for piece in (A_LINE_ON_THE_CARD, A_LINE_ON_THE_CARD[:30], A_LINE_ON_THE_CARD[-30:])):
            return False
    return True


MEASURES += (
    ('a page with a line of its own that rests on the game card alone (card:nest), with the line’s row of the record, its box, the card’s line among '
     'the sources and a reading, is named for nothing but its hashes', a_line_on_the_card_is_taken()),
    ('so is a page with a line of its own that rests on the card’s name (card:common) and, before it, on a sentence of Wikipedia’s that the page already rests on',
     a_line_on_the_card_is_taken('common', beside_wikipedia=True)),
    ('the check knows the card’s block in a box and the card’s line among the sources by what the generator’s own writers make of them, and the record’s '
     'passage and `book` by the generator’s line of the record', the_cards_block_is_read_by_the_generators_own_lines),
    ('on the repository’s own pages every row on the card has the passage the check makes of the site’s card data, its box the card’s block and the '
     'sources the card’s line, as the check knows them', the_cards_block_stands_on_the_pages_as_the_check_knows_it),
    ('what the check says of a line of the page’s own that rests on the card names the line and prints none of its words', no_finding_prints_the_line_on_the_card),
)


# ---- an address that carries its own content, and the same letters as a plain word ----
# “data:” begins an address that carries its own content, and “data” before a colon is also a plain word of a sentence
# (a book's “the following data: …”). The check looks for it where a browser can take it for an address: in the value
# of every attribute, in every style, and inside whatever is written as a tag; in the words between the tags, which a
# visitor is shown as words, it is a word like any other. The faults are planted on the repository's pages, and the
# measures are tried on words of their own and on a box of a book's words.

OWN_CONTENT = 'data:text/html,planted'


def holds(markup, *findings):
    """Whether the check names each of these findings, to the letter, for a piece of markup."""
    said = check.markup_problems(markup, '')
    return all(words in said for words in findings)


def a_box_of_a_books_words():
    """(slug, the file the site is given, the words of a book as they stand in one of its boxes)."""
    for slug in BIRDS:
        d = doc(slug)
        for m in re.finditer(r'<blockquote>(?:… )?<span data-passage="[^"]*">[^<]{40,}</span>', d['boxes']):
            if d['boxes'].count(m.group(0)) == 1:
                return slug, d, m.group(0)
    raise CannotPlant('no box shows the words of a book')


def in_a_books_words(more):
    """The file the site is given, with something more written after the words of a book in a box."""
    slug, d, words = a_box_of_a_books_words()
    d['boxes'] = d['boxes'].replace(words, words[:-len('</span>')] + more + '</span>')
    return slug, {app(slug): as_file(d)}


def f_own_content_in_a_link():
    slug, link, key = a_link()
    d = doc(slug)
    d[key] = d[key].replace(link, 'href="%s"' % OWN_CONTENT, 1)
    return slug, {app(slug): as_file(d)}, 'the markup holds “href="%s”' % OWN_CONTENT


def f_own_content_in_the_style_of_an_element():
    slug = BIRDS[5]
    d = doc(slug)
    m = re.search(r'style="(width:[\d.]+%)"', d['part'] + d['boxes'])
    if not m:
        raise CannotPlant('no bar on the page')
    key = 'part' if m.group(0) in d['part'] else 'boxes'
    d[key] = d[key].replace(m.group(0), 'style="%s;background:url(data:image/png;base64,AAAA)"' % m.group(1), 1)
    return slug, {app(slug): as_file(d)}, 'background:url(data:image/png;base64,AAAA)”'


def f_own_content_in_a_maps_style():
    slug, _ = a_map()
    d = doc(slug)
    m = re.search(r'(#map-%s-b :is\([^)]*\)\{fill:)var\(--map-[a-z]+\)\}' % re.escape(slug), d['part'])
    if not m:
        raise CannotPlant('the map has no rule of its own')
    d['part'] = d['part'].replace(m.group(0), m.group(1) + 'url(data:image/svg+xml,planted)}', 1)
    return slug, {app(slug): as_file(d)}, 'the markup holds “data:” in a style: “'


def f_own_content_in_a_tag_written_into_a_box():
    """A link with such an address, written into the words of a book in a box as a tag: it is markup, wherever it stands."""
    slug, changed = in_a_books_words(' <a href="%s">the following</a>' % OWN_CONTENT)
    return slug, changed, 'the markup holds “href="%s”' % OWN_CONTENT


def the_plain_word_in_a_box_is_a_word():
    """The word before a colon, and a tag with such an address written out as words (its signs escaped), in the words
    of a book in a box: the page is named for nothing of its markup. (Its record no longer has those words, which is
    not what is asked here.)"""
    for more in (' The label gives the following data: a number and a day.', ' The line was written as &lt;a href="%s"&gt;, sign for sign.' % OWN_CONTENT):
        slug, changed = in_a_books_words(more)
        said = check.problems(REPO.with_(changed), only=[slug])
        if named(said, ('markup',), None) or not named(said, ('text',), None):      # ... and the words were written into the page: its record lacks them
            return False
    return True


FAULTS += (
    ('markup: an address that carries its own content, in a link (data:)', ('markup',), f_own_content_in_a_link),
    ('markup: such an address in the style of an element', ('markup',), f_own_content_in_the_style_of_an_element),
    ('markup: such an address in a rule of a map’s own style', ('markup',), f_own_content_in_a_maps_style),
    ('markup: a link with such an address written into the words of a book in a box, as a tag', ('markup',), f_own_content_in_a_tag_written_into_a_box),
)
MEASURES += (
    ('the plain word “data” before a colon, in the words of a box, is no address',
     not check.markup_problems('', '<div popover id="p-x" class="pop"><p class="looked">The label gives the following data: a number and a day.</p></div>')),
    ('nor is it one in the words of a drawing', not check.markup_problems('<svg><title>The data: none.</title></svg>', '')),
    ('in the value of a link’s address it is one, with spaces around the colon too',
     holds('<a href="data : text/html,x">x</a>', 'the markup holds “href="data : text/html,x”')),
    ('and in the address of a picture', holds('<img src=" data :image/png;base64,AAAA" alt="">', 'the markup holds “src=" data :image/png;base64,AAAA”')),
    ('and in every other attribute, one the pages are made of or not',
     all(holds('<p %s="data:image/png;base64,AAAA 1x">x</p>' % name, 'the markup holds “%s="data:image/png;base64,AAAA 1x”' % name)
         for name in ('srcset', 'poster', 'action', 'formaction', 'xlink:href', 'ping', 'cite', 'title', 'aria-label', 'data-figure'))),
    ('written in entities, it is read as a browser reads it', holds('<a href="dat&#x61;&colon;text/html,x">x</a>', 'the markup holds “href="data:text/html,x”')),
    ('a “>” in a value before it does not hide it', holds('<a aria-label="a > b" href="data:text/html,x">x</a>', 'the markup holds “href="data:text/html,x”')),
    ('in the style of an element it is one', holds('<p style="background:url(data:image/png;base64,AAAA)">x</p>', 'the markup holds “style="background:url(data:image/png;base64,AAAA)”')),
    ('and in a style sheet', holds('<svg><style>.rangemap{background:url(data:image/png;base64,AAAA)}</style></svg>',
                                   'the markup holds “data:” in a style: “emap{background:url(data:image/png;base64,AAAA)}”')),
    ('a tag with such an address, written out in the words of a box with its signs escaped, is words',
     not check.markup_problems('', '<div popover id="p-x" class="pop"><p class="looked">The line was &lt;a href="data:text/html,x"&gt;, sign for sign.</p></div>')),
    ('the same tag written as a tag is markup', holds('<div popover id="p-x" class="pop"><p class="looked">The line was <a href="data:text/html,x">this</a>.</p></div>',
                                                      'the markup holds “href="data:text/html,x”')),
    ('so is one that the reader of the markup takes for words: a tag that is not closed', holds('<p>x</p><a href="data:text/html,x"', 'the markup holds “<a href="data:text/html,x"”')),
    ('and so is such a tag at the end of the markup with a “>” in a quoted value before the address, in either kind of quotes',
     holds('<p>x</p> and <a title=">" href="data:text/html,x"', 'the markup holds “<a title=">" href="data:text/html,x"”')
     and holds("<p>x</p> and <a title='>' href='data:text/html,x", "the markup holds “<a title='>' href='data:text/html,x”")),
    ('a word that ends in “data” before a colon is no address in the value of an attribute either', not check.markup_problems('<p aria-label="its metadata: none">x</p>', '')),
    ('on a page: the plain word, and a tag written out as words, in the words of a book in a box are named for nothing of the markup', the_plain_word_in_a_box_is_a_word),
)


# ---- a page whose title has a long word ----
#
# The build's generator gives a page whose title has a word of more than 13 letters one rule more, after its style
# sheets, so that the title fits a narrow screen (page/sections.py: TITLE_RULE, title_rule). The way in keeps the rule
# where it stands, in the page's skeleton (pieces.py), and the check holds every skeleton to it: after the sheets
# stands the rule that the generator gives the card's name, and nothing where it gives none. No page of the repository
# need have such a title. Here a page's card is given a name with a made-up long word, in memory: in the site's card
# data, in the page's frame, where the card's name stands, and in the record's line of that name.

A_LONG_WORD = 'Extraordinarily'              # 15 letters: made up for this test, and no bird's name
A_LONGER_WORD = 'Extraordinarilymost'        # 19 letters
THE_SHEETS_END = '</style>\n</head>'


def the_builds_rule(name):
    return check.build().sections.title_rule(name)


def with_a_long_title(word=A_LONG_WORD, after_the_sheets=None, before_the_sheets=''):
    """(slug, the changed files) of a page whose card is called by a long word and its own name. After the page's style
    sheets stands what the build's generator gives that name, or what a fault puts there."""
    slug = BIRDS[0]
    cards_file = next(rel for rel in check.CARDS if any(c['Scientific name'] == NAME[slug] for c in REPO.json(rel)))
    cards = REPO.json(cards_file)
    card = next(c for c in cards if c['Scientific name'] == NAME[slug])
    was, now = card['Common name'], '%s %s' % (word, card['Common name'])
    card['Common name'] = now
    rel = '%s/pages/%s.html' % (pieces.RECORD, slug)
    skeleton = REPO.text(rel)
    its_name = '<h1 data-card="common">%s</h1>' % html.escape(was)
    sheets = re.search(r'<style>((?:\{\{css:[^}]+\}\})+)' + re.escape(THE_SHEETS_END), skeleton)
    if skeleton.count(its_name) != 1 or not sheets or skeleton.count(THE_SHEETS_END) != 1:
        raise CannotPlant('the frame of the page does not carry the card’s name once, or its own style is not its style sheets alone')
    head, lines = rows(texts(slug))
    named = [r for r in lines if (r['mark'], r['key'], r['text']) == ('data-card', 'common', was)]
    if len(named) != 1:
        raise CannotPlant('the record does not have the card’s name once')
    named[0]['text'] = now
    rule = the_builds_rule(now) if after_the_sheets is None else after_the_sheets
    skeleton = skeleton.replace(its_name, '<h1 data-card="common">%s</h1>' % html.escape(now))
    skeleton = skeleton.replace(sheets.group(0), '<style>' + before_the_sheets + sheets.group(1) + rule + THE_SHEETS_END)
    return slug, {rel: skeleton, texts(slug): as_tsv(head, lines), cards_file: json.dumps(cards)}


def with_after_the_sheets(more):
    """(slug, the changed files) of a page as the repository has it, whose card's name has no long word, with something
    more after its style sheets."""
    slug = BIRDS[0]
    rel = '%s/pages/%s.html' % (pieces.RECORD, slug)
    skeleton = REPO.text(rel)
    if skeleton.count(THE_SHEETS_END) != 1 or the_builds_rule(CARDS[NAME[slug]]['Common name']):
        raise CannotPlant('the page’s own style does not end as this test knows it, or its card’s name has a long word')
    return slug, {rel: skeleton.replace(THE_SHEETS_END, more + THE_SHEETS_END)}


def f_long_title_without_the_rule():
    return with_a_long_title(after_the_sheets='')


def f_long_title_with_the_rule_of_another_word():
    """The generator's rule in its own form, with the number it gives a longer word: the way in takes the form, and
    only the check can say that the number is not this title's."""
    other = the_builds_rule('%s %s' % (A_LONGER_WORD, 'x'))
    if not other or other == the_builds_rule('%s %s' % (A_LONG_WORD, 'x')):
        raise CannotPlant('the generator gives a word of %d letters no rule, or the rule of a word of %d' % (len(A_LONGER_WORD), len(A_LONG_WORD)))
    return with_a_long_title(after_the_sheets=other)


def f_long_title_with_the_rule_twice():
    return with_a_long_title(after_the_sheets=2 * the_builds_rule('%s %s' % (A_LONG_WORD, 'x')))


def f_long_title_with_a_rule_more():
    return with_a_long_title(after_the_sheets=the_builds_rule('%s %s' % (A_LONG_WORD, 'x')) + '.sx-tile{display:none}')


def f_long_title_with_the_rule_before_the_sheets():
    return with_a_long_title(after_the_sheets='', before_the_sheets=the_builds_rule('%s %s' % (A_LONG_WORD, 'x')))


def f_the_rule_on_a_page_whose_title_has_no_long_word():
    return with_after_the_sheets(the_builds_rule('%s %s' % (A_LONG_WORD, 'x')))


def f_another_rule_after_the_sheets():
    return with_after_the_sheets('.sx-tile{display:none}')


def a_long_title_with_the_builds_rule_is_taken():
    """The other side of the faults below: a page whose card's name has a long word, with the rule the generator gives
    that name after its style sheets, is named for nothing but its hashes; and the generator does give that name a rule."""
    slug, changed = with_a_long_title()
    its_rule = re.search(r'\}\}([^{}]*\{[^{}]*\{[^{}]*\}\})' + re.escape(THE_SHEETS_END), changed['%s/pages/%s.html' % (pieces.RECORD, slug)])
    return bool(its_rule) and not beyond_the_hashes(check.problems(REPO.with_(changed), only=[slug]))


def the_way_in_takes_every_rule_the_generator_gives():
    """The way in reads the rule's form from the generator's own line, and takes each number the generator can put into
    it: the rule of a word of 14 letters, of 15, and so on, as far as a title's word can go."""
    sections = check.build().sections
    form = pieces.generators_title_rule(REPO.text(pieces.GENERATOR))
    rules = [sections.title_rule('a' * n + ' b') for n in range(1, 120)]
    return (form == sections.TITLE_RULE and not any(rules[:sections.TITLE_WORD_FITS]) and all(rules[sections.TITLE_WORD_FITS:])
            and all(pieces.is_title_rule(rule, form) for rule in rules[sections.TITLE_WORD_FITS:])
            and len(set(rules[sections.TITLE_WORD_FITS:])) > 10)


STYLE = ('style',)
FAULTS += (
    ('a title with a long word: the page’s own style has no rule for it after its style sheets', STYLE, f_long_title_without_the_rule),
    ('a title with a long word: after the style sheets stands the build’s rule with the number of a longer word', STYLE, f_long_title_with_the_rule_of_another_word),
    ('a title with a long word: the build’s rule stands twice after the style sheets', STYLE, f_long_title_with_the_rule_twice),
    ('a title with a long word: a rule for the part follows the build’s rule', STYLE, f_long_title_with_a_rule_more),
    ('a title with a long word: the build’s rule stands before the style sheets', STYLE, f_long_title_with_the_rule_before_the_sheets),
    ('a title without a long word: the build’s rule for one stands after the style sheets', STYLE, f_the_rule_on_a_page_whose_title_has_no_long_word),
    ('a title without a long word: a rule for the part stands after the style sheets', STYLE, f_another_rule_after_the_sheets),
)
MEASURES += (
    ('a page whose title has a long word, with the rule the build’s generator gives that title after its style sheets, is named for nothing but its hashes',
     a_long_title_with_the_builds_rule_is_taken),
    ('the way in reads the rule from the generator’s own line and takes every number the generator can give a long word',
     the_way_in_takes_every_rule_the_generator_gives),
)


def share(argv):
    """The share that `--part k/n` names, as (k, n), and None without the option. What is no share is a ValueError
    with the words that were given: anything but two whole numbers with 1 <= k <= n, the option twice, or the
    option written another way (`--part=2/3`), which would otherwise be read as no option and plant the whole list."""
    given = [a for a in argv if a.startswith('--part')]
    if not given:
        return None
    value = argv[argv.index('--part') + 1] if given == ['--part'] and argv.index('--part') + 1 < len(argv) else None
    numbers = re.fullmatch(r'([1-9][0-9]*)/([1-9][0-9]*)', value or '')
    if not numbers or int(numbers.group(1)) > int(numbers.group(2)):
        raise ValueError(' '.join(given + [value or '']).strip())
    return int(numbers.group(1)), int(numbers.group(2))


def main(argv):
    try:
        part = share(argv)
    except ValueError as e:
        print('test_check: --part takes k/n, two whole numbers with 1 <= k <= n (--part 2/3 is the second of three shares), and was given “%s”' % e)
        return 2
    # A share's faults: every n-th fault of the list from the k-th, in the list's order. Without a share, the list.
    faults = FAULTS if part is None else tuple(fault for i, fault in enumerate(FAULTS) if i % part[1] == part[0] - 1)
    if '--list' in argv:
        for words, kinds, _ in faults:
            print('%s  [%s]' % (words, ', '.join(kinds)))
        return 0
    if part:
        print('test_check: share %d of %d: %d of the list’s %d faults (fault number i of the list, counted from 0, is of share i mod %d + 1), '
              'and every measure' % (part[0], part[1], len(faults), len(FAULTS), part[1]))
    off = [words for words, right in MEASURES if not (right() if callable(right) else right)]
    if off:
        print('test_check: a measure of the check is not what it should be:')
        for words in off:
            print('  NOT SO  %s' % words)
        return 1
    print('test_check: %d measures of the check tried on words of their own' % len(MEASURES))
    if DATASET is None:
        print('test_check: the build of this repository has no module of an open data set (build/dataset): the %d faults of a line that rests on one '
              'are NOT planted, and the two measures of such a line say nothing' % len(DATA_SET_FAULTS))
    clean = check.problems(REPO, only=BIRDS[:1])
    if clean:
        print('test_check: the repository is not clean before any fault is planted:')
        for kind, words in clean[:20]:
            print('  [%s] %s' % (kind, words))
        return 1
    missed, placed, measured = 0, 0, None
    for words, kinds, plant in faults:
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
    print('test_check: %d faults planted, %d found%s' % (len(faults), len(faults) - missed, '' if not missed else ', %d NOT FOUND' % missed))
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
