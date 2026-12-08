#!/usr/bin/env python3
"""Adds the fixed words of the bird pages to the translation workbooks.

The site's own words in the part about the bird are the lines of build/page/sections/labels-approved.txt,
which comes in with the pages (take-in.py), and each is a row of the Other sheet of every workbook. The
workbooks are binary and several branches edit them, so the rows are added by a script that can be run
again and not by hand: on a newer master, take master's i18n/*.xlsx and src/assets/data/i18n/*.json and
run this once more. take-in.py says when a newer hand-over brings a line that has no row yet.

    scripts/bird-side/add-labels.py            # template, every language workbook, the language JSON
    scripts/bird-side/add-labels.py --check    # report what is missing, write nothing

It does three things, each a no-op when already done:

  1. appends the lines that i18n/template.xlsx lacks to its Other sheet, in the order of the list
     (the English text is the key; the Translated cell is left empty);
  2. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new Other rows into
     every language workbook;
  3. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

It only ever adds: a line that leaves the list keeps its row until the row is removed by hand. (The
rows of the first layout of this part that the pages in sections no longer draw are still there.)
A line nobody has translated is shown in English. A page's own texts, its statements, its titles and
the books' words, are no rows and are not translated: of what a page marks as a label the site hands
to its translation only what the page's file names under "labels", which are lines of this list.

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


def load(path, name):
    """A script with a hyphen in its name, as a module."""
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def labels():
    """The lines of the approved list, in its order. A line is a label as it stands: the list has no comments."""
    with open(os.path.join(HERE, 'build', 'page', 'sections', 'labels-approved.txt'), encoding='utf-8') as f:
        return [line for line in f.read().split('\n') if line.strip()]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    # sync-i18n-sheets.py knows how to save these workbooks without losing parts of them, and the
    # plates' script how to append a row to the template the way its other rows are.
    sync = load(os.path.join(TRANSFORM, 'sync-i18n-sheets.py'), 'sync_i18n_sheets')
    rows = load(os.path.join(SCRIPTS, 'plates', 'add-strings.py'), 'add_strings')
    drift = rows.add_to_template(sync, labels(), args.check)

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
