#!/usr/bin/env python3
"""sections_texts.py: the texts of the pages in sections, for the translation line; and their word counts beside the
first layout's.

    python3 -I sections_texts.py [names.de.json names.fr.json …]

writes, into the folder the pages are in:

    TEXTS-TO-TRANSLATE.tsv   every text of the pages in the form of PAGE-TEXTS.tsv (page, mark, key, text, made_from)
                             with three more columns: translate (yes, part, no), the rule that says so, and the
                             number of words
    TRANSLATION.md           words to translate per page, what is never translated, and the birds' names in the
                             languages of the names files given (the Wikidata names files)
    WORDS.md                 words of each part and of the page, beside the same bird's page in the first layout

A text is counted once per page, however often the page shows it.

Standard library only. No request.
"""
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = os.path.join(os.path.dirname(HERE), 'page')
sys.path.insert(0, PAGE)
import sections  # noqa: E402
import make  # noqa: E402

COLUMNS = make.TEXT_COLUMNS + ['translate', 'rule', 'words']
# names and marks that stay as they are in every language
NAMES = {'Wikipedia', 'Wikidata', 'eBird', 'All About Birds', '×', 'Wikipedia · CC BY-SA 4.0'}
UNITS = {'cm', 'g', 'kg', 'km/h', 'm', '°', '%'}

RULES = {
    'say': ('yes', 'a line in this site’s own words'),
    'none': ('yes', 'a line in this site’s own words (what was read for it: in part, the titles stay)'),
    'fig': ('part', 'a figure: the digits and the unit’s sign stay; a hedge (“about”, “up to”) and a counted thing (“eggs”, “days”) are words'),
    'number': ('part', 'a book’s figure: the digits and the unit’s sign stay; the decimal sign follows the language'),
    'wd': ('part', 'Wikidata’s value: taken from Wikidata’s own label in the language (a Red List status: the Red List’s own name there), never coined'),
    'wikidata': ('part', 'Wikidata’s value: taken from Wikidata’s own label in the language, never coined'),
    'wpw': ('yes', 'a word or two of Wikipedia’s under a picture: translated as a word; the box behind it keeps the English sentence'),
    'wpq': ('no', 'Wikipedia’s own words in a block under CC BY-SA 4.0: shown as written; a translation beside it is a new text under the same licence (DECISION S7)'),
    'quote': ('no', 'a book’s exact words: shown as printed'),
    'word': ('no', 'a book’s exact words: shown as printed (under a food picture or on the map a translation may stand beside them: the first layout’s rule)'),
    'card': ('part', 'what the game card prints: the game’s own translation of the card'),
    'ds': ('no', 'a line that a fixed pattern makes of a cell of a data set: no text of its own to translate. Its pattern is translated once, for every page '
                 '(the rows whose key begins “anage:”), and the digits stay'),
    'data-passage': ('no', 'the source’s own words, as the source has them'),
    'data-licence': ('no', 'the name of the source and of its licence'),
    'data-source': ('part', 'a citation: the frame is translated; names of authors, titles of books and articles, licence names and numbers stay'),
    'data-credit': ('part', 'a picture’s credit: the frame is translated; names and titles stay'),
    'data-conv': ('part', 'how a figure was read or turned: the frame is translated; the quoted words and the figures stay'),
    'data-wd': ('part', 'what Wikidata says and cites: the frame is translated; Wikidata’s labels come from Wikidata in the language; titles stay'),
    'data-wikidata': ('part', 'what Wikidata says and cites: the frame is translated; titles stay'),
    'data-looked': ('part', 'what was read for a thing not found: the frame is translated; titles and quoted words stay'),
    'data-card': ('no', 'the bird’s name: from the Wikidata names file in the language; the scientific name never changes'),
    'data-whose': ('yes', 'a line in this site’s own words'),
    'data-numlabel': ('yes', 'a label'),
    'data-area': ('yes', 'the name of a place on the map: the map’s own names in the language'),
    'data-frame': ('yes', 'a label'),
    'data-mapnote': ('yes', 'a line in this site’s own words'),
    'alt': ('yes', 'the words for a picture, for a reader who cannot see it'),
    'map-words': ('yes', 'the words for the map, for a reader who cannot see it'),
    'label': ('yes', 'a label of the page'),
}
# The build's fixed words about a bird of the list of ties (tools/ties.py; page/sections.py, TIE_WORDS) carry the mark data-wd and a
# key that begins “tie:”. What stays in them is a scientific name or the title of an article, never a label of Wikidata's in the language.
TIE_RULE = ('part', 'the build’s fixed words about a bird of the list of ties: the frame is translated; the scientific name and the title of an article stay as they are')


