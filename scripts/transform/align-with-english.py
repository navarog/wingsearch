#!/usr/bin/env python3
"""Writes the lines of i18n/aligned-with-english.json into the translation workbooks.

That file is the record of the lines of the workbooks whose numbers were set to the English
card's by machine: for each, the language, the bonus card, the field, the line as it was, the line
as it is now, the English line its numbers were taken from, and that no printed card of the
language was read. This script is the machine. It reads the record and writes exactly its lines:

    scripts/transform/align-with-english.py            # change the workbooks
    scripts/transform/align-with-english.py --check    # say what would change, write nothing
    scripts/transform/run.py language-to-json           # then make the language files again

For each line of the record it finds the card's row in the Bonuses sheet of i18n/<language>.xlsx
and looks at the cell of the field:

  * the line as it was: the cell gets the line of the record;
  * the line of the record: nothing to do;
  * anything else: the script stops with the cell's name and writes no workbook. Somebody has
    changed the line since, and a line that a translator wrote is not written over.

Before it writes anything it holds every line of the record to the English card as the card data
has it today (src/assets/data/bonus.json): the card has the name the record gives it, the record's
English line is the card's, and the line has the English line's numbers and symbols in the same
order. A line that says other numbers than the English card is not one this script writes.

The workbooks are binary and several branches edit them, so this is a script that can be run
again and not a change made by hand: on a newer master, take master's workbooks, run this, and
make the language files again. To align another line, add it to the record and run the script. A
line that was aligned before there was a record is on it too: the script finds it in the workbook
and has nothing to change.

It needs Python 3 and nothing else. Only the cells of the record are written, in the sheet's XML:
saving a workbook through a spreadsheet library writes every part of it anew. Every other part of
the file is written back with the bytes it had. The reader and the writer of a cell are those of
de-asia-bonus-cards.py, beside this file, so that a cell is written in one way.
"""

import argparse
import datetime
import importlib.util
import io
import json
import os
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
RECORD = os.path.join(REPO, 'i18n', 'aligned-with-english.json')
WORKBOOKS = os.path.join(REPO, 'i18n')
ENGLISH = os.path.join(REPO, 'src', 'assets', 'data', 'bonus.json')

# What the record says of every line, word for word.
BASIS = 'aligned with English, no printed card read'
KEYS = ['language', 'card', 'name', 'field', 'was', 'line', 'english', 'wording', 'basis', 'date']
# The fields of a bonus card whose numbers can follow the English card's.
FIELDS = ['VP']


