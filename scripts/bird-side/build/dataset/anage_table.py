#!/usr/bin/env python3
"""anage_table.py: what AnAge gives for every card of the site, as tables made by one command.

    python3 -I -B dataset/anage_table.py make  --archive <file> --coverage <cards.tsv> --out <folder> [--records <folder>]
    python3 -I -B dataset/anage_table.py check --archive <file> --coverage <cards.tsv> --out <folder> [--records <folder>]
                                               exit 1, naming every table of the folder that is not what `make` writes today

`--coverage` is the table of the site's cards, one line a card (id, kind, set, name, scientific, page, parts_missing):
`page` holds the address of the card's page where it has one, `parts_missing` the parts that page lacks. `--records`
is a folder with the record of each page (<page>.tsv, the build's 36 columns); it is needed for the last two tables.

    ANAGE-FACTS.tsv          a line a card: whether its name has a row, the row's key, the cells of each of the six
                             facts, the sentence the rule writes or why it writes none, the page and its missing parts
    NOT-FOUND.tsv            every card without a row, with why, and the nearest row as a lead that nothing uses
    ANAGE-RECORD.tsv         every line the rule writes for the cards, in the form of the build's record
    TEXTS-TO-TRANSLATE.tsv   the fixed words as patterns with a place for the figure; nothing is translated
    COUNTS.json              the counts of all of these
    ON-THE-PAGES.tsv         (with --records) for each line of a card that has a page: does the page have a figure of
                             that kind already, by what that was told, how the two figures stand to each other, and
                             the page's own note where it says that it looked for such a figure and found none
    DIFFERS.tsv              (with --records) what a person has to read: every pair of a page's figure and AnAge's that
                             are not the same number, and every figure or sentence of a page of which it cannot be told
                             whether it states the thing (a contradiction in words can stand only among these)

Standard library only. No request. Nothing of the build's own code is loaded.
"""
import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import anage  # noqa: E402
import anage_record  # noqa: E402
import anage_rule  # noqa: E402
import anage_stands  # noqa: E402

CARD_COLUMNS = ['id', 'kind', 'set', 'name', 'scientific', 'page', 'parts_missing']
ROW_COLUMNS = ['row', 'hagrid', 'row_common_name', 'specimen_origin', 'sample_size', 'data_quality', 'source', 'references']
FACT_COLUMNS = ['cells', 'line', 'why_none', 'part', 'page_lacks_the_part']
FACTS_HEAD = CARD_COLUMNS + ROW_COLUMNS + ['%s_%s' % (f, c) for f in anage_rule.FACT_IDS for c in FACT_COLUMNS]
NOT_FOUND_HEAD = ['id', 'name', 'scientific', 'page', 'why', 'lead_hagrid', 'lead_name', 'lead_common_name', 'lead_how']
ON_THE_PAGES_HEAD = ['id', 'name', 'scientific', 'page', 'fact', 'part', 'page_lacks_the_part', 'line', 'cells', 'decision', 'told',
                     'the_pages_figures', 'relations', 'differs', 'the_page_says_it_found_none']
DIFFERS_HEAD = ['id', 'name', 'scientific', 'page', 'fact', 'page_statement', 'page_figure', 'page_source_kind', 'page_source', 'page_entry',
                'told', 'relation', 'decision', 'hagrid', 'anage_cells', 'specimen_origin', 'sample_size', 'data_quality', 'anage_line']
TEXTS_HEAD = ['page', 'mark', 'key', 'text', 'made_from', 'translate', 'rule', 'words']
EVERY_PAGE = '(every page with such a line)'
DIFFERING = (anage_stands.OUTSIDE, anage_stands.OTHER)


def read_cards(path):
    with open(path, encoding='utf-8', newline='') as f:
        cards = list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))
    lacking = [c for c in CARD_COLUMNS if cards and c not in cards[0]]
    if lacking or not cards:
        raise SystemExit('%s is no table of cards: it lacks %s' % (path, ', '.join(lacking) or 'every line'))
    return cards


def cells_words(cells):
    return '; '.join('%s=%s' % (c, v) for c, v in cells)


def lacks(card, part):
    """yes or no for a card with a page: does the page lack the part the fact belongs to; '' for a card without a page."""
    if not card['page']:
        return ''
    return 'yes' if part in [p.strip() for p in card['parts_missing'].split(',') if p.strip()] else 'no'


