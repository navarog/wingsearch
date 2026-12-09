#!/usr/bin/env python3
"""red_run_ties.py: the checker of the pages in sections (test_sections.py) and the generator, run on changed copies of
the pages of birds that are taken by their row of the list of ties (tools/in/ties.json, tools/ties.py).

    SECTIONS_ONLY=<names> SECTIONS_OUT_DIR=<their pages, built> python3 -I page/red_run_ties.py <file for the record> [words of a change …]

The changes are made as page/red_run_sections.py makes its own (its copy, its ways of changing a page, a spec, a
pinned file): each in a copy of the build, of the pinned files and of the pages with their record; nothing of the
build itself is touched. A change is answered when the checker, run on that copy, is red in the tests the change
names, or, where the change says so, when the generator refuses in plain words to build the changed page (a
generator that ends in a traceback has not refused). At the end the checker runs on an unchanged copy and must be
green.

No bird is named here: the pages of tied birds are made by the halves that have them. Each change picks, among the
pages that are built, the first bird it can be made on (a bird whose status comes from another item than its page's;
one whose article comes from another item than the card's own; one that statements tie; one whose row names an item
of which the page shows nothing; one that the site's own species link ties; one without a row). A change for which
no such page is built is LEFT OUT and named; a build without a page of a tied bird has nothing to change, and the
run ends with 1. So the run says how many kinds of page it saw: pages of a bird of kind STATUS, of one of kind UNTIED
and of one of kind ARTICLE that is tied by two steps, with a page of a bird without a row beside them, are enough for
every change to be made (the proof pages of the build that made this tool are such pages).

What is planted:
  on the disk     the name in the words at the status changed; the words at the status, at the article, of the site's
                  own species link taken off the page; the words of a tie, and the opening of a box that reads another
                  item, put on the page of a bird without a row; the
                  id of a statement of the tie, the tie's property, Wikidata's words for that property, an item of the
                  row from which the page shows nothing, each written into the page; the property written into the
                  record;
  made again      a spec that leaves out the item of the status, names another item for the page, gives a bird
                  without a row an item for its status, or rests a figure on the property of the tie; the pinned data
                  of an item of the row changed, with the list of pinned files told the new bytes (a statement of the
                  tie gone, the status without its reference, another taxon name); the list of ties changed by hand (a
                  name, the words a row asks for); the site's title taken from the links of a bird that only the
                  site's link ties; a fixed line of the tie reworded in the generator and not read again;
  in a tool       the sheet for translation gives the words of a tie the rule of Wikidata's own words (whose labels
                  come from Wikidata in the language), where the name in them must stay as it is.

Standard library only. No request, no browser, no model call.
"""
import hashlib
import html
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'tools'))
import red_run_sections as base  # noqa: E402  (the copy, the ways of changing a page, a spec, a pinned file)
import sections  # noqa: E402
import ties  # noqa: E402
import wikidata_entity  # noqa: E402

REFUSES = 'the generator refuses'
SAYS = 'test_a_tied_bird_says_under_which_name_wikidata_holds_what_it_took'
TAKES = 'test_what_a_tied_bird_takes_is_what_its_row_names_and_stands_in_the_pinned_items'
NO_FACT = 'test_the_tie_is_nowhere_shown_as_a_fact'
NO_WORD = 'test_a_bird_without_a_row_shows_no_word_of_a_tie'
THE_LIST = 'test_the_list_of_ties_is_what_the_list_of_the_44_and_the_answers_make'
FIXED = 'test_the_fixed_lines_of_this_build_are_the_ones_a_reader_read'
FICTA = 'Avis ficta'


def birds():
    """The birds whose pages are built: [{name, slug, row}] (row: the bird's row of the list of ties, None without one)."""
    names = sorted(f[:-5] for f in os.listdir(sections.SPECS) if f.endswith('.json'))
    if os.environ.get('SECTIONS_ONLY'):
        names = [n for n in names if n in os.environ['SECTIONS_ONLY'].split(',')]
    out = []
    for n in names:
        with open(os.path.join(sections.SPECS, n + '.json'), encoding='utf-8') as f:
            out.append({'name': n, 'slug': json.load(f)['slug'], 'row': ties.of(n)})
    return out


# ---- which bird a change is made on ----
def any_tied(b):
    return b['row'] is not None


def status_of_another_item(b):
    return b['row'] is not None and b['row']['status_item'] != b['row']['article_item']


def article_of_another_item(b):
    return b['row'] is not None and b['row']['article_item'] != b['row']['card_item']


def tied_by_statements(b):
    return b['row'] is not None and bool(b['row']['tie_statements'])


def unshown(row):
    return [q for q in row['items'] if q not in (row['status_item'], row['article_item'])]


def with_an_item_not_shown(b):
    return b['row'] is not None and bool(unshown(b['row']))


