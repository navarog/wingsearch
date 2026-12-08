#!/usr/bin/env python3
"""Adds the historical plates' interface strings to the translation workbooks, and takes out the retired ones.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/plates/add-strings.py            # template, every language workbook, the language JSON
    scripts/plates/add-strings.py --check    # report what is missing, write nothing

It does five things, each a no-op when already done:

  0. takes the rows of the strings that strings.json lists under `retired` out of the Other sheet
     of the template and of every language workbook, with whatever a translator wrote in them;
  1. appends the strings of scripts/plates/strings.json that i18n/template.xlsx lacks to its Other
     sheet (the English text is the key; the Translated cell is left empty);
  2. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new Other rows into
     every language workbook;
  3. writes the translations strings.json carries into the Translated cells that are still empty.
     A cell that holds anything is a translator's and is left alone, so the workbook, not
     strings.json, is where a wording is improved;
  4. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

Steps 1 to 4 only ever add. A string that master's workbooks never had goes away the way this
docstring begins: from master's workbooks. A string that master's workbooks have, and that the
site shows no more, is listed under `retired` and leaves by step 0: a sentence that is reworded
gets a new key, and the old key's translations, which say the old thing, go with its row.

A string nobody has translated is shown in English, so the site works in every language at once.
Needs openpyxl (the transform group of scripts/requirements.txt) and Node: the last step runs
the two tools of scripts/i18n, which read the workbooks into the translation memory and build
the language files from it.
"""

import argparse
import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
from copy import copy

HERE = os.path.dirname(os.path.abspath(__file__))
TRANSFORM = os.path.join(os.path.dirname(HERE), 'transform')
SHEET, KEY_COLUMN, TRANSLATION_COLUMN = 'Other', 'English name', 'Translated'