# The fixed line of a part that is not written: one text for all pages, to be translated once.
UNWRITTEN_FROM = 'the fixed line of a part that is not written (page/sections.py, UNWRITTEN): the same words on every page that shows it'


def words(text):
    return sections.count_words(text)


def rows_of(b):
    """Every text of a page, once: its statements, its labels, its other texts."""
    page = 'sections/%s.html' % b.slug
    out, seen = [], set()

    def add(mark, key, text, made_from, rule):
        if (mark, text) in seen:
            return
        seen.add((mark, text))
        how, why = rule
        out.append({'page': page, 'mark': mark, 'key': key, 'text': text, 'made_from': made_from, 'translate': how, 'rule': why, 'words': words(text)})

    for f in b.facts:
        add('data-fact', f['id'], f['shown'], 'a statement (%s); FACTS.tsv has its source' % f['kind'], RULES[f['kind']])
    for t in sorted(b.labels):
        if t in NAMES or t in UNITS or re.fullmatch(r'[\d.,]+', t):
            add('data-label', '', t, 'a label (the generator)', ('no', 'a name, a sign of a unit or a number: the same in every language'))
        elif t in ('‹ All cards',):
            add('data-label', '', t, 'a label (the live site’s own)', ('no', 'the live site’s own text: it has its translation already'))
        elif t == sections.UNWRITTEN:
            add('data-label', '', t, UNWRITTEN_FROM, RULES['label'])
        else:
            add('data-label', '', t, 'a label (the generator, or the page’s spec)', RULES['label'])
    for t in b.texts:
        if t['mark'] == 'name':          # a title or a name of the page: it stands above as a label of the page, once
            continue
        rule = TIE_RULE if t['mark'] == 'data-wd' and t['key'].startswith('tie:') else RULES.get(t['mark'], ('part', 'see its mark'))
        add(t['mark'], t['key'], t['text'], t['made_from'], rule)
    return out


def first_layout_words(slug):
    """Words of each part and of the face of the same bird's page in the first layout, counted the same way."""
    path = os.path.join(os.path.dirname(sections.WS), 'first-layout', 'mock', slug + '.html')
    if not os.path.exists(path):
        return None
    with open(path, encoding='utf-8') as f:
        page = f.read()
    face = page.split('<div popover', 1)[0]
    per = {}
    for m in re.finditer(r'<section class="part[^"]*" id="([a-z]+)"[^>]*>(.*?)</section>', face, re.S):
        text = re.sub(r'<svg.*?</svg>', ' ', m.group(2), flags=re.S)
        text = re.sub(r'<button[^>]*class="i".*?</button>', ' ', text, flags=re.S)
        per[m.group(1)] = words(html.unescape(re.sub(r'<[^>]+>', ' ', text)))
    boxes = ' '.join(re.findall(r'<div popover.*', page, re.S))
    return {'parts': per, 'face': sum(v for k, v in per.items() if k != 'sources'), 'sources': per.get('sources', 0),
            'boxes': words(html.unescape(re.sub(r'<[^>]+>', ' ', boxes)))}