def facts_table(table, cards):
    """The line of every card: (the table's lines, [(card, row, [(fact id, what the rule made)])] for what follows)."""
    key, out, made_of = table.pin['table']['key'], [], []
    for card in cards:
        row, why = anage.row_for(table, card['scientific'])
        line = {c: card[c] for c in CARD_COLUMNS}
        line.update(dict.fromkeys(ROW_COLUMNS, ''), row=why)
        made = []
        if row is not None:
            line.update(hagrid=row[key], row_common_name=row['Common name'], specimen_origin=row[anage_rule.ORIGIN], sample_size=row[anage_rule.SAMPLE],
                        data_quality=row[anage_rule.QUALITY], source=anage_rule.source_words(row['Source']), references=row['References'])
            made = anage_rule.lines(row)
        for fid in anage_rule.FACT_IDS:
            _, part, _, columns, _, _ = anage_rule.fact(fid)
            m = dict(made).get(fid)
            line['%s_cells' % fid] = cells_words([(c, row[c]) for c in columns]) if row is not None else ''
            line['%s_line' % fid] = (m['line'] or '') if m else ''
            line['%s_why_none' % fid] = why if m is None else ('%s%s' % (m['why'], ': %s' % m['detail'] if m['detail'] else '') if m['line'] is None else '')
            line['%s_part' % fid] = part
            line['%s_page_lacks_the_part' % fid] = lacks(card, part)
        out.append(line)
        made_of.append((card, row, made))
    return out, made_of


def not_found_table(table, cards):
    out = []
    for card in cards:
        row, why = anage.row_for(table, card['scientific'])
        if row is not None:
            continue
        lead = anage.nearest(table, card['scientific']) or {'key': '', 'name': '', 'common': '', 'how': 'no row is near'}
        out.append({'id': card['id'], 'name': card['name'], 'scientific': card['scientific'], 'page': card['page'], 'why': why,
                    'lead_hagrid': lead['key'], 'lead_name': lead['name'], 'lead_common_name': lead['common'], 'lead_how': lead['how']})
    return out


def record_table(table, made_of, pin):
    read, out = anage_record.readings(), []
    for card, row, made in made_of:
        for _, m in made:
            if m['line'] is not None:
                out += anage_record.rows_of(m, row, pin, ('sections/%s.html' % card['page']) if card['page'] else '', read)
    return out


