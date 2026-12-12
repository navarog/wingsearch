#!/usr/bin/env python3
"""Adds the words of the note on a translated part about the bird to the workbooks.

The part "The bird" of a card's page can be shown in a language's translation. While it shows a
machine's text, a small mark at its head opens a box that says so. The box's sentences are in
src/app/bird-side/bird-texts-words.ts, and each is a row of the Other sheet, so that a translator
can be shown it. (The mark's name and the box's two buttons are rows the sheets have.)

    scripts/i18n/add-page-strings.py            # template, every language workbook, the language JSON
    scripts/i18n/add-page-strings.py --check    # report what is missing, write nothing

The work is scripts/daily/add-strings.py's, which this file loads: it appends the strings the
template lacks, runs scripts/transform/sync-i18n-sheets.py, which copies the template's new rows
into every language workbook, and runs the language notebook, which writes
src/assets/data/i18n/*.json again. Each step is a no-op when it is already done, so on a newer
master: take master's i18n/*.xlsx, i18n/tm/*.jsonl and src/assets/data/i18n/*.json and run this
once more.

It only ever adds, and it writes no translation: a string nobody has translated is shown in
English. It writes no text of a bird's page either: those are lines of a language's pages memory
(i18n/tm/<code>.pages.jsonl), which scripts/i18n/pages.mjs builds. Needs Node 22 (to read the .ts
file) and the transform group of scripts/requirements.txt.
"""

import argparse
import importlib.util
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
WORDS = os.path.join(os.path.dirname(SCRIPTS), 'src', 'app', 'bird-side', 'bird-texts-words.ts')


def load_daily():
    """scripts/daily/add-strings.py as a module: it knows how to add rows to the template."""
    spec = importlib.util.spec_from_file_location('daily_add_strings', os.path.join(SCRIPTS, 'daily', 'add-strings.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def note_strings():
    """Every text of the table, in the order it is written; a text that stands twice is one row."""
    read = ('const texts = value => typeof value === "string" ? [value] : Object.values(value).flatMap(texts);'
            'import(process.argv[1]).then(m => console.log(JSON.stringify([...new Set(texts(m.BIRD_TEXTS_WORDS))])))')
    listed = subprocess.run(['node', '--no-warnings', '-e', read, WORDS], check=True, capture_output=True, text=True)
    return json.loads(listed.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    daily = load_daily()
    sync = daily.load_sync()
    drift = daily.add_to_template(sync, note_strings(), args.check)

    transform = os.path.join(SCRIPTS, 'transform')
    sync_script = [sys.executable, os.path.join(transform, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(transform, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
