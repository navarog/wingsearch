#!/usr/bin/env python3
"""Puts the points line back on the German bonus cards of the Asia expansion (ids 1039 to 1049).

In i18n/de.xlsx, sheet Bonuses, the `VP` cell of these eleven cards held the card's entry in the
German appendix of the expansion, 94 to 597 characters of it, and no points line. The site draws
`VP` where a card's points are printed, so each of these cards showed that text there, running out
of the card, and no points; and because the `Note` cell was empty, the dialog showed the English
appendix entry under "Appendix entry".

    scripts/transform/de-asia-bonus-cards.py            # change i18n/de.xlsx
    scripts/transform/de-asia-bonus-cards.py --check    # say what would change, write nothing
    scripts/transform/run.py language-to-json           # then make the language files again

What it does to each of the eleven rows:

  * the text of `VP` moves to `Note`, as it stands. It is not written here: the script takes what
    the cell holds and holds it to its SHA-256, so a text that was changed meanwhile is not moved
    without a word;
  * `VP` gets the points line the German card prints, for the two cards whose printed line was
    read (PRINTED below), and is left empty on the other nine. For an empty cell the site shows
    the English text of that field, so those nine show the English points line under their German
    name and condition. A line that somebody made up is not a printed line and does not go into
    the workbook.

And to two conditions, which now say what the card prints (CONDITIONS below).

The workbooks are binary and several branches edit them, so this is a script that can be run
again and not a change made by hand: on a newer master, take master's i18n/de.xlsx, run this,
and make the language files again. A workbook that is already changed is left alone. A row
that is in neither state, before or after, stops the script with the cell's name.

It needs Python 3 and nothing else. Only the cells named above are written, in the sheet's XML:
saving a workbook through a spreadsheet library writes every part of it anew. Every other part of
the file is written back with the bytes it had.
"""

import argparse
import hashlib
import io
import os
import re
import sys
import zipfile
from html import escape, unescape

HERE = os.path.dirname(os.path.abspath(__file__))
WORKBOOK = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'i18n', 'de.xlsx')
SHEET = 'Bonuses'

# The eleven cards: id -> (English name, SHA-256 of its entry in the German appendix, as the
# workbook writes it, with <br> and <ul> for the appendix's line breaks and bullets).
CARDS = {
    1039: ('Avian Theriogenologist', 'e9671bef4cc757d697c9ab66b0de2777afda525d1acefe349fb6fe0138123354'),
    1040: ('Endangered Species Protector', '1a136e89d792026f7708746bf8da736318cf3594519724d4fcc6c0b648099097'),
    1041: ('Forest Population Monitor', '2f1c1c55085329ee5e48d2828886349184f4992850edbcf42637c4e121581281'),
    1042: ('Forest Ranger', '580a8d13b54468245c0e57def007eb905d84c3047a9b361f3b3fe438a0d51b20'),
    1043: ('Grassland Population Monitor', '2f1c1c55085329ee5e48d2828886349184f4992850edbcf42637c4e121581281'),
    1044: ('Grassland Ranger', '580a8d13b54468245c0e57def007eb905d84c3047a9b361f3b3fe438a0d51b20'),
    1045: ('Pellet Dissector', '24a29ec0e43566177b0c54da26b4c4ede5fa315742c56771d7d3120b4d762a33'),
    1046: ('Small Clutch Specialist', '54af788f8710d37bf439ce24b8d4397013d2390faabbd4122ecf97158f3178ff'),
    1047: ('Wetland Population Monitor', '2f1c1c55085329ee5e48d2828886349184f4992850edbcf42637c4e121581281'),
    1048: ('Wetland Ranger', '580a8d13b54468245c0e57def007eb905d84c3047a9b361f3b3fe438a0d51b20'),
    1049: ('Winter Feeder', '803cbdd630a8e2aef63d803793863e8b94c81e7727b511648cb62a89f49e5779'),
}

# The points lines that were read on a German card, in the site's form: `[point]` is the card's
# point symbol and `; ` parts its columns. test/de-asia-bonus-cards.test.mjs says where each was
# read. A card that is not here has no points line in the workbook.
PRINTED = {
    1040: '3[point] pro Vogel',
    1045: '2 - 3 gelagerte: 3[point]; 4+ gelagerte: 6[point]',
}

