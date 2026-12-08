#!/usr/bin/env python3
"""Adds the interface strings of the count without cookies to the translation workbooks.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/count/add-strings.py            # template, every language workbook, the language JSON
    scripts/count/add-strings.py --check    # report what is missing, write nothing

It is scripts/plates/add-strings.py with the strings of this folder: the same four steps, done by
that script's own functions, each a no-op when already done.

  1. appends the strings of scripts/count/strings.json that i18n/template.xlsx lacks to its Other
     sheet (the English text is the key; the Translated cell is left empty);
  2. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new Other rows into
     every language workbook;
  3. writes the translations strings.json carries into the Translated cells that are still empty.
     A cell that holds anything is a translator's and is left alone, so the workbook, not
     strings.json, is where a wording is improved;
  4. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

It only ever adds. A string nobody has translated is shown in English.
Needs openpyxl (the transform group of scripts/requirements.txt) and Node: the last step runs
the two tools of scripts/i18n, which read the workbooks into the translation memory and build
the language files from it.
"""

import argparse
import importlib.util
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
TRANSFORM = os.path.join(SCRIPTS, 'transform')


def load_plates():
    """scripts/plates/add-strings.py as a module: it knows how to add a row and fill an empty cell."""
    spec = importlib.util.spec_from_file_location('plates_add_strings', os.path.join(SCRIPTS, 'plates', 'add-strings.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    with open(os.path.join(HERE, 'strings.json'), encoding='utf-8') as f:
        listed = json.load(f)
    strings = list(listed['strings'])
    translations = {language: texts for language, texts in listed.get('translations', {}).items() if language != 'about'}
    for language, texts in translations.items():
        unknown = [string for string in texts if string not in strings]
        if unknown:
            raise SystemExit(f'strings.json translates into {language} what it does not list: {unknown}')

    plates = load_plates()
    sync = plates.load_sync()
    drift = plates.add_to_template(sync, strings, args.check)

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
    else:
        subprocess.run(sync_script, check=True)
    for language, texts in sorted(translations.items()):
        drift = plates.add_translations(sync, language, texts, args.check) or drift
    if args.check:
        return 1 if drift else 0
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