def texts_table():
    """The fixed words for the translation line: each pattern once, with its places; the counted things; the words of the
    box and of the sources."""
    def line(mark, key, text, made_from, translate, rule):
        return {'page': EVERY_PAGE, 'mark': mark, 'key': key, 'text': text, 'made_from': made_from, 'translate': translate, 'rule': rule,
                'words': str(len(text.split()))}

    out = []
    for name, text in anage_rule.PATTERNS.items():
        out.append(line('data-fact', 'anage:pattern:%s' % name, text, 'fixed: a pattern of dataset/anage_rule.py, filled from the cells of the bird’s row',
                        'part', 'a pattern: the name “AnAge” and the sign “g” stay; {figure} and {figure2} are places for digits, which stay; '
                                '{unit} and {unit2} are places for a counted thing, which has its own line here; {also} and {also2} are places '
                                'for nothing or for a second unit in brackets, which has its own line here; every other word is translated'))
    for thing, (one, many) in anage_rule.UNITS.items():
        for word, when in ((one, 'exactly 1'), (many, 'every other number')):
            out.append(line('data-label', 'anage:unit:%s:%s' % (thing, 'one' if word == one else 'many'), word,
                            'fixed: a counted thing of dataset/anage_rule.py', 'yes',
                            'a counted thing after a figure, used for %s; a language with more forms of a counted thing needs its own rule' % when))
    for key, text, rule in (
            ('years', anage_rule.ALSO_YEARS, 'the same number in whole years, in brackets after a number of days that is a whole multiple of 365; {figure} is a place '
                                             'for digits, {unit} for the counted thing “year” or “years”, which has its own line here; the brackets stay'),
            ('kilograms', anage_rule.ALSO_KILOGRAMS, 'the same weight in kilograms, in brackets after a weight of 1,000 g or more; {figure} is a place for digits '
                                                     '(three that count), the sign “kg” and the brackets stay; “about” is translated')):
        out.append(line('data-fact', 'anage:also:%s' % key, text, 'fixed: a second unit of dataset/anage_rule.py, worked out from the cell by a fixed sum', 'part', rule))
    for key, text, translate, rule in (
            ('box:title', anage_rule.BOX_TITLE, 'part', 'the small title of a box; the name “AnAge” stays'),
            ('box:cells', anage_rule.BOX_CELLS, 'part', 'the name “AnAge” and what stands in the places stay: the build, the row’s key, the scientific name, and '
                                                         'the cells with their column names, which are the data set’s own words; “Build” and “entry” are translated'),
            ('box:references', anage_rule.BOX_REFERENCES, 'part', 'a line in this site’s own words; the name “AnAge” stays'),
            ('box:source', anage_rule.BOX_SOURCE, 'part', 'the name “AnAge”, the build and the licence’s name stay; the day is written as the language writes a day'),
            ('box:link', anage_rule.BOX_LINK, 'part', 'the words of a link; the name “AnAge” stays'),
            ('sources:line', anage_rule.SOURCES_LINE, 'part', 'the names “AnAge” and of the body that keeps it, the build and the licence’s name stay; '
                                                               'the day is written as the language writes a day'),
            ('sources:link', anage_rule.SOURCES_LINK, 'no', 'a name'),
            ('sources:licence', anage_rule.LICENCE_LINK, 'yes', 'the words of a link; the build’s own list of fixed words has them already')):
        out.append(line('data-source' if key.endswith(('cells', 'source', 'line')) else 'data-label', 'anage:%s' % key, text,
                        'fixed: the words behind a line’s “i” and in a page’s sources (dataset/anage_rule.py)', translate, rule))
    if anage_rule.SOURCES_HOLDER:
        out.append(line('data-source', 'anage:sources:holder', anage_rule.SOURCES_HOLDER, 'fixed: the words that name the holder in a page’s sources (dataset/anage_rule.py)',
                        'part', 'the holder’s name, which stands in the place {holder}, stays'))
    return out


def records_in(folder):
    """Gives the lines of a page's record by the page's address, for records that lie in a folder, a file a page."""
    def read(page):
        with open(os.path.join(folder, '%s.tsv' % page), encoding='utf-8', newline='') as f:
            return list(csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE))
    return read


def figure_words(f):
    return '%s [%s, %s, %s]: %s' % (f['fact'], f['kind'], f['source_kind'], f['part'], ' '.join(f['shown'].split()))


def on_the_pages(made_of, record_of_page):
    """For each line of a card that has a page: what the page's record has of that kind, and what follows from it.
    `record_of_page` gives the lines of a page's record for its address."""
    lines, pairs = [], []
    for card, row, made in made_of:
        if not card['page'] or row is None or not any(m['line'] for _, m in made):
            continue
        record = record_of_page(card['page'])
        has, notes = anage_stands.page_has(record), anage_stands.says_not_found(record)
        for fid, m in made:
            if m['line'] is None:
                continue
            decision, findings = anage_stands.decide(fid, has.get(fid, []), notes.get(fid, ''))
            cells = [v for _, v in m['cells']]
            relations = [anage_stands.relation(f, fid, cells) for f in findings]
            lines.append({'id': card['id'], 'name': card['name'], 'scientific': card['scientific'], 'page': card['page'], 'fact': fid, 'part': m['part'],
                          'page_lacks_the_part': lacks(card, m['part']), 'line': m['line'], 'cells': cells_words(m['cells']), 'decision': decision,
                          'told': ' | '.join(f['told'] for f in findings), 'the_pages_figures': ' | '.join(figure_words(f) for f in findings),
                          'relations': ' | '.join(relations),
                          'differs': ('yes' if any(r in DIFFERING for r in relations) else 'no') if decision == anage_stands.HAS else '',
                          'the_page_says_it_found_none': notes.get(fid, '')})
            for f, r in zip(findings, relations):
                if decision == anage_stands.MAYBE or r != anage_stands.SAME:
                    pairs.append({'id': card['id'], 'name': card['name'], 'scientific': card['scientific'], 'page': card['page'], 'fact': fid,
                                  'page_statement': f['fact'], 'page_figure': ' '.join(f['shown'].split()), 'page_source_kind': f['source_kind'],
                                  'page_source': f['source'], 'page_entry': f['entry'], 'told': f['told'], 'relation': r, 'decision': decision, 'hagrid': row['HAGRID'],
                                  'anage_cells': cells_words(m['cells']), 'specimen_origin': row[anage_rule.ORIGIN], 'sample_size': row[anage_rule.SAMPLE],
                                  'data_quality': row[anage_rule.QUALITY], 'anage_line': m['line']})
    return lines, pairs


