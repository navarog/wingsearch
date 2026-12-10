#!/usr/bin/env python3
"""Adds the strings of the two links from a bird's page to an issue form to the translation workbooks.

The page of a bird without the part "The bird" says that there is no page about the bird yet and
links to the form that proposes one; after the part of a bird that has it, one line links to the
form that corrects it (src/app/bird-page-forms).

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx, i18n/tm/*.jsonl and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/bird-page-forms/add-strings.py            # template, every language workbook, the memories, the language JSON
    scripts/bird-page-forms/add-strings.py --check    # report what is missing, write nothing

The strings are the ones the two templates show: scripts/bird-page-forms/list-strings.mjs reads
them (it needs Node 22). What is done with them is what scripts/daily/add-strings.py does with the
daily puzzle's, by that script's own functions: the strings the template's Other sheet lacks are
appended to it, sync-i18n-sheets.py copies the new rows into every language workbook, and the
language JSON is made again. Each step is a no-op when already done.

It only ever adds, and it writes no translation: a string nobody has translated is shown in English.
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


def load_daily():
    """scripts/daily/add-strings.py as a module: it knows how to append rows to the template."""
    spec = importlib.util.spec_from_file_location('daily_add_strings', os.path.join(SCRIPTS, 'daily', 'add-strings.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def strings():
    listed = subprocess.run(['node', os.path.join(HERE, 'list-strings.mjs')], check=True, capture_output=True, text=True)
    return json.loads(listed.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    daily = load_daily()
    drift = daily.add_to_template(daily.load_sync(), strings(), args.check)

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