def main():
    out = sections.out_dir()
    built = sections.build()
    rows, per_page = [], {}
    for b, page in built:
        rs = rows_of(b)
        rows += rs
        per_page[b] = {how: (sum(1 for r in rs if r['translate'] == how), sum(r['words'] for r in rs if r['translate'] == how)) for how in ('yes', 'part', 'no')}
    if any(f['kind'] == 'ds' for b, _ in built for f in b.facts):
        # The lines of a data set are made of fixed patterns: the patterns and the fixed words of their boxes and their credit go in once,
        # for every page that has such a line (dataset/anage_table.py, texts_table), and are counted with no page's own texts.
        sections.dataset()
        import anage_table
        rows += anage_table.texts_table()
    sections.write_tsv(os.path.join(out, 'TEXTS-TO-TRANSLATE.tsv'), COLUMNS, rows)

    md = ['# The texts of the pages in sections, for the translation line', '',
          '`TEXTS-TO-TRANSLATE.tsv` holds every text of the %d pages once per page, in the form of `PAGE-TEXTS.tsv` (page, mark, key, text, made_from) with three more columns: `translate` (yes, part, no), the `rule` that says so, and the number of `words`.' % len(built), '',
          '## Words to translate, per page', '',
          '| Page | Translate whole: texts | words | Translate in part: texts | words | Never translated: texts | words |', '|---|---|---|---|---|---|---|']
    for b, c in per_page.items():
        md.append('| %s | %d | %d | %d | %d | %d | %d |' % (b.spec['name'], c['yes'][0], c['yes'][1], c['part'][0], c['part'][1], c['no'][0], c['no'][1]))
    md += ['', '“In part” counts the whole text; what stays inside it is named by its rule. The texts never translated are for the most part the sources’ own words behind an “i” (a passage of a book, a statement of Wikidata’s). A sentence of Wikipedia’s is not on a page: its box names the place, and that line is translated in part (the article’s title stays).', '',
           '## What is never translated', '']
    never = [('The source’s own words', 'a passage of a book behind an “i”; a book’s exact words on the page; Wikipedia’s own words in a block marked CC BY-SA 4.0, under a food picture, or quoted as how a figure is written'),
             ('Names of books, articles and their authors', 'in every citation and in the list of sources: “Key to North American Birds”, “A History of the Birds of New Zealand”, “The Fauna of British India: Birds”, the title of a Wikipedia article, the name of a Red List edition'),
             ('Names of sites and licences', 'Wikipedia, Wikidata, eBird, All About Birds; CC BY-SA 4.0, CC0, CC BY 3.0 (“public domain” is a word and is translated)'),
             ('The scientific name', 'as on the card'),
             ('Digits and the signs of units', 'cm, g, km/h, °, %: the sign stays; a figure’s decimal sign and its thousands’ sign follow the language; a counted thing (“eggs”, “days”, “birds”) is a word and is translated'),
             ('Wikidata’s item and property numbers, revision numbers, dates of revisions', 'the date’s form follows the language, the day does not change'),
             ('The bird’s common name', 'is not translated here: it comes from the Wikidata names file in the language')]
    tied = [b for b, _ in built if b.tie is not None]      # the birds taken by a row of the list of ties (tools/ties.py)
    if tied:
        never.append(('The name under which Wikidata holds a status or links an article', 'in the fixed words about a bird of the list of ties (mark `data-wd`, a key that begins `tie:`): '
                      'the scientific name as Wikidata has it, and the title of an article'))
    md += ['| What | Where |', '|---|---|'] + ['| %s | %s |' % x for x in never]
    md += ['', '## The birds’ names, from the Wikidata names files', '']
    files = sys.argv[1:]
    if files:
        langs = []
        for path in files:
            with open(path, encoding='utf-8') as f:
                langs.append((os.path.basename(path)[:-5], json.load(f)['names']))
        md += ['| Bird | Scientific name | ' + ' | '.join(code for code, _ in langs) + ' | Wikidata item, revision |', '|---|---|' + '---|' * len(langs) + '---|']
        for b, _ in built:
            cells = []
            for code, names in langs:
                n = names.get(b.name)
                cells.append('%s (from: %s)' % (n['name'], n['from']) if n else 'none in the file')
                if n and n['revision'] != b.wdr['revision']:
                    cells[-1] += ' [the names file read revision %s]' % n['revision']
            item = '%s, %s' % (b.wdr['item'], b.wdr['revision'])
            if b.wds is not b.wdr:       # a bird of the list of ties whose status is read in another item than the page's
                item += '; the status is read in %s, %s' % (b.wds['item'], b.wds['revision'])
            md.append('| %s | *%s* | %s | %s |' % (b.spec['name'], b.name, ' | '.join(cells), item))
        if tied:
            md += ['', 'The names files were made from the same copies of the items that the pages are built from (the same revisions). For a bird of the list of ties '
                   '(%s) the item named first is the one whose link gives its article, which is not always the card’s own item; where its status is read in another item, '
                   'that item is named after it.' % ', '.join(b.spec['name'] for b in tied)]
        else:
            md += ['', 'The names files were made from the same copies of the items that the pages’ statuses are read from (the same revisions).']
    else:
        md.append('No names file was given.')
    with open(os.path.join(out, 'TRANSLATION.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(md) + '\n')

    w = ['# Words: the pages in sections beside the same birds’ pages in the first layout', '',
         'Counted by `tools/sections_texts.py` on the pages as built: the words a reader meets on the page’s face (statements, labels, captions; not the boxes behind an “i”, not the list of sources), per part and in all; then the list of sources, then the boxes. A figure counts as a word, a unit as a word.', '']
    for b, page in built:
        m = sections.measures_of(b, page)
        boxes = ' '.join(re.findall(r'<div popover.*', page, re.S))
        mine_boxes = words(html.unescape(re.sub(r'<[^>]+>', ' ', boxes)))
        old = first_layout_words(b.slug)
        w += ['## %s' % b.spec['name'], '', '| In sections: part | words | | First layout: part (by its id) | words |', '|---|---|---|---|---|']
        mine = [(p.get('title') or sections.PARTS[p['part']][0], m['words_per_part'].get(p['part'], 0)) for p in b.spec['parts']]
        theirs = [(k, v) for k, v in (old['parts'].items() if old else []) if k != 'sources']
        for k in range(max(len(mine), len(theirs))):
            a = mine[k] if k < len(mine) else ('', '')
            z = theirs[k] if k < len(theirs) else ('', '')
            w.append('| %s | %s | | %s | %s |' % (a[0], a[1], z[0], z[1]))
        w.append('| **The face, in all** | **%d** | | **The face, in all** | **%s** |' % (m['words_on_the_face'], old['face'] if old else 'no page'))
        w.append('| The list of sources | %d | | The list of sources | %s |' % (m['words_in_sources'], old['sources'] if old else ''))
        w.append('| The boxes behind an “i” (%d) | %d | | The boxes behind an “i” | %s |' % (m['boxes'], mine_boxes, old['boxes'] if old else ''))
        w.append('')
        w.append('Statements: %d (%s). Blocks under CC BY-SA: %d. Looked for and not found: %s.' % (
            m['statements'], ', '.join('%s %d' % kv for kv in sorted(m['statements_by_source'].items())), m['cc_by_sa_blocks'], ', '.join(m['not_found']) or 'nothing'))
        w.append('')
        ww = m['wikipedias_words']
        w.append('Wikipedia’s own words on the page, boxes included: %d (in the marked block %d, under food pictures %d, how figures are written in their sentences %d). '
                 'That is %.1f%% of the %d words of the article’s %d sentences. The page cites %d of those sentences; a box names the place of each and links it, and does not show it.' % (
                     ww['in_all'], ww['in_the_marked_block'], ww['under_food_pictures'], ww['how_figures_are_written'], 100 * ww['in_all'] / ww['the_article']['words'],
                     ww['the_article']['words'], ww['the_article']['sentences'], ww['sentences_cited']))
        w.append('')
    with open(os.path.join(out, 'WORDS.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(w) + '\n')
    print('TEXTS-TO-TRANSLATE.tsv: %d rows; TRANSLATION.md; WORDS.md' % len(rows))
    for b, c in per_page.items():
        print('%-22s translate whole %d texts, %d words; in part %d, %d; never %d, %d' % (b.slug, c['yes'][0], c['yes'][1], c['part'][0], c['part'][1], c['no'][0], c['no'][1]))


if __name__ == '__main__':
    main()