# Two conditions, as the workbook had them and as the card prints them. The Gewölleanalytiker
# prints a fish and a rodent symbol where the workbook had the appendix's words for them; the
# condition of Bewahrer gefährdeter Arten ends without a full stop.
CONDITIONS = {
    1040: ('Vögel, mit denen du Bonuskarten ziehen oder werten kannst.',
           'Vögel, mit denen du Bonuskarten ziehen oder werten kannst'),
    1045: ('Auf Vögeln gelagerte Fisch- und Nager-Futtermarker',
           'Auf Vögeln gelagerte [fish] und [rodent]'),
}

COLUMNS = {'id': 'A', 'English name': 'B', 'Condition': 'E', 'VP': 'G', 'Note': 'H'}

CELL = re.compile(r'<c\b([^>]*?)(?:/>|>(.*?)</c>)', re.S)
ROW = re.compile(r'<row\b([^>]*?)(?:/>|>(.*?)</row>)', re.S)


class Stop(Exception):
    """The workbook is not one this script knows how to change."""


def attributes(tag):
    return {name: unescape(value) for name, value in re.findall(r'([\w:]+)="([^"]*)"', tag)}


def sheet_part(parts):
    """The name of the part that holds the sheet."""
    sheets = [attributes(tag) for tag in re.findall(r'<sheet\b[^>]*>', parts['xl/workbook.xml'].decode('utf-8'))]
    found = [sheet for sheet in sheets if sheet.get('name') == SHEET]
    if not found:
        raise Stop(f'the workbook has no sheet named {SHEET}')
    rels = [attributes(tag) for tag in re.findall(r'<Relationship\b[^>]*>', parts['xl/_rels/workbook.xml.rels'].decode('utf-8'))]
    target = [rel['Target'] for rel in rels if rel.get('Id') == found[0]['r:id']][0]
    return target.lstrip('/') if target.startswith('/') else 'xl/' + target


def shared_strings(parts):
    """The workbook's table of shared strings, for a workbook that a spreadsheet program saved."""
    if 'xl/sharedStrings.xml' not in parts:
        return []
    items = re.findall(r'<si\b[^>]*?(?:/>|>(.*?)</si>)', parts['xl/sharedStrings.xml'].decode('utf-8'), flags=re.S)
    return [text_of(item) for item in items]


def text_of(xml):
    """The text of a string: its runs, without the reading aids a sheet can carry."""
    xml = re.sub(r'<rPh\b.*?</rPh>', '', xml, flags=re.S)
    return ''.join(unescape(text) for text in re.findall(r'<t\b[^>]*?(?:/>|>(.*?)</t>)', xml, flags=re.S))


def value_of(cell, strings):
    """What a cell holds, as text; '' for an empty one."""
    if cell is None:
        return ''
    tag, inside = cell
    kind = attributes(tag).get('t', 'n')
    if inside is None:
        return ''
    if kind == 'inlineStr':
        return text_of(inside)
    value = re.search(r'<v\b[^>]*>(.*?)</v>', inside, flags=re.S)
    if value is None:
        return ''
    if kind == 's':
        return strings[int(value.group(1))]
    if kind in ('n', 'str'):
        return unescape(value.group(1))
    raise Stop(f'a cell of the kind "{kind}" is one this script does not read')


def text_cell(ref, style, text):
    """A cell that holds a text, the way the workbook writes one."""
    if text != text.strip() or '\n' in text:
        raise Stop(f'{ref}: a text that begins or ends with a blank, or has a line break, is not written by this script')
    style = f' s="{style}"' if style is not None else ''
    return f'<c r="{ref}"{style} t="inlineStr"><is><t>{escape(text, quote=False)}</t></is></c>'


def empty_cell(ref, style):
    style = f' s="{style}"' if style is not None else ''
    return f'<c r="{ref}"{style} t="n" />'


def column_number(ref):
    number = 0
    for letter in re.match(r'[A-Z]+', ref).group():
        number = number * 26 + ord(letter) - 64
    return number