def tied_by_the_site(b):
    return b['row'] is not None and 'site-link' in b['row']['says']


def without_a_row(b):
    return b['row'] is None


# ---- the ways of changing ----
def page_of(top, b):
    return base.page(top, b['slug'])


def into_the_page(top, b, words):
    """Words written into the page, where a reader sees them: a paragraph before the end of the body."""
    base.edit(page_of(top, b), '</body>', '<p>%s</p></body>' % html.escape(words))


def cut(path, pattern):
    text = base.slurp(path)
    new, n = re.subn(pattern, '', text, count=1, flags=re.S)
    if n != 1:
        raise SystemExit('red run: %r is not in %s; the change cannot be made' % (pattern[:60], path))
    base.spit(path, new)


def sources_of(top, b, change):
    path = os.path.join(top, 'build', 'page', 'sections', 'specs', b['name'] + '.json')
    with open(path, encoding='utf-8') as f:
        sp = json.load(f)
    change(sp['sources'])
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(sp, f, indent=1, ensure_ascii=False)
        f.write('\n')


def pinned_data(top, b, q, change):
    """The pinned data of an item changed, and the bird's own list of pinned files told the new bytes: the files then
    agree with each other, and only what the data says is another thing."""
    rel = 'sections/wikidata/%s.json' % q
    path = os.path.join(top, 'sources', rel)
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    change(d['entities'][q])
    raw = json.dumps(d, ensure_ascii=False).encode('utf-8')
    with open(path, 'wb') as f:
        f.write(raw)
    own = os.path.join(top, 'build', 'tools', 'sections-sources', b['name'] + '.json')
    with open(own, encoding='utf-8') as f:
        doc = json.load(f)
    if rel not in doc['files']:
        raise SystemExit('red run: %s is not in the list of pinned files of %s' % (rel, b['name']))
    doc['files'][rel].update(bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest())
    with open(own, 'w', encoding='utf-8') as f:
        json.dump(doc, f, indent=1, ensure_ascii=False)
        f.write('\n')


def the_list(top, b, change):
    path = os.path.join(top, 'build', 'tools', 'in', 'ties.json')
    with open(path, encoding='utf-8') as f:
        doc = json.load(f)
    change(doc['birds'][b['name']])
    with open(path, 'w', encoding='utf-8') as f:
        f.write(ties.text_of(doc))


# ---- the changes ----
def c_name_changed(top, b):
    row = b['row']
    base.edit(page_of(top, b), html.escape(sections.TIE_WORDS['status-name'] % row['status_held_under_the_name']), html.escape(sections.TIE_WORDS['status-name'] % FICTA))


def c_status_words_off(top, b):
    cut(page_of(top, b), r'<p class="whose sx-tie">.*?</p>')


def c_article_words_off(top, b):
    cut(page_of(top, b), r' ?<span data-wd="tie:article:article-name">.*?</span>')


def c_site_link_off(top, b):
    cut(page_of(top, b), r' ?<span data-wd="tie:(?:status|article):site-link">.*?</span>')


def c_words_on_a_bird_without_a_row(top, b):
    base.edit(page_of(top, b), '</body>', '<p class="whose sx-tie"><span data-wd="tie:status:status-name">%s</span></p></body>'
              % html.escape(sections.TIE_WORDS['status-name'] % FICTA))


def c_frame_on_a_bird_without_a_row(top, b):
    into_the_page(top, b, sections.TIE_WORDS['article-name'] % FICTA)


def c_box_of_another_item_on_a_bird_without_a_row(top, b):
    into_the_page(top, b, sections.WD_LINE_TIED % ('Q1', FICTA, 'mass', '1 gram', ''))


def c_statement_id(top, b):
    into_the_page(top, b, b['row']['tie_statements'][0]['statement'])


def c_property(top, b):
    into_the_page(top, b, 'Wikidata ties the two names (%s).' % b['row']['tie_statements'][0]['property'])


def c_property_words(top, b):
    s = b['row']['tie_statements'][0]
    labels = wikidata_entity.labels_of(base.slurp(os.path.join(top, 'sources', 'sections', 'wikidata', s['on'] + '.html')))
    if s['property'] not in labels:
        raise SystemExit('red run: the pinned page of %s has no words for %s' % (s['on'], s['property']))
    into_the_page(top, b, 'Wikidata says of the two names: %s.' % labels[s['property']])


def c_item_not_shown(top, b):
    into_the_page(top, b, 'See also %s.' % unshown(b['row'])[0])


