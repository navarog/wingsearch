#!/usr/bin/env python3
"""The words of a card's page in the translation workbooks: one row in, one row out.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/card-page/strings.py            # template, every language workbook, the language JSON
    scripts/card-page/strings.py --check    # report what would change, write nothing

What it does, each step a no-op when already done:

  1. appends the rows of SHOWN that i18n/template.xlsx lacks to its Other sheet, as
     scripts/daily/add-strings.py appends the puzzle's (the English text is the key; the
     Translated cell is left empty);
  2. takes the rows of GONE out of the Other sheet of the template and of every language workbook.
     The scripts that add strings only ever add, and sync-i18n-sheets.py copies the template's rows
     into every workbook and never takes one out, so a row the site no longer shows would be asked
     of every translator for good. A row that somebody has translated is not taken out: the script
     stops and names it, and --translated takes it out all the same;
  3. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new rows into every
     language workbook;
  4. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

Needs openpyxl (the transform group of scripts/requirements.txt) and Node: the last step runs
the two tools of scripts/i18n, which read the workbooks into the translation memory and build
the language files from it.
"""

import argparse
import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
TRANSFORM = os.path.join(SCRIPTS, 'transform')
SHEET, KEY_COLUMN, TRANSLATED = 'Other', 'English name', 'Translated'

# What a card's page says that had no row: the line of the sign a page shows while it waits for its
# pictures and fonts (LOADING in src/app/bird-card/card-page-sign/card-page-sign.component.ts).
SHOWN = ['Loading…']

# What nothing says any more. The bar of a card's page has one control, its cross, named by the
# row `Close`: a card that was opened from the daily puzzle had "Back to Birdle" in its bar, made
# from this row, and nothing else read it. (`All cards`, which the bar also showed, stayed then as
# the link at the top of the puzzle's page, and left the sheets when that link went:
# scripts/daily/retired.json. `Back to the question`, which the bar showed on a card
# that was opened from a rules question, is a row that no page shows, and is left in the sheets.)
GONE = ['Back to {name}']


def load(path, name):
    """A script of the repository as a module: its functions know how to save these workbooks."""
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def take_out(sync, path, keys, check, translated):
    """Takes the rows of `keys` out of the Other sheet of the workbook at `path`. Answers whether it had any."""
    import openpyxl
    wb = openpyxl.load_workbook(path)
    # A formula does not survive the save (sync-i18n-sheets.py says which one that would cost).
    sync.resolve_formulas(wb, openpyxl.load_workbook(path, data_only=True), [])
    ws = wb[SHEET]
    header = sync.header_row(ws)
    key_col = header[KEY_COLUMN]
    wanted = {sync.as_key(key) for key in keys}
    rows = [r for r in range(2, ws.max_row + 1) if sync.as_key(ws.cell(row=r, column=key_col).value) in wanted]
    name = os.path.basename(path)
    if not rows:
        print(f'{name}: has none of the rows that are to go')
        return False

    said = [(ws.cell(row=r, column=key_col).value, ws.cell(row=r, column=header[TRANSLATED]).value)
            for r in rows if TRANSLATED in header]
    kept = [(key, text) for key, text in said if text is not None and str(text).strip()]
    if kept and not translated:
        for key, text in kept:
            print(f'{name}: {key!r} is translated ({text!r}); not taken out. --translated takes it out all the same.')
        sys.exit(2)

    print(f'{name}: {"would take" if check else "taking"} {len(rows)} row(s) out of {SHEET}: '
          + ', '.join(repr(ws.cell(row=r, column=key_col).value) for r in rows))
    if check:
        return True

    last = sync.last_row(ws, key_col)
    # From the bottom up, so that a row taken out does not move one that is still to go.
    for row in sorted(rows, reverse=True):
        ws.delete_rows(row)
    last -= len(rows)
    # The sheet's table ends where its rows end.
    for table in ws.tables.values():
        start = table.ref.split(':')[0]
        table.ref = f'{start}:{ws.cell(row=last, column=max(header.values())).coordinate}'
        if table.autoFilter is not None:
            table.autoFilter.ref = table.ref

    with tempfile.NamedTemporaryFile(suffix='.xlsx', delete=False) as tmp:
        wb.save(tmp.name)
    sync.restore_parts(path, tmp.name)
    shutil.move(tmp.name, path)
    return True


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    parser.add_argument('--translated', action='store_true', help='take a row out even where somebody has translated it')
    args = parser.parse_args()

    sync = load(os.path.join(TRANSFORM, 'sync-i18n-sheets.py'), 'sync_i18n_sheets')
    adding = load(os.path.join(SCRIPTS, 'daily', 'add-strings.py'), 'add_strings')

    drift = adding.add_to_template(sync, SHOWN, args.check)
    workbooks = sorted(os.path.join(sync.I18N, f) for f in os.listdir(sync.I18N) if f.endswith('.xlsx'))
    for path in workbooks:
        drift = take_out(sync, path, GONE, args.check, args.translated) or drift

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