def counts(table, cards, facts, not_found, record, pages_lines=None, pairs=None):
    out = {'release': table.pin['release']['name'], 'rows': len(table.rows), 'bird_rows': len(table.birds),
           'bird_rows_by_quality': {}, 'cards': len(cards), 'cards_with_a_page': sum(1 for c in cards if c['page']),
           'cards_with_a_row': sum(1 for f in facts if f['row'] == anage.FOUND),
           'cards_with_a_row_and_no_page': sum(1 for f in facts if f['row'] == anage.FOUND and not f['page']),
           'cards_without_a_row': {}, 'cards_with_a_row_by_quality': {}, 'facts': {}, 'record_lines': len(record)}
    for r in table.birds:
        q = r[anage_rule.QUALITY]
        out['bird_rows_by_quality'][q] = out['bird_rows_by_quality'].get(q, 0) + 1
    for n in not_found:
        out['cards_without_a_row'][n['why']] = out['cards_without_a_row'].get(n['why'], 0) + 1
    for f in facts:
        if f['row'] == anage.FOUND:
            out['cards_with_a_row_by_quality'][f['data_quality']] = out['cards_with_a_row_by_quality'].get(f['data_quality'], 0) + 1
    total = {'lines': 0, 'lines_for_cards_without_a_page': 0, 'lines_for_cards_with_a_page': 0, 'lines_where_the_page_lacks_the_part': 0}
    for fid in anage_rule.FACT_IDS:
        with_row = [f for f in facts if f['row'] == anage.FOUND]
        filled = [f for f in with_row if any(pair.split('=', 1)[1] for pair in f['%s_cells' % fid].split('; '))]
        lines = [f for f in facts if f['%s_line' % fid]]
        why = {}
        for f in with_row:
            if not f['%s_line' % fid]:
                word = f['%s_why_none' % fid].split(':')[0]
                why[word] = why.get(word, 0) + 1
        one = {'part': anage_rule.fact(fid)[1], 'cards_with_a_filled_cell': len(filled),
               'cards_with_a_filled_cell_and_no_page': sum(1 for f in filled if not f['page']),
               'lines': len(lines), 'lines_for_cards_without_a_page': sum(1 for f in lines if not f['page']),
               'lines_for_cards_with_a_page': sum(1 for f in lines if f['page']),
               'lines_where_the_page_lacks_the_part': sum(1 for f in lines if f['%s_page_lacks_the_part' % fid] == 'yes'),
               'no_line_though_a_row': why}
        for k in total:
            total[k] += one[k]
        out['facts'][fid] = one
    out['all_facts'] = total
    if pages_lines is not None:
        on = {'lines': len(pages_lines), 'stands': 0,
              'stands_where_the_page_says_it_found_none': sum(1 for l in pages_lines if l['decision'] == anage_stands.STANDS and l['the_page_says_it_found_none']),
              'held_back_the_page_has_the_figure': 0, 'held_back_cannot_be_told': 0,
              'of_those_the_page_has': {'differs': 0, 'the_same_or_inside_the_span': 0, 'not_compared': 0}, 'pairs_listed': len(pairs), 'by_fact': {}}
        for l in pages_lines:
            by = on['by_fact'].setdefault(l['fact'], {'stands': 0, 'held_back_the_page_has_the_figure': 0, 'held_back_cannot_be_told': 0, 'differs': 0})
            word = {anage_stands.STANDS: 'stands', anage_stands.HAS: 'held_back_the_page_has_the_figure', anage_stands.MAYBE: 'held_back_cannot_be_told'}[l['decision']]
            on[word] += 1
            by[word] += 1
            if l['decision'] == anage_stands.HAS:
                rel = l['relations'].split(' | ')
                if l['differs'] == 'yes':
                    on['of_those_the_page_has']['differs'] += 1
                    by['differs'] += 1
                elif any(r in (anage_stands.SAME, anage_stands.INSIDE) for r in rel):
                    on['of_those_the_page_has']['the_same_or_inside_the_span'] += 1
                else:
                    on['of_those_the_page_has']['not_compared'] += 1
        on['pairs_where_the_page_has_the_figure'] = sum(1 for p in pairs if p['decision'] == anage_stands.HAS)
        on['pairs_where_it_cannot_be_told'] = sum(1 for p in pairs if p['decision'] == anage_stands.MAYBE)
        on['pairs_by_relation'], on['pairs_that_cannot_be_told_by_how_they_were_found'] = {}, {}
        for p in pairs:
            into, word = (on['pairs_by_relation'], p['relation']) if p['decision'] == anage_stands.HAS else (on['pairs_that_cannot_be_told_by_how_they_were_found'], p['told'])
            into[word] = into.get(word, 0) + 1
        out['on_the_pages'] = on
    return out


