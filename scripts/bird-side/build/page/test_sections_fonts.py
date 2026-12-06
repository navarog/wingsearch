#!/usr/bin/env python3
"""test_sections_fonts.py: the list of what every font file holds (page/sections/fonts/fonts.json) is what the font
files themselves give.

The checker of the pages (test_sections.py) looks every character of a page up in that list, by the SHA-256 of the
font inside the page. This test holds the list against the files: it reads each file's own character map anew
(tools/sections_fonts.py --check) and is red when the list claims a character a file does not hold, lacks one it
holds, or names a file that is not there. It is the one test that needs more than Python's standard library:
fontTools, and brotli to open a .woff2 file. With uv, and nothing installed (run from the build folder):

    uv run --offline --no-project --python 3.12 --with 'fonttools==4.69.1' --with 'brotli==1.2.1' python -I page/test_sections_fonts.py
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'tools'))
import sections_fonts  # noqa: E402


class TheFontList(unittest.TestCase):
    def test_the_list_is_what_the_font_files_give(self):
        self.assertEqual(sections_fonts.check(), [], 'page/sections/fonts/fonts.json is not what the font files give: it is written by tools/sections_fonts.py, never by hand')

    def test_every_font_file_is_listed_once(self):
        files = sections_fonts.read_files()
        self.assertGreaterEqual(len(files), 10)
        self.assertEqual(len({e['sha256'] for e in files.values()}), len(files), 'two font files are the same bytes')


if __name__ == '__main__':
    unittest.main()
