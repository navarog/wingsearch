#!/usr/bin/env python3
"""Adds the words of the sign that asks for hand-made art to the translation workbooks.

A card for which no free painted plate was found keeps its silhouette, and a small sign on the
silhouette asks for a hand-made picture of the bird and leads to the form a picture is sent with
(src/app/art-wanted). The sign's words are one row.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx, i18n/tm and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/art-wanted/add-strings.py            # template, every language workbook, the language JSON
    scripts/art-wanted/add-strings.py --check    # report what would change, write nothing

What it does, each step a no-op when already done, is what scripts/bird-display/strings.py does
for the footer's line about the plates, by scripts/daily/add-strings.py's own function:

  1. appends the rows of SHOWN that i18n/template.xlsx lacks to its Other sheet (the English text
     is the key; the Translated cell is left empty);
  2. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new rows into every
     language workbook;
  3. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

It writes no translation: a text nobody has translated is shown in English.
Needs openpyxl (the transform group of scripts/requirements.txt) and Node: the last step runs
the two tools of scripts/i18n, which read the workbooks into the translation memory and build
the language files from it.
"""

import argparse
import importlib.util
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
TRANSFORM = os.path.join(SCRIPTS, 'transform')
WORDS = os.path.join(os.path.dirname(SCRIPTS), 'src', 'app', 'art-wanted', 'art-wanted.ts')


def shown():
    """The sign's words, as the app has them: `SIGN_WORDS` of src/app/art-wanted/art-wanted.ts."""
    with open(WORDS, encoding='utf-8') as file:
        found = re.findall(r"^export const SIGN_WORDS = '((?:[^'\\]|\\.)*)'$", file.read(), re.MULTILINE)
    if len(found) != 1:
        sys.exit(f'{WORDS}: expected one line `export const SIGN_WORDS = \'...\'`, found {len(found)}')
    return [found[0].replace("\\'", "'")]


def load(path, name):
    """A script of the repository as a module: its functions know how to save these workbooks."""
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    sync = load(os.path.join(TRANSFORM, 'sync-i18n-sheets.py'), 'sync_i18n_sheets')
    adding = load(os.path.join(SCRIPTS, 'daily', 'add-strings.py'), 'add_strings')

    drift = adding.add_to_template(sync, shown(), args.check)

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