def tsv(head, rows):
    for r in rows:
        for c in head:
            if '\t' in str(r[c]) or '\n' in str(r[c]):
                raise SystemExit('a cell of a table holds a tab or a line end (%s)' % c)
    return '\t'.join(head) + '\n' + ''.join('\t'.join(str(r[c]) for c in head) + '\n' for r in rows)


def make(archive, coverage, records=None):
    """{file name: its text} of every table, made from the pinned archive, the table of cards and the pages' records."""
    pin = anage.read_pin()
    table = anage.load(archive, pin, anage_rule.COLUMNS + anage_rule.QUALIFYING)
    cards = read_cards(coverage)
    facts, made_of = facts_table(table, cards)
    not_found = not_found_table(table, cards)
    record = record_table(table, made_of, pin)
    bad = anage_record.problems(record, table, pin)
    if bad:
        raise SystemExit('the record this command makes does not hold: %s (%s)' % (bad[0]['says'], bad[0]['bird']))
    out = {'ANAGE-FACTS.tsv': tsv(FACTS_HEAD, facts), 'NOT-FOUND.tsv': tsv(NOT_FOUND_HEAD, not_found),
           'ANAGE-RECORD.tsv': tsv(anage_record.COLUMNS, record), 'TEXTS-TO-TRANSLATE.tsv': tsv(TEXTS_HEAD, texts_table())}
    lines = pairs = None
    if records:
        lines, pairs = on_the_pages(made_of, records_in(records))
        order = {anage_stands.OUTSIDE: 0, anage_stands.OTHER: 0, anage_stands.INSIDE: 1, anage_stands.NOT_COMPARED: 2}
        pairs.sort(key=lambda p: order[p['relation']])
        out['ON-THE-PAGES.tsv'] = tsv(ON_THE_PAGES_HEAD, lines)
        out['DIFFERS.tsv'] = tsv(DIFFERS_HEAD, pairs)
    out['COUNTS.json'] = json.dumps(counts(table, cards, facts, not_found, record, lines, pairs), ensure_ascii=False, indent=1) + '\n'
    return out


def main(argv):
    def value(flag):
        return argv[argv.index(flag) + 1] if flag in argv and argv.index(flag) + 1 < len(argv) else None

    archive, coverage, out, records = value('--archive'), value('--coverage'), value('--out'), value('--records')
    if not argv or argv[0] not in ('make', 'check') or not (archive and coverage and out):
        sys.stderr.write(__doc__)
        return 2
    try:
        made = make(archive, coverage, records)
    except anage.Refused as e:
        print('refused: %s' % e)
        return 1
    if argv[0] == 'make':
        os.makedirs(out, exist_ok=True)
        for name, text in sorted(made.items()):
            with open(os.path.join(out, name), 'w', encoding='utf-8', newline='') as f:
                f.write(text)
            print('%-24s %d lines' % (name, text.count('\n')))
        return 0
    bad = 0
    for name, text in sorted(made.items()):
        path = os.path.join(out, name)
        if not os.path.isfile(path):
            print('missing: %s' % name)
            bad += 1
            continue
        with open(path, encoding='utf-8', newline='') as f:
            there = f.read()
        if there != text:
            a, b = there.split('\n'), text.split('\n')
            at = next((n for n, (x, y) in enumerate(zip(a, b), 1) if x != y), min(len(a), len(b)) + 1)
            print('differs: %s, first at line %d' % (name, at))
            bad += 1
    print('%d of the %d tables are not what this command makes today' % (bad, len(made)) if bad else 'the %d tables are what this command makes today' % len(made))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
