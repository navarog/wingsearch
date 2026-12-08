#!/usr/bin/env python3
"""Adds the strings of the "Fan art" part of a bird's page to the translation workbooks.

The workbooks are binary and several branches edit them, so this change is made by a script that
can be run again rather than by hand: on a newer master, discard this branch's copies of
i18n/*.xlsx and src/assets/data/i18n/*.json, take master's, and run this once more.

    scripts/fan-art/add-strings.py            # template, every language workbook, the language JSON
    scripts/fan-art/add-strings.py --check    # report what is missing, write nothing

The strings are the ones the part shows: scripts/fan-art/list-strings.mjs reads them from the
part's template and from src/app/fan-art/fan-art-words.ts (it needs Node 22). What is done with
them is what scripts/daily/add-strings.py does with the daily puzzle's, by that script's own
functions: the strings the template's Other sheet lacks are appended to it, sync-i18n-sheets.py
copies the new rows into every language workbook, and the language JSON is made again. Each step
is a no-op when already done.

It only ever adds, and it writes no translation: a string nobody has translated is shown in
English. A sentence with a place in it, such as `By {artist}`, keeps the place as it is in a
translation; one that loses it is not used.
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


def fan_art_strings():
    listed = subprocess.run(['node', os.path.join(HERE, 'list-strings.mjs')], check=True, capture_output=True, text=True)
    return json.loads(listed.stdout)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='report what would change and exit non-zero if anything would')
    args = parser.parse_args()

    daily = load_daily()
    drift = daily.add_to_template(daily.load_sync(), fan_art_strings(), args.check)

    sync_script = [sys.executable, os.path.join(TRANSFORM, 'sync-i18n-sheets.py')]
    if args.check:
        drift = subprocess.run(sync_script + ['--check']).returncode != 0 or drift
        return 1 if drift else 0
    subprocess.run(sync_script, check=True)
    subprocess.run([sys.executable, os.path.join(TRANSFORM, 'run.py'), 'language-to-json'], check=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())