def change_row(row_xml, number, card, strings, report):
    """One card's row, changed; the row as it is when there is nothing to change."""
    tag, inside = ROW.match(row_xml).groups()
    cells = {}
    for found in CELL.finditer(inside or ''):
        ref = attributes(found.group(1)).get('r')
        if not ref:
            raise Stop(f'row {number}: a cell that does not say where it stands')
        # (the cell's tag, what is inside it): nothing inside for a cell written `<c ... />`.
        cells[re.match(r'[A-Z]+', ref).group()] = (found.group(1), found.group(2))

    name, appendix = CARDS[card]
    cell = lambda field: cells.get(COLUMNS[field])
    here = lambda field: f'{SHEET}!{COLUMNS[field]}{number}'
    value = lambda field: value_of(cell(field), strings)
    style = lambda field, other: attributes((cell(field) or cell(other) or ('', None))[0]).get('s')
    sha = lambda text: hashlib.sha256(text.encode('utf-8')).hexdigest()

    if value('English name') != name:
        raise Stop(f'{here("English name")} is {value("English name")!r}, and card {card} is {name!r}: '
                   f'the ids of the sheet have moved (scripts/transform/sync-i18n-sheets.py)')

    new = {}
    printed = PRINTED.get(card, '')
    vp, note = value('VP'), value('Note')
    if note == '' and sha(vp) == appendix:
        new['Note'] = text_cell(f'{COLUMNS["Note"]}{number}', style('Note', 'VP'), vp)
        new['VP'] = (text_cell(f'{COLUMNS["VP"]}{number}', style('VP', 'Note'), printed) if printed
                     else empty_cell(f'{COLUMNS["VP"]}{number}', style('VP', 'Note')))
        report.append(f'{here("VP")} -> {here("Note")}: the appendix entry, {len(vp)} characters')
        report.append(f'{here("VP")}: {printed!r}' if printed else f'{here("VP")}: empty, so the site shows the English points line')
    elif not (sha(note) == appendix and vp == printed):
        raise Stop(f'{here("VP")} and {here("Note")} are in neither state this script knows: the appendix entry in VP and '
                   f'Note empty, or the appendix entry in Note and VP {"holding " + repr(printed) if printed else "empty"}. '
                   f'VP holds {vp[:60]!r}, Note holds {note[:60]!r}')

    if card in CONDITIONS:
        old, corrected = CONDITIONS[card]
        if value('Condition') == old:
            new['Condition'] = text_cell(f'{COLUMNS["Condition"]}{number}', style('Condition', 'VP'), corrected)
            report.append(f'{here("Condition")}: {old!r} -> {corrected!r}')
        elif value('Condition') != corrected:
            raise Stop(f'{here("Condition")} is neither the text this script corrects nor the corrected one: {value("Condition")!r}')

    if not new:
        return row_xml
    written = {column: f'<c{cell_tag}/>' if cell_inside is None else f'<c{cell_tag}>{cell_inside}</c>'
               for column, (cell_tag, cell_inside) in cells.items()}
    for field, xml in new.items():
        written[COLUMNS[field]] = xml
    return f'<row{tag}>' + ''.join(written[column] for column in sorted(written, key=column_number)) + '</row>'


def change(workbook, check):
    with zipfile.ZipFile(workbook) as source:
        infos = source.infolist()
        parts = {info.filename: source.read(info.filename) for info in infos}

    part = sheet_part(parts)
    strings = shared_strings(parts)
    xml = parts[part].decode('utf-8')
    report, seen = [], set()

    def one(match):
        row_xml = match.group(0)
        number = attributes(match.group(1)).get('r')
        first = CELL.search(match.group(2) or '')
        if first is None or not attributes(first.group(1)).get('r', '').startswith(COLUMNS['id']):
            return row_xml
        try:
            card = int(float(value_of((first.group(1), first.group(2)), strings) or 0))
        except ValueError:
            return row_xml
        if card not in CARDS:
            return row_xml
        if card in seen:
            raise Stop(f'card {card} has two rows in the sheet')
        seen.add(card)
        return change_row(row_xml, number, card, strings, report)

    changed = ROW.sub(one, xml)
    missing = sorted(set(CARDS) - seen)
    if missing:
        raise Stop(f'the sheet has no row for {", ".join(map(str, missing))}')

    name = os.path.relpath(workbook)
    if not report:
        print(f'{name}: nothing to change')
        return False
    print(f'{name}:')
    for line in report:
        print('    ' + line)
    if check:
        return True

    parts[part] = changed.encode('utf-8')
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w') as target:
        for info in infos:
            target.writestr(info, parts[info.filename])
    with open(workbook, 'wb') as file:
        file.write(out.getvalue())
    print('    now make the language files again: scripts/transform/run.py language-to-json')
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('workbook', nargs='?', default=WORKBOOK, help='the German workbook (default: i18n/de.xlsx)')
    parser.add_argument('--check', action='store_true', help='say what would change and exit non-zero if anything would')
    args = parser.parse_args()
    try:
        changed = change(args.workbook, args.check)
    except Stop as stop:
        print(f'{os.path.relpath(args.workbook)}: {stop}', file=sys.stderr)
        return 2
    return 1 if args.check and changed else 0


if __name__ == '__main__':
    sys.exit(main())
