#!/usr/bin/env python3
"""Adds the daily puzzle's interface strings to the translation workbooks, and takes out the retired ones.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/daily/add-strings.py            # template, every language workbook, the language JSON
    scripts/daily/add-strings.py --check    # report what is missing, write nothing

The strings are the ones the code shows: scripts/daily/list-strings.mjs reads them from
src/app/daily/daily-words.ts and daily-route.ts (it needs Node 22). The script does four things,
each a no-op when already done:

  0. takes the rows of the sentences that retired.json lists out of the Other sheet of the template
     and of every language workbook, with whatever a translator wrote in them (the step is
     scripts/plates/add-strings.py's own function);
  1. appends the strings that i18n/template.xlsx lacks to its Other sheet (the English text is the
     key; the Translated cell is left empty);
  2. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new Other rows into
     every language workbook;
  3. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

It writes no translation: a string nobody has translated is shown in
English, so the page works in every language at once. A sentence with a place in it, such as
`Guess {n} of {limit}`, keeps the place as it is in a translation.
A sentence that is reworded gets a new key, never a new meaning under the old one: the code shows
the new key, which step 1 adds, and the old key is listed in retired.json with why and leaves by
step 0, because its translations would say what the page no longer says.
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
SHEET, KEY_COLUMN = 'Other', 'English name'


def load_sync():
    """sync-i18n-sheets.py as a module: it knows how to save these workbooks without losing parts."""
    spec = importlib.util.spec_from_file_location('sync_i18n_sheets', os.path.join(TRANSFORM, 'sync-i18n-sheets.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_plates():
    """scripts/plates/add-strings.py as a module: it knows how to take a row out of a workbook."""
    spec = importlib.util.spec_from_file_location('plates_add_strings', os.path.join(os.path.dirname(HERE), 'plates', 'add-strings.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def retired_strings():
    with open(os.path.join(HERE, 'retired.json'), encoding='utf-8') as f:
        return list(json.load(f)['strings'])


def daily_strings():
    listed = subprocess.run(['node', os.path.join(HERE, 'list-strings.mjs')], check=True, capture_output=True, text=True)
    return json.loads(listed.stdout)


def add_to_template(sync, strings, check):
    import openpyxl
    wb = openpyxl.load_workbook(sync.TEMPLATE)
    sync.resolve_formulas(wb, openpyxl.load_workbook(sync.TEMPLATE, data_only=True), [])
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


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    sync = load_sync()
    strings, retired = daily_strings(), retired_strings()
    both = [string for string in retired if string in strings]
    if both:
        raise SystemExit(f'retired.json lists as retired what the puzzle still shows: {both}')
    drift = False
    if retired:
        plates = load_plates()
        workbooks = sorted(os.path.join(sync.I18N, name) for name in os.listdir(sync.I18N) if name.endswith('.xlsx'))
        for path in workbooks:
            drift = plates.retire(sync, path, retired, args.check) or drift
    drift = add_to_template(sync, strings, args.check) or drift

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
