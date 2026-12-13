#!/usr/bin/env python3
"""Adds the words of the sign that asks for hand-made art, and of the place it opens, to the translation workbooks.

A bird for which no free painted plate was found keeps its silhouette, and on its page a small sign
under the card asks for a hand-made picture of the bird. The sign opens a place on the site that
says what a picture is asked to be before it leads on to the form a picture is sent with
(src/app/art-wanted). The words of both are scripts/art-wanted/strings.json, each with a note for
its translator.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx, i18n/tm/*.jsonl and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/art-wanted/add-strings.py            # template, every language workbook, the language JSON
    scripts/art-wanted/add-strings.py --check    # report what is missing, write nothing

It is scripts/plates/add-strings.py with the strings of this folder: the same steps, done by
that script's own functions, each a no-op when already done.

  0. takes the rows of the strings that strings.json lists under `retired` out of the Other sheet
     of the template and of every language workbook, with whatever a translator wrote in them
     (the sign's first words, which no language had translated);
  1. appends the strings of scripts/art-wanted/strings.json that i18n/template.xlsx lacks to its
     Other sheet (the English text is the key; the Translated cell is left empty);
  2. runs scripts/transform/sync-i18n-sheets.py, which copies the template's new Other rows into
     every language workbook, whichever workbooks the folder holds;
  3. writes the translations strings.json carries into the Translated cells that are still empty
     (it carries none: this script writes no translation);
  4. runs scripts/transform/run.py language-to-json, which regenerates src/assets/data/i18n/*.json.

A string nobody has translated is shown in English. A sentence that is reworded gets a new key,
never a new meaning under the old one: its old key is then listed under `retired` with why, and
leaves by step 0.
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
    retired = list(listed.get('retired', {}).get('strings', {}))
    both = [string for string in retired if string in strings]
    if both:
        raise SystemExit(f'strings.json lists as retired what it also lists as a string: {both}')
    translations = {language: texts for language, texts in listed.get('translations', {}).items() if language != 'about'}
    for language, texts in translations.items():
        unknown = [string for string in texts if string not in strings]
        if unknown:
            raise SystemExit(f'strings.json translates into {language} what it does not list: {unknown}')

    plates = load_plates()
    sync = plates.load_sync()
    drift = False
    if retired:
        workbooks = sorted(os.path.join(sync.I18N, name) for name in os.listdir(sync.I18N) if name.endswith('.xlsx'))
        for path in workbooks:
            drift = plates.retire(sync, path, retired, args.check) or drift
    drift = plates.add_to_template(sync, strings, args.check) or drift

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