def load_cells():
    spec = importlib.util.spec_from_file_location('workbook_cells', os.path.join(HERE, 'de-asia-bonus-cards.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


cells = load_cells()
Stop = cells.Stop
SHEET = cells.SHEET  # 'Bonuses': the one sheet this script writes


def numbers(line):
    """The numbers and symbols of a line in their order: '4 - 5 Vögel: 3[point]' is 4, 5, 3, [point]."""
    return re.findall(r'\d+|\+|\[[^\]]*\]', line)


def read_record(path, english_path):
    """The lines of the record, each held to the English card as the card data has it."""
    with open(path, encoding='utf-8') as file:
        record = json.load(file)
    with open(english_path, encoding='utf-8') as file:
        english = {card['id']: card for card in json.load(file)}
    lines = record.get('lines') if isinstance(record, dict) else None
    if not isinstance(lines, list):
        raise Stop('the record has no list "lines"')

    seen = set()
    for number, line in enumerate(lines, 1):
        if not isinstance(line, dict) or sorted(line) != sorted(KEYS):
            raise Stop(f'line {number} of the record does not have exactly the fields {", ".join(KEYS)}')
        where = f'{line["language"]} {line["card"]} {line["field"]}'
        if where in seen:
            raise Stop(f'{where} is on the record twice')
        seen.add(where)
        # A language's code as the list of languages writes one: `de`, or `pt-BR` where a language
        # has a region or a script after it. Nothing else can be part of a workbook's name.
        if not re.fullmatch(r'[a-z]{2,3}(-[A-Za-z0-9]{2,8})*', str(line['language'])):
            raise Stop(f'{where}: "language" is not the name of a workbook')
        if line['field'] not in FIELDS:
            raise Stop(f'{where}: "field" is not one of {", ".join(FIELDS)}')
        for field in ('was', 'line', 'english'):
            if not isinstance(line[field], str) or not line[field]:
                raise Stop(f'{where}: "{field}" is not a text')
        if line['basis'] != BASIS:
            raise Stop(f'{where}: "basis" is {line["basis"]!r}, and this script writes lines whose basis is {BASIS!r}')
        try:
            datetime.date.fromisoformat(line['date'])
        except (TypeError, ValueError):
            raise Stop(f'{where}: "date" is not a date written as 2026-12-06')

        card = english.get(line['card'])
        if card is None:
            raise Stop(f'{where}: the card data has no bonus card {line["card"]}. This script writes the {SHEET} sheet only')
        if card['Bonus card'] != line['name']:
            raise Stop(f'{where}: card {line["card"]} is {card["Bonus card"]!r} in the card data, and the record names '
                       f'{line["name"]!r}: the ids have moved')
        if card.get(line['field']) != line['english']:
            raise Stop(f'{where}: the English card says {card.get(line["field"])!r}, and the record says its numbers were '
                       f'taken from {line["english"]!r}')
        if numbers(line['line']) != numbers(line['english']):
            raise Stop(f'{where}: {line["line"]!r} does not have the numbers of the English line, {line["english"]!r}')
        if line['was'] == line['line']:
            raise Stop(f'{where}: "was" and "line" are the same text')
    return lines


def cells_of(xml, row):
    """The cells of a row of the sheet, by the letters of their column."""
    found = {}
    for cell in cells.CELL.finditer(xml, row.start(), row.end()):
        column = re.match(r'[A-Z]+', cells.attributes(cell.group(1)).get('r', ''))
        if column:
            found[column.group()] = cell
    return found


def align(xml, strings, line, report):
    """The sheet with one line of the record written into it; the sheet as it is when the line is there."""
    value = lambda cell: cells.value_of((cell.group(1), cell.group(2)), strings) if cell else ''
    rows = list(cells.ROW.finditer(xml))
    if not rows:
        raise Stop(f'the sheet {SHEET} has no rows')
    columns = {value(cell): column for column, cell in cells_of(xml, rows[0]).items()}
    for header in ('id', 'English name', line['field']):
        if header not in columns:
            raise Stop(f'the first row of {SHEET} has no column "{header}"')

    of_card = []
    for row in rows[1:]:
        in_row = cells_of(xml, row)
        try:
            card = int(float(value(in_row.get(columns['id'])) or 0))
        except ValueError:
            continue
        if card == line['card']:
            of_card.append((cells.attributes(row.group(1)).get('r'), in_row))
    if len(of_card) != 1:
        raise Stop(f'{SHEET} has {len(of_card)} rows for card {line["card"]}')
    number, in_row = of_card[0]

    here = lambda header: f'{SHEET}!{columns[header]}{number}'
    name = value(in_row.get(columns['English name']))
    if name != line['name']:
        raise Stop(f'{here("English name")} is {name!r}, and card {line["card"]} is {line["name"]!r}: '
                   f'the ids of the sheet have moved (scripts/transform/sync-i18n-sheets.py)')

    cell = in_row.get(columns[line['field']])
    now = value(cell)
    if now == line['line']:
        return xml
    if now != line['was']:
        raise Stop(f'{here(line["field"])} is neither the line this script changes nor the line of the record: {now!r}. '
                   f'If the line was changed on purpose, the record is behind the workbook (i18n/README.md)')
    written = cells.text_cell(f'{columns[line["field"]]}{number}', cells.attributes(cell.group(1)).get('s'), line['line'])
    report.append(f'{here(line["field"])} (card {line["card"]}, {line["name"]}): {now!r} -> {line["line"]!r}')
    return xml[:cell.start()] + written + xml[cell.end():]


def planned(workbook, lines):
    """A workbook and what is to change in it: its parts, and what the script would say of each line it writes."""
    with zipfile.ZipFile(workbook) as source:
        infos = source.infolist()
        parts = {info.filename: source.read(info.filename) for info in infos}
    part = cells.sheet_part(parts)
    strings = cells.shared_strings(parts)
    xml = parts[part].decode('utf-8')
    report = []
    for line in lines:
        xml = align(xml, strings, line, report)
    parts[part] = xml.encode('utf-8')
    return infos, parts, report


def write(workbook, infos, parts):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w') as target:
        for info in infos:
            target.writestr(info, parts[info.filename])
    with open(workbook, 'wb') as file:
        file.write(out.getvalue())


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='say what would change and exit non-zero if anything would')
    parser.add_argument('--record', default=RECORD, help='the record (default: i18n/aligned-with-english.json)')
    parser.add_argument('--workbooks', default=WORKBOOKS, help='the folder of the workbooks (default: i18n)')
    parser.add_argument('--english', default=ENGLISH, help='the English bonus cards (default: src/assets/data/bonus.json)')
    args = parser.parse_args()

    try:
        lines = read_record(args.record, args.english)
    except Stop as stop:
        print(f'{os.path.relpath(args.record)}: {stop}', file=sys.stderr)
        return 2

    if not lines:
        # Every line of the record has been read on a printed card since, or none was ever aligned.
        print(f'{os.path.relpath(args.record)}: the record lists no line, so there is nothing to write')
        return 0

    # Every workbook is read and held to the record before one is written: a line in neither state
    # stops the script with all of them as they were.
    plans = []
    for language in sorted({line['language'] for line in lines}):
        workbook = os.path.join(args.workbooks, f'{language}.xlsx')
        try:
            if not os.path.exists(workbook):
                raise Stop('the record names a language that has no workbook')
            plans.append((workbook, *planned(workbook, [line for line in lines if line['language'] == language])))
        except Stop as stop:
            print(f'{os.path.relpath(workbook)}: {stop}', file=sys.stderr)
            return 2

    changed = False
    for workbook, infos, parts, report in plans:
        if not report:
            print(f'{os.path.relpath(workbook)}: nothing to change')
            continue
        changed = True
        print(f'{os.path.relpath(workbook)}:')
        for sentence in report:
            print('    ' + sentence)
        if not args.check:
            write(workbook, infos, parts)
    if changed and not args.check:
        print('now make the language files again: scripts/transform/run.py language-to-json')
    return 1 if args.check and changed else 0


if __name__ == '__main__':
    sys.exit(main())