def load_sync():
    """sync-i18n-sheets.py as a module: it knows how to save these workbooks without losing parts."""
    spec = importlib.util.spec_from_file_location('sync_i18n_sheets', os.path.join(TRANSFORM, 'sync-i18n-sheets.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def retire(sync, path, retired, check):
    """Takes the rows of the retired strings out of one workbook's Other sheet."""
    import openpyxl
    from openpyxl.utils import get_column_letter, range_boundaries
    name = os.path.basename(path)
    wb = openpyxl.load_workbook(path)
    sync.resolve_formulas(wb, openpyxl.load_workbook(path, data_only=True), [])
    ws = wb[SHEET]
    key_col = sync.header_row(ws)[KEY_COLUMN]
    gone = {sync.as_key(string) for string in retired}
    rows = [r for r in range(2, ws.max_row + 1) if sync.as_key(ws.cell(row=r, column=key_col).value) in gone]
    if not rows:
        return False
    print(f'{name}: {"would take out" if check else "taking out"} {len(rows)} retired row(s) of {SHEET}')
    for row in rows:
        print(f'    {ws.cell(row=row, column=key_col).value!r}')
    if check:
        return True

    # From the last one up, so that a row's number is still its own when its turn comes.
    for row in reversed(rows):
        ws.delete_rows(row)
    for table in ws.tables.values():
        left, top, right, bottom = range_boundaries(table.ref)
        bottom -= sum(1 for row in rows if top < row <= bottom)
        table.ref = f'{get_column_letter(left)}{top}:{get_column_letter(right)}{bottom}'
        if table.autoFilter is not None:
            table.autoFilter.ref = table.ref

    with tempfile.NamedTemporaryFile(suffix='.xlsx', delete=False) as tmp:
        wb.save(tmp.name)
    sync.restore_parts(path, tmp.name)
    shutil.move(tmp.name, path)
    return True


def add_to_template(sync, strings, check):
    import openpyxl
    wb = openpyxl.load_workbook(sync.TEMPLATE)
    report = []
    sync.resolve_formulas(wb, openpyxl.load_workbook(sync.TEMPLATE, data_only=True), report)
    ws = wb[SHEET]
    header = sync.header_row(ws)
    key_col = header[KEY_COLUMN]
    have = {sync.as_key(ws.cell(row=r, column=key_col).value) for r in range(2, ws.max_row + 1)}
    missing = [s for s in strings if sync.as_key(s) not in have]
    if not missing:
        print('template.xlsx: every string is there')
        return False
    print(f'template.xlsx: {"would add" if check else "adding"} {len(missing)} row(s) to {SHEET}')
    for string in missing:
        print(f'    {string!r}')
    if check:
        return True

    row = sync.last_row(ws, key_col)
    for string in missing:
        row += 1
        for name, column in header.items():
            cell = ws.cell(row=row, column=column)
            cell._style = copy(ws.cell(row=2, column=column)._style)
            cell.value = string if name == KEY_COLUMN else None
    for table in ws.tables.values():
        start = table.ref.split(':')[0]
        table.ref = f'{start}:{ws.cell(row=row, column=max(header.values())).coordinate}'
        if table.autoFilter is not None:
            table.autoFilter.ref = table.ref

    with tempfile.NamedTemporaryFile(suffix='.xlsx', delete=False) as tmp:
        wb.save(tmp.name)
    sync.restore_parts(sync.TEMPLATE, tmp.name)
    shutil.move(tmp.name, sync.TEMPLATE)
    return True


def add_translations(sync, language, texts, check):
    """Fills the empty Translated cells of one language workbook from strings.json."""
    import openpyxl
    path = os.path.join(sync.I18N, f'{language}.xlsx')
    wb = openpyxl.load_workbook(path)
    sync.resolve_formulas(wb, openpyxl.load_workbook(path, data_only=True), [])
    ws = wb[SHEET]
    header = sync.header_row(ws)
    key_col, translation_col = header[KEY_COLUMN], header[TRANSLATION_COLUMN]
    rows = {sync.as_key(ws.cell(row=r, column=key_col).value): r for r in range(2, ws.max_row + 1)}

    filled = []
    for string, text in texts.items():
        row = rows.get(sync.as_key(string))
        if row is None:
            # Only while checking: the row is one the earlier steps would have added.
            if not check:
                raise SystemExit(f'{language}.xlsx has no row for {string!r}')
            filled.append(string)
            continue
        cell = ws.cell(row=row, column=translation_col)
        if cell.value is None or not str(cell.value).strip():
            cell.value = text
            filled.append(string)
    if not filled:
        return False
    print(f'{language}.xlsx: {"would fill in" if check else "filling in"} {len(filled)} translation(s)')
    for string in filled:
        print(f'    {string!r}')
    if check:
        return True

    with tempfile.NamedTemporaryFile(suffix='.xlsx', delete=False) as tmp:
        wb.save(tmp.name)
    sync.restore_parts(path, tmp.name)
    shutil.move(tmp.name, path)
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    with open(os.path.join(HERE, 'strings.json'), encoding='utf-8') as f:
        listed = json.load(f)
    strings = list(listed['strings'])
    retired = list(listed.get('retired', {}).get('strings', {}))
    both = [string for string in retired if string in strings]
    if both:
        raise SystemExit(f'strings.json lists as retired what it also lists as a string: {both}')
    translations = {language: texts for language, texts in listed.get('translations', {}).items() if language != 'about'}
    for language, texts in translations.items():
        unknown = [string for string in texts if string not in strings]
        if unknown:
            raise SystemExit(f'strings.json translates into {language} what it does not list: {unknown}')

    sync = load_sync()
    drift = False
    if retired:
        workbooks = sorted(os.path.join(sync.I18N, name) for name in os.listdir(sync.I18N) if name.endswith('.xlsx'))
        for path in workbooks:
            drift = retire(sync, path, retired, args.check) or drift
    drift = add_to_template(sync, strings, args.check) or drift

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
    else:
        subprocess.run(sync_script, check=True)
    for language, texts in sorted(translations.items()):
        drift = add_translations(sync, language, texts, args.check) or drift
    if args.check:
        return 1 if drift else 0
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