def c_property_in_the_record(top, b):
    path = os.path.join(top, 'out', 'PAGE-TEXTS.tsv')
    text = sections.TIE_WORDS['status-name'] % b['row']['status_held_under_the_name']
    lines = base.slurp(path).split('\n')
    hit = [k for k, l in enumerate(lines) if ('sections/%s.html' % b['slug']) in l and text in l]
    if not hit:
        raise SystemExit('red run: the record has no row of the words at the status of %s' % b['name'])
    lines[hit[0]] = lines[hit[0]].replace(text, text + ' (%s)' % b['row']['tie_statements'][0]['property'])
    base.spit(path, '\n'.join(lines))


def c_spec_without_the_status_item(top, b):
    sources_of(top, b, lambda s: s.pop('wikidata_status'))


def c_spec_another_page_item(top, b):
    row = b['row']
    other = [q for q in row['items'] if q != row['article_item']][0]
    sources_of(top, b, lambda s: s.update(wikidata=other))


def c_spec_status_item_for_a_bird_without_a_row(top, b):
    sources_of(top, b, lambda s: s.update(wikidata_status='Q28920876'))


def c_figure_on_the_tie(top, b):
    prop = b['row']['tie_statements'][0]['property']

    def change(o):
        if o.get('id') == 'status' and o.get('wd') == 'P141':
            o['wd'] = prop
            return True
        return False
    base.spec(top, b['name'], change)


def c_pinned_tie_statement_gone(top, b):
    s = b['row']['tie_statements'][0]

    def change(e):
        e['claims'][s['property']] = [c for c in e['claims'][s['property']] if c['id'].lower() != s['statement'].lower()]
    pinned_data(top, b, s['on'], change)


def c_pinned_status_without_reference(top, b):
    def change(e):
        for c in e['claims']['P141']:
            c['references'] = []
    pinned_data(top, b, b['row']['status_item'], change)


def c_pinned_another_name(top, b):
    def change(e):
        for c in e['claims']['P225']:
            c['mainsnak']['datavalue']['value'] = FICTA
    pinned_data(top, b, b['row']['status_item'], change)


def c_list_name_by_hand(top, b):
    the_list(top, b, lambda r: r.update(status_held_under_the_name=FICTA))


def c_list_says_by_hand(top, b):
    the_list(top, b, lambda r: r.update(says=[k for k in r['says'] if k != 'status-name']))


def c_sites_title_gone(top, b):
    path = os.path.join(top, 'build', 'page', 'sections', 'links', b['name'] + '.json')
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    if 'w' not in d:
        raise SystemExit('red run: the links of %s have no title' % b['name'])
    del d['w']
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(d, f, indent=1, ensure_ascii=False)
        f.write('\n')


def c_fixed_line_reworded(top, b):
    base.edit(os.path.join(top, 'build', 'page', 'sections.py'), "'status-name': 'Wikidata holds this status under the name %s.'",
              "'status-name': 'Wikidata keeps this status under the name %s.'")


def c_sheet_rule_of_wikidatas_words(top, b):
    base.edit(os.path.join(top, 'build', 'tools', 'sections_texts.py'),
              "rule = TIE_RULE if t['mark'] == 'data-wd' and t['key'].startswith('tie:') else RULES.get(", "rule = RULES.get(")


# (what, the bird it is made on, the change, made again?, what must answer)
CHANGES = [
    ('the name in the words at the status changed on the page (“%s”)' % FICTA, any_tied, c_name_changed, False, [SAYS]),
    ('the words at the status taken off the page', any_tied, c_status_words_off, False, [SAYS]),
    ('the words at the article taken out of the Sources', article_of_another_item, c_article_words_off, False, [SAYS]),
    ('the words of the site’s own species link taken off the page', tied_by_the_site, c_site_link_off, False, [SAYS]),
    ('the words of a tie, with their mark, put on the page of a bird without a row', without_a_row, c_words_on_a_bird_without_a_row, False, [NO_WORD]),
    ('the frame of the words at the article, without a mark, written into the page of a bird without a row', without_a_row, c_frame_on_a_bird_without_a_row, False, [NO_WORD]),
    ('the opening of a box that reads another item under a name written into the page of a bird without a row', without_a_row, c_box_of_another_item_on_a_bird_without_a_row, False, [NO_WORD]),
    ('the id of a statement of the tie written into the page', tied_by_statements, c_statement_id, False, [NO_FACT]),
    ('the property of the tie written into the page', tied_by_statements, c_property, False, [NO_FACT]),
    ('Wikidata’s words for the property of the tie written into the page', tied_by_statements, c_property_words, False, [NO_FACT]),
    ('an item of the row from which the page shows nothing written into the page', with_an_item_not_shown, c_item_not_shown, False, [NO_FACT]),
    ('the property of the tie written into the record (PAGE-TEXTS.tsv)', tied_by_statements, c_property_in_the_record, False, [NO_FACT]),
    ('the spec leaves out the item of the status, made again', status_of_another_item, c_spec_without_the_status_item, True, REFUSES),
    ('the spec names another item of the row for the page, made again', any_tied, c_spec_another_page_item, True, REFUSES),
    ('the spec of a bird without a row names an item for its status, made again', without_a_row, c_spec_status_item_for_a_bird_without_a_row, True, REFUSES),
    ('the spec rests the status on the property of the tie, made again', tied_by_statements, c_figure_on_the_tie, True, REFUSES),
    ('a statement of the tie taken out of the pinned data, the list of pinned files told the new bytes, made again', tied_by_statements, c_pinned_tie_statement_gone, True, REFUSES),
    ('the status of the pinned data left without its reference, the list of pinned files told the new bytes, made again', any_tied, c_pinned_status_without_reference, True, REFUSES),
    ('the taxon name of the pinned data of the status item changed, the list of pinned files told the new bytes, made again', any_tied, c_pinned_another_name, True, REFUSES),
    ('the name under which the status is held changed by hand in the list of ties, made again', any_tied, c_list_name_by_hand, True, REFUSES),
    ('the words a row asks for changed by hand in the list of ties (no name at the status), made again', any_tied, c_list_says_by_hand, True, [THE_LIST, SAYS]),
    ('the site’s title taken from the links of a bird that only the site’s link ties, made again', tied_by_the_site, c_sites_title_gone, True, REFUSES),
    ('a fixed line of the tie reworded in the generator and not read again, made again', any_tied, c_fixed_line_reworded, True, [FIXED]),
    ('the sheet for translation gives the words of a tie the rule of Wikidata’s own words (tools/sections_texts.py)', any_tied, c_sheet_rule_of_wikidatas_words, False, [SAYS]),
]


