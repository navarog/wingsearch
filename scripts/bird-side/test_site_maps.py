#!/usr/bin/env python3
"""test_site_maps.py: holds what site-maps.py keeps from one run to the next to what the build's tool finds.

    python3 -I -B scripts/bird-side/test_site_maps.py     every case below; exit 1 when one is not as it should be

site-maps.py hands the build's measure of a map's pixels the pictures a browser test took. Before its first
picture the measure finds the edges of all the lands, which takes it some seconds and is the same for every
page; with a folder to keep them in, site-maps.py has them found once and read after that. A kept answer that
differed from the found one would be a measure of other edges, so this holds the two to each other:

  an empty folder            the edges are found by the build's own function, once, and one file is kept, under
                             a name that says which base and which tool they were found with;
  the folder again           the edges are read, the build's function is not asked, and what is read is what
                             was found: every edge, its two points as the measure needs them, the paths it lies on;
  a file cut short           is not read: the edges are found again and the file is written whole;
  a file for another base    under another name, with other edges in it: not read, and left where it is;
  a page's own fills         the edges of any other set of paths are found as before, each time, and not kept.

The lands' edges are found once here (some 7 s) and the build's function is answered from that after it: the
test is of what is kept and read, not of the finding.

Standard library only. No request. Writes nothing but a folder of the system's temporary files, which it removes.
"""
import importlib.util
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('site_maps', os.path.join(HERE, 'site-maps.py'))
site_maps = importlib.util.module_from_spec(spec)
spec.loader.exec_module(site_maps)
seams = site_maps.page_maps.map_seams

cases, wrong = [], []


def case(name, so, why=''):
    cases.append(name)
    if so:
        print('ok  ' + name)
    else:
        wrong.append(name)
        print('NOT SO  %s%s' % (name, ': ' + why if why else ''))


def main():
    lands = seams.countries()
    builds = seams.edges
    asked, answers = [], {}

    def counted(ids):
        """The build's own function, with every asking written down; the lands' edges are found once."""
        asked.append(list(ids))
        key = tuple(ids)
        if key not in answers:
            answers[key] = builds(ids)
        return answers[key]

    seams.edges = counted
    with tempfile.TemporaryDirectory(prefix='bird-side-kept-test-') as folder:
        kept = site_maps.keep_land_edges(folder)
        edges = seams.edges

        first = edges(lands)
        found = answers[tuple(lands)]
        case('an empty folder: the edges of the lands are found by the build’s own function, once, and kept in one file',
             first == found and asked == [lands] and os.listdir(folder) == [os.path.basename(kept)],
             'asked %d times; the folder holds %s' % (len(asked), os.listdir(folder)))
        inner, ends = found
        case('the build’s function found edges to keep: borders between two lands, and coast',
             len(inner) > 1000 and len(ends) > 10000, '%d inner, %d ends' % (len(inner), len(ends)))
        whole = open(kept, 'rb').read()

        again = edges(lands)
        tuples = all(type(p) is tuple and type(q) is tuple and type(who) is list for part in again for p, q, who in part[:50])
        case('the folder again: the edges are read, not found, and are what was found, each point as the measure needs it',
             again == found and tuples and len(asked) == 1 and type(again) is tuple,
             'asked %d times; equal: %s; points as tuples: %s' % (len(asked), again == found, tuples))

        with open(kept, 'wb') as f:
            f.write(whole[:len(whole) // 2])
        short = edges(lands)
        case('a file cut short is not read: the edges are found again and the file is written whole',
             short == found and len(asked) == 2 and open(kept, 'rb').read() == whole and os.listdir(folder) == [os.path.basename(kept)],
             'asked %d times; the folder holds %s' % (len(asked), os.listdir(folder)))

        other = os.path.join(folder, 'land-edges-%s.json' % ('0' * 24))
        with open(other, 'w', encoding='utf-8') as f:
            json.dump([[], []], f)
        case('a file kept for another base, under another name, is not read and is left where it is',
             edges(lands) == found and len(asked) == 2 and os.path.exists(other))
        os.remove(other)

        few = lands[:3]
        here = edges(few)
        once_more = edges(few)
        case('the edges of any other set of paths are found as before, each time, and not kept',
             here == builds(few) == once_more and asked[2:] == [few, few] and os.listdir(folder) == [os.path.basename(kept)],
             'asked %s; the folder holds %s' % ([len(a) for a in asked[2:]], os.listdir(folder)))
    seams.edges = builds

    print('test_site_maps: %d cases, %d as they should be' % (len(cases), len(cases) - len(wrong)))
    return 1 if wrong else 0


if __name__ == '__main__':
    sys.exit(main())
