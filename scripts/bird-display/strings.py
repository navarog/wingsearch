#!/usr/bin/env python3
"""The words of the bird display in the translation workbooks: one row in, one row out.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx, i18n/tm and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/bird-display/strings.py            # template, every language workbook, the language JSON
    scripts/bird-display/strings.py --check    # report what would change, write nothing

What it does, each step a no-op when already done, is what scripts/card-page/strings.py does for
a card's page, by that script's and scripts/daily/add-strings.py's own functions:

  1. appends the rows of SHOWN that i18n/template.xlsx lacks to its Other sheet (the English text
     is the key; the Translated cell is left empty);
  2. takes the rows of GONE out of the Other sheet of the template and of every language workbook.
     A row that somebody has translated is not taken out: the script stops and names it, and
     --translated takes it out all the same;
  3. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new rows into every
     language workbook;
  4. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

It writes no translation: a text nobody has translated is shown in English.
Needs openpyxl (the transform group of scripts/requirements.txt) and Node: the last step runs
the two tools of scripts/i18n, which read the workbooks into the translation memory and build
the language files from it.
"""

import argparse
import importlib.util
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
TRANSFORM = os.path.join(SCRIPTS, 'transform')

# What the site says that had no row: the footer's line about the painted birds on the cards, which
# stands before the footer's "Plate credits" button (src/app/app.component.html). A visitor who
# chose no display is shown the historical plates and no note about them, so the footer says it.
SHOWN = ["The painted birds are plates from old bird books, not the game's art."]

# What nothing says any more: the title of the note that opens when a picture pack is chosen. The
# "Bird display" list is in plain sight in the filter panel, so no pack is a hidden one, and the
# note is headed by the chosen pack's name, which is a row of its own.
GONE = ['You just selected a hidden asset pack! 🥚']


def load(path, name):
    """A script of the repository as a module: its functions know how to save these workbooks."""
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    parser.add_argument('--translated', action='store_true', help='take a row out even where somebody has translated it')
    args = parser.parse_args()

    sync = load(os.path.join(TRANSFORM, 'sync-i18n-sheets.py'), 'sync_i18n_sheets')
    adding = load(os.path.join(SCRIPTS, 'daily', 'add-strings.py'), 'add_strings')
    taking = load(os.path.join(SCRIPTS, 'card-page', 'strings.py'), 'card_page_strings')

    drift = adding.add_to_template(sync, SHOWN, args.check)
    workbooks = sorted(os.path.join(sync.I18N, f) for f in os.listdir(sync.I18N) if f.endswith('.xlsx'))
    for path in workbooks:
        drift = taking.take_out(sync, path, GONE, args.check, args.translated) or drift

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