def main():
    record, only = sys.argv[1], sys.argv[2:]
    have = birds()
    tied = [b for b in have if b['row'] is not None]
    head = 'the pages built: %d, of them %d of birds taken by a row of the list of ties (%s)' % (
        len(have), len(tied), ', '.join('%s, kind %s' % (b['name'], b['row']['kind']) for b in tied) or 'none')
    print(head, flush=True)
    if not tied:
        print('no page of a bird of the list of ties is built: nothing can be changed, and nothing is proved')
        sys.exit(1)
    lines, answered, total, left = [head, ''], 0, 0, 0
    for what, pick, change, again, want in CHANGES:
        if only and not any(o in what for o in only):
            continue
        on = [b for b in have if pick(b)]
        if not on:
            left += 1
            lines.append('LEFT OUT %s\n         no page it can be made on is built (%s)' % (what, pick.__name__.replace('_', ' ')))
            print(lines[-1], flush=True)
            continue
        b = on[0]
        total += 1
        top = base.copy()
        try:
            change(top, b)
            refused = broke = ''
            if again:
                code, out = base.run(top, 'sections.py')
                if code != 0:
                    refused = out.strip().split('\n')[-1]
                    if 'Traceback (most recent call last)' in out:
                        broke = refused
            if want == REFUSES:
                ok = bool(refused) and not broke
                lines.append('%s  %s [%s]\n         the generator: %s' % ('RED    ' if ok else 'NOT RED', what, b['name'],
                                                                         ('ended in a traceback, not in plain words: ' + broke) if broke else refused or 'built the page'))
            elif refused:
                ok = False
                lines.append('NOT RED  %s [%s]\n         the generator refused before the checker could run: %s' % (what, b['name'], refused))
            else:
                code, out = base.run(top, 'test_sections.py')
                red = base.red_tests(out)
                ok = code != 0 and all(t in red for t in want)
                lines.append('%s  %s [%s]\n         red: %s%s' % ('RED    ' if ok else 'NOT RED', what, b['name'], ', '.join(red) or 'nothing',
                                                                   '' if ok else '\n         wanted: ' + ', '.join(want)))
            answered += ok
        finally:
            shutil.rmtree(top, ignore_errors=True)
        print(lines[-1], flush=True)
    top = base.copy()
    try:
        code, out = base.run(top, 'test_sections.py')
        green = code == 0
        tail = out.strip().split('\n')[-3:]
    finally:
        shutil.rmtree(top, ignore_errors=True)
    lines.append('%s  an unchanged copy\n         %s' % ('GREEN  ' if green else 'NOT GREEN', ' | '.join(t for t in tail if t.strip())))
    print(lines[-1], flush=True)
    summary = '%d of %d changes answered, %d left out for want of a page; the unchanged copy is %s' % (answered, total, left, 'green' if green else 'NOT GREEN')
    with open(record, 'w', encoding='utf-8') as f:
        f.write('The checker and the generator on changed copies of the pages of tied birds (page/red_run_ties.py)\n\n' + '\n'.join(lines) + '\n\n' + summary + '\n')
    print(summary)
    sys.exit(0 if answered == total and total and green else 1)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    main()
