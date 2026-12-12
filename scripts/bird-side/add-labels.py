#!/usr/bin/env python3
"""Adds the fixed words of the bird pages to the translation workbooks.

The site's own words in the part about the bird are the lines of build/page/sections/labels-approved.txt,
which comes in with the pages (take-in.py), and each is a row of the Other sheet of every workbook. A line
of a page that rests on a row of an open data set brings fixed words of its own (the small title of its
box, the line on the references, the words of its links): the build approves them in a list of the data
set's module, build/dataset/anage-words-approved.txt, and they are rows in the same way, but for the
lines of that list with a place in them, which are patterns the build fills and stand on no page. The
words of the maps of recorded sightings, and of the frame a page shows a bird's two maps in, are the lines
of another list, sightings/labels-approved.txt, and are rows in the same way. So are the words the site's
frame writes into a part itself, the link under the line of a part that is not written: the strings of the
table of src/app/bird-side/part-words.ts. The
workbooks are binary and several branches edit them, so the rows are added by a script that can be run
again and not by hand: on a newer master, take master's i18n/*.xlsx and src/assets/data/i18n/*.json and
run this once more. take-in.py says when a newer hand-over brings a line that has no row yet.

    scripts/bird-side/add-labels.py            # template, every language workbook, the language JSON
    scripts/bird-side/add-labels.py --check    # report what is missing, write nothing

It does three things, each a no-op when already done:

  1. appends the lines that i18n/template.xlsx lacks to its Other sheet, in the order of the lists,
     the pages' first, then the data set's, then the maps', then the frame's own words (the English text
     is the key; the Translated cell is left empty);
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
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
TRANSFORM = os.path.join(SCRIPTS, 'transform')
sys.path.insert(0, HERE)
import pieces  # noqa: E402


def load(path, name):
    """A script with a hyphen in its name, as a module."""
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# The approved lists, in the order their lines become rows. The pages' own, which comes in with the pages, and
# with it the words of the data set's list that can stand on a page as they are, are read the way the take-in
# and the check read them (pieces.approved_words). The list of the maps of recorded sightings and of the frame
# of a bird's two maps is a file of its own.
LISTS = (
    os.path.join(HERE, 'sightings', 'labels-approved.txt'),
)


# The words the site's frame writes into a part itself: the link under the fixed line of a part that is not
# written. They are no words of a page, so no list of the build has them: the app's own table is the list.
FRAME_WORDS = os.path.join(os.path.dirname(SCRIPTS), 'src', 'app', 'bird-side', 'part-words.ts')


def frame_words(path=FRAME_WORDS):
    """The strings of the table PART_WORDS, in the table's order."""
    with open(path, encoding='utf-8') as f:
        table = re.search(r'export const PART_WORDS = \{\n(.*?)\n\} satisfies Phrases', f.read(), re.S)
    words = re.findall(r"^  [A-Za-z]+: '([^'\\\n]+)',$", table.group(1), re.M) if table else []
    if not words or len(words) != len(re.findall(r"^  [A-Za-z]+:", table.group(1), re.M)):
        raise SystemExit('add-labels: the table PART_WORDS of %s is not written as this script reads it: one name and one plain '
                         'string in single quotes a line' % os.path.relpath(path, os.path.dirname(SCRIPTS)))
    return words


def labels(lists=LISTS, repo=None, frame=FRAME_WORDS):
    """The lines of the approved lists, in their order, each once, and after them the frame's own words. A line
    is a label as it stands: a list has no comments. A line that stands in two lists is one row, as a text of
    the sheet is."""
    lines = (repo or pieces.Repo()).approved_words()
    for path in lists:
        with open(path, encoding='utf-8') as f:
            for line in f.read().split('\n'):
                if line.strip() and line not in lines:
                    lines.append(line)
    return lines + [words for words in frame_words(frame) if words not in lines]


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
