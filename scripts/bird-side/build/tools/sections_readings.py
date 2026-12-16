#!/usr/bin/env python3
"""sections_readings.py: what a second reader is given for the pages in sections, and their answers taken back.

    python3 -I sections_readings.py hand-out <round> [slug…]  writes page/sections/second/round-<round>/<slug>.json (and what a
                                                             reader of a "not found" note needs: the article whole, with what
                                                             stands in its lists, tables, captions and box; the item's
                                                             statements; the book's passages), for every statement that
                                                             has no verdict "true" on its present words
    python3 -I sections_readings.py merge <round> [slug…]     reads <slug>-answers.json of that round into the record: page/sections/readings.json
                                                             (the first three birds), or with slugs each bird's own file
                                                             (page/sections/readings/<scientific name>.json)
    python3 -I sections_readings.py keep [file…]              writes every record of readings (or the files named) again in the form that is handed over;
                                                             a reading of a line that no page shows today keeps its round and its verdict,
                                                             and its line is cut short wherever it holds a row of the article's words (a
                                                             land's name as a sentence writes it, on a place the map no longer has), or
                                                             a sentence of any other pinned article of the build whole; a reader's note
                                                             is cut short for such a sentence of any pinned article as well. A line that
                                                             a page shows today is never cut for another article's words.
                                                             Run it before step 8's checker, which refuses such a row in a reading

The record keeps, for each reading: the bird, the item, its kind, the round, the verdict, the line that was read (the page's
own words), where its grounds stand (the places of Wikipedia's sentences, the ids of the books' passages), the SHA-256 of
the very words read (the line, then its grounds), and the reader's note with any row of five words or more of a sentence
of the bird's own article cut short, and with any sentence of five words or more of another article the build has pinned
(every file under sources/sections/wikipedia, of a bird with a spec or without one), where the note holds it whole, cut
short in the same way (a reader may point at any article it was given; the hand-over's check looks for the sentences of
every one, whole, and the checker for those of the birds a run builds). It does not keep the grounds: a ground may be a sentence of Wikipedia's, and no file of this build but the pinned article holds one.
What a reader was given (the folders round-<n>) holds those sentences and is a working file: it is not part of what is
handed over.

A reader is given, for each item: the line as the page shows it (a sentence, a figure with its name, a note under a
ruler or a map, a title or a name the spec gives), and the words it rests on. A figure of Wikipedia's that stands in
the box of another figure, as what another source says of the same thing, is an item of its own: it has its own id and
its own sentence, and is given under the name the page shows that figure under. Nothing else: not the
spec, not another reader's verdict. The answer is one of: true (the line says nothing its grounds do not say),
doubt (it can be read to say more, or it is unclear), false (it says something the grounds do not, or against them).

A verdict is held to the very words read (the line, then its grounds): when either changes, the line is unread again.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(os.path.dirname(HERE), 'page')
sys.path.insert(0, PAGE)
import sections  # noqa: E402
import make  # noqa: E402

SECOND = os.path.join(PAGE, 'sections', 'second')
import hashlib  # noqa: E402
import re  # noqa: E402
import overlap  # noqa: E402

ABOUT = ('A second reader’s verdict on every line, note, title and name of a page in sections. Each reading is held to the very words read: “key_sha256” is the '
         'SHA-256 of the line, then “ ⟵ ”, then the words it rests on joined by “ ¦ ” (sections.reading_key); the generator makes those words anew from the pinned '
         'sources and looks the hash up. “rests_on” names where those words stand. The grounds themselves are not kept (they may be sentences of Wikipedia’s); a '
         'reader’s note is kept with any row of five words or more of such a sentence cut short. Written by tools/sections_readings.py.')
_rows = {}


def rows_of(name):
    """Every row of RUN_LIMIT words of every sentence of the pinned article of a bird (by its scientific name)."""
    if name not in _rows:
        spec = make.read_json(os.path.join(sections.SPECS, name + '.json'))
        path = os.path.join(sections.SOURCES_DIR, 'sections', 'wikipedia', spec['sources']['wikipedia'] + '.html')
        rows = set()
        for v in sections.wikipedia_read.read(path)['sentences'].values():
            w = overlap.words(v['text'])
            rows.update(tuple(w[i:i + overlap.RUN_LIMIT]) for i in range(len(w) - overlap.RUN_LIMIT + 1))
        _rows[name] = rows
    return _rows[name]


_whole = None


def pinned_articles():
    """The file of every pinned article of the build the records lie in: every *.html under sources/sections/wikipedia,
    whether a spec of the build names it or not. They are the files the hand-over's check reads (tools/sections_handover.py);
    a half holds the articles of birds that were set aside after their article was pinned, and a reader may have been
    given any of them."""
    folder = os.path.join(sections.SOURCES_DIR, 'sections', 'wikipedia')
    return [os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith('.html')]


def sentences_of_every_article():
    """{its first A_SENTENCE_FROM words: [the words of the sentence]} for every sentence of A_SENTENCE_FROM words or more
    of every pinned article of the build the records lie in (pinned_articles: of a bird with a spec or without one, the
    bird's own among them). It is what the hand-over's check looks for whole in a record, and the checker's test of the
    record for the birds a run builds. Made once a run."""
    global _whole
    if _whole is None:
        _whole = {}
        for path in pinned_articles():
            for v in sections.wikipedia_read.read(path)['sentences'].values():
                w = overlap.words(v['text'])
                if len(w) >= overlap.A_SENTENCE_FROM:
                    _whole.setdefault(tuple(w[:overlap.A_SENTENCE_FROM]), []).append(w)
    return _whole


def rows_of_sentences_held_whole(text):
    """The rows of RUN_LIMIT words of every sentence of a pinned article that stands whole in a text, word after word."""
    w, starts, n, rows = overlap.words(text), sentences_of_every_article(), overlap.A_SENTENCE_FROM, set()
    for i in range(len(w) - n + 1):
        for sw in starts.get(tuple(w[i:i + n]), ()):
            if w[i:i + len(sw)] == sw:
                rows.update(tuple(sw[j:j + overlap.RUN_LIMIT]) for j in range(len(sw) - overlap.RUN_LIMIT + 1))
    return rows


def cut_for_any(text, own):
    """A reader's note, or a kept line that no page shows today, cut short for the rows of the bird's own article first, as
    it always was, and then for every sentence of any pinned article of the build that it holds whole, until none is
    left: a second run finds nothing to cut. Five words in a row out of a longer sentence of another article are left:
    two articles of birds share such rows by chance, and neither measure of a record names them. A text of fewer words
    than a sentence that is looked for holds none, and no article is read for it."""
    out = cut_short(text, own)
    while len(overlap.words(out)) >= overlap.A_SENTENCE_FROM:
        rows = rows_of_sentences_held_whole(out)
        new = cut_short(out, rows) if rows else out
        if new == out:
            break
        out = new
    return out


def cut_short(note, rows, keep=3):
    """A reader's note with every row of RUN_LIMIT words or more that a sentence of Wikipedia's has too cut to its first
    `keep` words and a mark: a note may point at the words it judged by, it may not carry the sentence."""
    n = overlap.RUN_LIMIT
    low = note.lower().replace('’', "'").replace('‑', '-')
    if len(low) != len(note):
        low = note
    found = [(m.start(), m.end(), m.group(0)) for m in re.finditer(r"\d[\d,.]*\d|\d|[a-zà-ÿāēīōū]+(?:'[a-z]+)?", low)]
    marked = [False] * len(found)
    for i in range(len(found) - n + 1):
        if tuple(x[2] for x in found[i:i + n]) in rows:
            marked[i:i + n] = [True] * n
    out, at, i = [], 0, 0
    while i < len(found):
        if not marked[i]:
            i += 1
            continue
        j = i
        while j < len(found) and marked[j]:
            j += 1
        out.append(note[at:found[i + keep - 1][1]] + ' […]')
        at = found[j - 1][1]
        i = j
    return ''.join(out) + note[at:]


def kept(reading, line, refs, shown_today=True):
    """A reading in the form that is handed over."""
    key = reading.get('key_sha256') or hashlib.sha256(reading['key'].encode('utf-8')).hexdigest()
    # the line is the page's own wording; an early wording that was later found close to a sentence (a name over a figure, before names
    # were measured) is cut short like a note. An item of the map shows the land's name as the sentence writes it: that stays while
    # the page shows the place. A reading of a place that no page shows today is cut like any other line: the page no longer shows
    # those words as Wikipedia's, and the checker refuses them in the record.
    # The rows are those of the bird's own article. A line that no page shows today, and a reader's note, are cut as well for
    # every sentence of another pinned article of the build that they hold whole (cut_for_any): a reader may point at any article
    # it was given. A line that a page shows today is never cut for another article's words: it is the page's own wording, and
    # the measures name it to whoever wrote it.
    own = rows_of(reading['bird'])
    out = {'bird': reading['bird'], 'fact': reading['fact'], 'kind': reading['kind'], 'round': reading['round'], 'verdict': reading['verdict'],
           'line': line if reading['kind'] == 'map' and shown_today else cut_short(line, own) if shown_today else cut_for_any(line, own), 'key_sha256': key,
           'note': cut_for_any(reading.get('note', ''), own)}
    if refs:
        out['rests_on'] = refs
    return out


def keep(only=None, write=True):
    """Every record of readings (or only the files named) written again in the form that is handed over (the line and the hash; no grounds).
    Gives back, for each record that is not the bytes it would write: (its path, the text it would write). With write=False no
    file is written: a caller can say what a keep would change before it runs one."""
    paths = [os.path.join(PAGE, 'sections', 'readings.json')]
    folder = os.path.join(PAGE, 'sections', 'readings')
    if os.path.isdir(folder):
        paths += [os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.endswith('.json')]
    if only:
        paths = [p for p in paths if os.path.basename(p) in only]
    places, built = {}, set()                     # where the grounds of what stands on a page today are; the birds whose pages were made
    for bird, _ in sections.build():
        built.add(bird.name)
        for it in items_of(bird):
            places[(bird.name, sections.key_sha256(it['line'], it['grounds']))] = it['rests_on']
    other = []
    for path in paths:
        with open(path, encoding='utf-8') as f:
            was = f.read()
        record = json.loads(was)
        out, cut = [], 0
        for r in record['readings']:
            line = r['line'] if 'line' in r else r['key'].split(' ⟵ ', 1)[0]
            sha = r.get('key_sha256') or hashlib.sha256(r['key'].encode('utf-8')).hexdigest()
            # a line that no page shows today: only said of a bird whose page this run made (SECTIONS_ONLY may leave birds out)
            stale = r['bird'] in built and (r['bird'], sha) not in places
            new = kept(r, line, r.get('rests_on') or places.get((r['bird'], sha)), shown_today=not stale)
            cut += stale and new['line'] != line
            out.append(new)
        record['readings'] = out
        record['about'] = ABOUT
        text = json.dumps(record, indent=1, ensure_ascii=False) + '\n'
        if text != was:
            other.append((path, text))
        if write:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(text)
        print('%-60s %d readings, %d of lines that stand on a page today%s' % (
            os.path.relpath(path, PAGE), len(out), sum(1 for r in out if 'rests_on' in r),
            ('; %d of a line that no page shows today cut short' % cut) if cut else ''))
    return other


def items_of(bird):
    out = []

    def item(of, it):
        # A place of the map, and a line that speaks of the map, go to their reader with what the map's rulings say of them
        # ("told": the entries of the list of ruled words that touch it, the rulings word for word, and for a line what each
        # filled area holds; sections.told_of). It is given beside the grounds and is no part of what the reading is held to.
        told = sections.told_of(bird, of, it['line'], it['grounds'])
        out.append(dict(it, told=told) if told else it)
    for f in bird.facts:
        line = sections.read_as(bird, f)
        if line:
            item(f, {'id': f['id'], 'kind': f['kind'], 'part': f.get('part', ''), 'line': line, 'grounds': sections.grounds_of(bird, f), 'rests_on': list(f['refs'])})
    refs_of = lambda ids: [r for fid in ids for r in bird.fact(fid)['refs']]
    for n, note in enumerate(bird.notes, 1):
        item(note, {'id': 'note-%d' % n, 'kind': 'note', 'part': note['part'], 'line': note['text'], 'grounds': sections.note_grounds(bird, note), 'rests_on': refs_of(note['of'])})
    for n, m in enumerate(bird.map_reads, 1):      # a place of the map that rests on a sentence of Wikipedia's is read like a book's line (S1);
        item(m, {'id': 'map-%d' % n, 'kind': 'map', 'part': 'range', 'line': m['text'],     # and, for a bird after the twenty, a place its book fills
                 'grounds': [bird.ground(m['on'])] + m.get('more', []), 'rests_on': [m['on']]})
    for n, m in enumerate(bird.status_reads, 1):   # a sentence that speaks of a status and is not shown beside Wikidata's: does it state another status, or a newer year? (S3)
        out.append({'id': 'status-read-%d' % n, 'kind': 'status', 'part': 'conservation', 'line': m['text'], 'grounds': [bird.ground(m['on'])], 'rests_on': [m['on']]})
    for n, said in enumerate(bird.said, 1):        # a title or a name that says something of the bird is read like a line
        out.append({'id': 'label-%d' % n, 'kind': 'label', 'part': said['part'], 'line': said['text'], 'grounds': sections.label_grounds(bird, said), 'rests_on': refs_of(said['of'])})
    return out


def names_of(slugs):
    """The scientific names of the birds whose slugs are given, read in the specs."""
    out = []
    for f in sorted(os.listdir(sections.SPECS)):
        if f.endswith('.json') and make.read_json(os.path.join(sections.SPECS, f))['slug'] in slugs:
            out.append(f[:-5])
    if len(out) != len(set(slugs)):
        raise SystemExit('not every slug of %s has a spec' % ', '.join(slugs))
    return out


def hand_out(rnd, only=None):
    folder = os.path.join(SECOND, 'round-%s' % rnd)
    os.makedirs(folder, exist_ok=True)
    for bird, _ in sections.build(names_of(only) if only else None):     # with slugs: only those birds are built
        if only and bird.slug not in only:
            continue
        todo = []
        for it in items_of(bird):
            r = sections.find_reading(bird, it['line'], it['grounds'])
            if not r or r['verdict'] != 'true':
                todo.append(it)
        if not todo:
            print('%-24s nothing to read' % bird.slug)
            continue
        doc = {'bird': bird.spec['name'], 'scientific': bird.name, 'round': rnd,
               'how': 'For each item: is the line true to its grounds, and does it say nothing they do not say? Answer true, doubt or false, with a note of one or two sentences that names the words you judged by. '
                      'An item of the kind “label” is a title or a name on the page; its first ground says what it is. Is it true of what stands under it, and does it claim nothing its grounds do not say? '
                      'An item of the kind “note” is a line under a ruler, under food pictures or under a map; it speaks of what stands beside it, which the grounds give. '
                      'An item that is a place of the map, or a line that speaks of the map, may carry “told”: what the rulings on the map say that touches it. Judge by its grounds and by those rulings.',
               'items': todo}
        if any(it['kind'] == 'none' for it in todo):   # what was read for a thing not found: whole, so that the reader can look for it too
            with open(os.path.join(folder, bird.slug + '-article.txt'), 'w', encoding='utf-8') as f:
                f.write('Wikipedia, “%s”, revision %s (%s): the article whole. First every sentence of its running text, in order; then what it '
                        'shows outside its running text (every item of a list, every row of a table and of the box of the species, every caption), '
                        'each under its heading. A thing that stands only in a list or a table is in the article all the same.\n\n' % (bird.wp['title'], bird.wp['revision'], bird.wp['last_edited']))
                f.write(bird.whole_article()[1])
            with open(os.path.join(folder, bird.slug + '-wikidata.txt'), 'w', encoding='utf-8') as f:
                f.write('Wikidata, item %s, revision %s (last changed on %s): every statement the reader tool knows, with its marks and references.\n\n' % (bird.wdr['item'], bird.wdr['revision'], bird.wd_day()))
                for pid, sts in bird.wdr['statements'].items():
                    for st in sts:
                        if bird.wd(pid) is bird.wdr:         # a tied bird's status is read in another item: given after this one
                            f.write('%s %s %s\n' % (pid, bird.wd_line(st), bird.wd_ref_line(st)))
                if bird.wds is not bird.wdr:
                    # a bird taken by its row of the list of ties (tools/ties.py): the status is the one of the item the row names for it
                    f.write('\nWikidata, item %s, revision %s (last changed on %s), which Wikidata holds under the name %s: the page’s conservation status is read in it.\n\n'
                            % (bird.wds['item'], bird.wds['revision'], bird.wd_day(bird.wds), bird.tie['status_held_under_the_name']))
                    for st in bird.wds['statements'].get('P141', []):
                        f.write('P141 %s %s\n' % (bird.wd_line(st), bird.wd_ref_line(st)))
                f.write('\nProperties the tool reads: %s\n' % ', '.join('%s (%s)' % (k, v) for k, v in sections.wikidata_entity.PROPS.items()))
            with open(os.path.join(folder, bird.slug + '-book.txt'), 'w', encoding='utf-8') as f:
                f.write('The passages of the proved data for this bird (the books read), each with its id, its book and its page.\n\n')
                for e in list(bird.data['headings']) + list(bird.data['items']):
                    f.write('[%s] %s [%s]\n' % (e['id'], make.words(e), make.cite_long(e['volume'], e.get('page'), make.signer_of(e))))
                f.write('\nThese are the passages taken into the data, not the whole pages. The page ranges a note gives for a book’s account of the bird '
                        'are those of the first layout’s notes, which were held against the books’ pages there; they cannot be checked from this file.\n')
            doc['for_the_not_found'] = [bird.slug + '-article.txt', bird.slug + '-wikidata.txt', bird.slug + '-book.txt']
        with open(os.path.join(folder, bird.slug + '.json'), 'w', encoding='utf-8') as f:
            json.dump(doc, f, indent=1, ensure_ascii=False)
            f.write('\n')
        print('%-24s %3d items to read (%s)' % (bird.slug, len(todo), ', '.join('%s %d' % (k, sum(1 for i in todo if i['kind'] == k)) for k in ('say', 'fig', 'none', 'note', 'map', 'status', 'label'))))


def merge(rnd, only=None):
    """With slugs: only those birds' answers, each into the bird's own file (page/sections/readings/<scientific name>.json)."""
    if only:
        for slug in only:
            merge_one(rnd, slug)
        return
    folder = os.path.join(SECOND, 'round-%s' % rnd)
    path = os.path.join(PAGE, 'sections', 'readings.json')
    record = make.read_json(path)
    added = 0
    for name in sorted(os.listdir(folder)):
        if not name.endswith('-answers.json'):
            continue
        doc = make.read_json(os.path.join(folder, name[:-len('-answers.json')] + '.json'))
        items = {it['id']: it for it in doc['items']}
        answers = make.read_json(os.path.join(folder, name))['answers']
        missing = set(items) - {a['id'] for a in answers}
        if missing:
            raise SystemExit('%s: no answer for %s' % (name, ', '.join(sorted(missing))))
        for a in answers:
            it = items[a['id']]
            if a['verdict'] not in ('true', 'doubt', 'false'):
                raise SystemExit('%s: %s: a verdict is true, doubt or false, not %r' % (name, a['id'], a['verdict']))
            key = sections.reading_key(it['line'], it['grounds'])
            sha = hashlib.sha256(key.encode('utf-8')).hexdigest()
            if any(r['bird'] == doc['scientific'] and r.get('key_sha256', r.get('key')) in (sha, key) and r['round'] == rnd for r in record['readings']):
                continue
            record['readings'].append(kept({'bird': doc['scientific'], 'fact': a['id'], 'kind': it['kind'], 'round': rnd, 'verdict': a['verdict'],
                                            'note': a.get('note', ''), 'key': key}, it['line'], it.get('rests_on')))
            added += 1
        print('%-40s %s' % (name, ', '.join('%s %d' % (v, sum(1 for a in answers if a['verdict'] == v)) for v in ('true', 'doubt', 'false'))))
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(record, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('readings.json: %d added, %d in all' % (added, len(record['readings'])))


def merge_one(rnd, slug):
    folder = os.path.join(SECOND, 'round-%s' % rnd)
    doc = make.read_json(os.path.join(folder, slug + '.json'))
    items = {it['id']: it for it in doc['items']}
    answers = make.read_json(os.path.join(folder, slug + '-answers.json'))['answers']
    missing = set(items) - {a['id'] for a in answers}
    if missing:
        raise SystemExit('%s: no answer for %s' % (slug, ', '.join(sorted(missing))))
    os.makedirs(os.path.join(PAGE, 'sections', 'readings'), exist_ok=True)
    path = os.path.join(PAGE, 'sections', 'readings', doc['scientific'] + '.json')
    record = make.read_json(path) if os.path.exists(path) else {
        'about': 'A second reader’s verdict on every line, note, title and name of this bird’s page in sections, held to the very words read and the words they rest on.',
        'readings': []}
    added = 0
    for a in answers:
        if a['id'] not in items:
            continue
        it = items[a['id']]
        if a['verdict'] not in ('true', 'doubt', 'false'):
            raise SystemExit('%s: %s: a verdict is true, doubt or false, not %r' % (slug, a['id'], a['verdict']))
        key = sections.reading_key(it['line'], it['grounds'])
        sha = hashlib.sha256(key.encode('utf-8')).hexdigest()
        if any(r.get('key_sha256', r.get('key')) in (sha, key) and r['round'] == rnd for r in record['readings']):
            continue
        record['readings'].append(kept({'bird': doc['scientific'], 'fact': a['id'], 'kind': it['kind'], 'round': rnd, 'verdict': a['verdict'],
                                        'note': a.get('note', ''), 'key': key}, it['line'], it.get('rests_on')))
        added += 1
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(record, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print('%-28s %s; %d added, %d in the bird’s file' % (slug, ', '.join('%s %d' % (v, sum(1 for a in answers if a['verdict'] == v)) for v in ('true', 'doubt', 'false')),
                                                         added, len(record['readings'])))
    for a in answers:
        if a['verdict'] != 'true' and a['id'] in items:
            print('  %-5s %-10s %s\n        the line: %s' % (a['verdict'], a['id'], a.get('note', ''), items[a['id']]['line']))


if __name__ == '__main__':
    if sys.argv[1:2] == ['keep']:
        keep(sys.argv[2:])
        raise SystemExit(0)
    if len(sys.argv) < 3 or sys.argv[1] not in ('hand-out', 'merge'):
        raise SystemExit(__doc__)
    if sys.argv[1] == 'hand-out':
        hand_out(sys.argv[2], sys.argv[3:])
    else:
        merge(sys.argv[2], sys.argv[3:])
