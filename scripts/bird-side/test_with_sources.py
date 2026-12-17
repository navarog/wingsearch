#!/usr/bin/env python3
"""test_with_sources.py: holds step 4 of with-sources.py (`--scrub`) to its word, on a made-up world. Writes nothing
in the repository, needs no pinned source and makes no request.

    python3 -I scripts/bird-side/test_with_sources.py     every case below; exit 1 when one is not as it should be

with-sources.py itself runs only where the pinned sources are. Its step 4 can be tried without them: the step is one
function, `scrub`, that is given the folder of what the build is and makes, the folder of the sources, and what
take-in.py makes of the first. This test gives it a world of its own, in a folder of the system's temporary files:

  the build      the four tools of the repository's own copy of the build that its check of a hand-over loads
                 (build/tools/sections_handover.py and what it imports), and two made-up birds, each with a spec;
  the sources    a made-up article for each of the two, of made-up sentences that no article of Wikipedia has;
  what is made   a table FACTS.tsv with the statement of the first bird's page, and one marked block;
  a repository   a made-up one, with a file of the first bird's record as take-in.py would cut it, the bird's spec
                 as it would copy it, and a file of the site's own. `git` is not asked: the test says which files
                 differ from the commit and which lines of them are new.

The first bird's statement is, word for word, a sentence of six words of the OTHER bird's article, and the build's
record of plain sentences holds a second reader's "true" on the line as it stands (the key is the build's own).

  the line is let through    in (a), in the spec and in the table, and is counted; the record's file and the spec of
                             the repository are what the take-in makes and are not read a second time: nothing
                             wrong. With the step as it was before the eleventh build the table alone, read at the
                             top of the folder of (b) where the check finds no build, made every run wrong;
  without the record         the same world, the record's file taken out: wrong, the spec and the table named;
  not what the take-in makes the record's file of the repository changed by hand: read in (b), whole, and the
                             statement is named there: the check knows no line in a file cut for the site;
  a cut spec                 a spec and a file of the build's record that are not what the take-in makes: both read
                             whole in (b), where a spec cut to its new lines would end the check with a traceback;
  a file of the site's own   with a sentence of an article among its new lines: named. With the sentence in a line
                             the commit already has: not read, nothing wrong;
  a marked block             Wikipedia's own words as the table shows them in a block, in a new line of a file of the
                             site's own: let through as before, though the table is not read a second time in (b);
  a folder of sources        in the repository's build: the step stops and says so.

Where the repository's copy of the build is of before the eleventh build (it has no build/tools/sections_plain.py),
its check knows no record: the two cases of the record are then not run, and the test says so. The others are.

So a change to step 4, or to what the build's check of a hand-over asks of the folder it reads, fails in
`npm run test:data` once test/bird-side.test.mjs runs this beside test_take_in.py, and not on the day a hand-over
brings a line that the record lets through. What this test cannot see is the step on the repository's own pages:
with-sources.py itself shows that, where the pinned sources are.

Standard library only.
"""
import contextlib
import importlib.util
import io
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.join(HERE, 'build', 'tools')
sys.path.insert(0, HERE)
import pieces  # noqa: E402

# Made-up sentences, of made-up words: no article has them.
OWN = 'Tarnock pairs build low in sedge.'                              # of the first bird's own article: its line rests on it
OTHER = 'Vellum crests fade pale by midsummer.'                        # six words, of the other bird's article: the first bird's line
LONG = 'Marrow geese winter far south on the open salt flats.'         # ten words, of the other bird's article
BLOCK = 'Sorrel wings carry three narrow bars of white.'               # of the other bird's article, shown in a marked block
FIRST, SECOND = 'Avis prima', 'Avis altera'
FACTS_REL = pieces.RECORD + '/facts/avis-prima.tsv'
SPEC_REL = pieces.BUILD + '/page/sections/specs/%s.json' % FIRST
PLAIN_REL = pieces.BUILD + '/page/sections/plain/%s.json' % FIRST
OWN_REL = 'docs/made-up-note.md'
HEAD = 'bird\tpage\tsection\tfact\tkind\tshown'


def with_sources():
    spec = importlib.util.spec_from_file_location('with_sources', os.path.join(HERE, 'with-sources.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


def an_article(title, paragraphs):
    """A page as the build's reader of an article takes one: its name, a revision, a line of the licence, paragraphs."""
    return ('<!DOCTYPE html><html><head><script>RLCONF={"wgTitle":"%s","wgPageName":"%s","wgRevisionId":1,"wgCurRevisionId":1};</script></head><body>\n'
            '<div class="mw-parser-output">\n%s</div>\n<ul><li id="footer-info-lastmod">Made up for a test.</li>'
            '<li id="footer-info-copyright">Made up for a test: nobody’s words.</li></ul></body></html>\n'
            % (title, title.replace(' ', '_'), ''.join('<p>%s</p>\n' % p for p in paragraphs)))


class World:
    """The made-up world: `top` (the build and what it makes), `sources`, `repo` (a made-up repository)."""

    def __init__(self, folder, with_the_record):
        self.top, self.sources, self.repo = (os.path.join(folder, n) for n in ('top', 'sources', 'repo'))
        for name in ('sections_handover.py', 'sections_plain.py', 'overlap.py', 'wikipedia_read.py'):
            if os.path.isfile(os.path.join(TOOLS, name)):
                os.makedirs(os.path.join(self.top, 'build', 'tools'), exist_ok=True)
                shutil.copy(os.path.join(TOOLS, name), os.path.join(self.top, 'build', 'tools', name))
        articles = os.path.join(self.sources, 'sections', 'wikipedia')
        write(os.path.join(articles, 'Avis_prima.html'), an_article(FIRST, [OWN + ' A second made-up sentence stands beside it here.']))
        write(os.path.join(articles, 'Avis_altera.html'), an_article(SECOND, [OTHER + ' ' + LONG, BLOCK + ' Nothing more is said of it.']))
        sys.path.insert(0, os.path.join(self.top, 'build', 'tools'))
        try:
            import wikipedia_read
            own = wikipedia_read.read(os.path.join(articles, 'Avis_prima.html'))['sentences']
            self.ground = next(sid for sid, v in own.items() if v['text'] == OWN)
            specs = os.path.join(self.top, 'build', 'page', 'sections', 'specs')
            self.spec = json.dumps({'slug': 'avis-prima', 'sources': {'wikipedia': 'Avis_prima'},
                                    'parts': [{'id': 'nesting', 'tiles': [{'id': 'nest1', 'say': OTHER, 'on': ['wp:' + self.ground]}]}]}, indent=1) + '\n'
            write(os.path.join(specs, FIRST + '.json'), self.spec)
            write(os.path.join(specs, SECOND + '.json'), json.dumps({'slug': 'avis-altera', 'sources': {'wikipedia': 'Avis_altera'}, 'parts': []}, indent=1) + '\n')
            self.pointer = '/parts/0/tiles/0/say'
            self.plain = None
            if with_the_record:
                import sections_plain
                build = sections_plain.Build(os.path.join(self.top, 'build'), self.sources)
                key, why = build.key(FIRST, self.pointer)
                assert key, why
                self.plain = json.dumps({'bird': FIRST, 'lines': [{
                    'pointer': self.pointer, 'kind': 'statement', 'item': 'nest1',
                    'of': [{'article': 'Avis_altera', 'place': 'lead/p1/s1', 'words': 6}],
                    'readings': [{'round': 'made-up', 'verdict': 'true', 'note': 'Made up for a test.', 'key_sha256': key}]}]}, indent=1) + '\n'
                write(os.path.join(self.top, 'build', *PLAIN_REL[len(pieces.BUILD) + 1:].split('/')), self.plain)
        finally:
            sys.path.pop(0)
            for name in ('wikipedia_read', 'sections_plain', 'overlap'):
                sys.modules.pop(name, None)
        self.facts = '%s\n%s\n%s\n' % (HEAD, '\t'.join((FIRST, 'avis-prima', 'Nesting', 'nest1', 'say', OTHER)),
                                       '\t'.join((FIRST, 'avis-prima', 'Nesting', 'quote1', 'wpq', BLOCK)))
        write(os.path.join(self.top, 'FACTS.tsv'), self.facts)
        # the made-up repository: what the take-in would make of the world, and a file of the site's own
        self.record = '%s\n%s\n' % (HEAD, '\t'.join((FIRST, 'avis-prima', 'Nesting', 'nest1', 'say', OTHER)))
        self.made = {FACTS_REL: self.record.encode('utf-8'), SPEC_REL: self.spec.encode('utf-8')}
        if self.plain:
            self.made[PLAIN_REL] = self.plain.encode('utf-8')
        for rel, data in self.made.items():
            write(os.path.join(self.repo, *rel.split('/')), data.decode('utf-8'))
        write(os.path.join(self.repo, *OWN_REL.split('/')), 'A note of the site’s own.\nIt says nothing of a bird.\n')

    def change(self, rel, text):
        write(os.path.join(self.repo, *rel.split('/')), text)


def step(module, world, names, added=None, differ=()):
    """(what the step answers, what it prints) with the made-up repository in the repository's place and `git` not asked:
    `names` are the files that differ from the commit, `added` the new lines of those the commit already has. A world
    is for one step: the step lays its folder of (b) into it, as with-sources.py does in its own folder."""
    added = added or {}
    was = pieces.REPO, module.git, module.added_lines
    pieces.REPO = world.repo
    module.git = lambda *args: list(names) if args[0] == 'diff' else []
    module.added_lines = lambda ref, rel: added.get(rel)
    said = io.StringIO()
    try:
        with contextlib.redirect_stdout(said):
            try:
                ok = module.scrub(world.top, world.sources, 'a-made-up-commit', dict(os.environ, PYTHONDONTWRITEBYTECODE='1'), world.made, list(differ))
            except SystemExit as e:
                ok = 'stopped: %s' % e
    finally:
        pieces.REPO, module.git, module.added_lines = was
    return ok, said.getvalue()


def cases(module, folder, the_record):
    """[(the case, is it as it should be, what was seen where it is not)]"""
    out = []
    n = [0]

    def world(with_the_record=the_record):
        n[0] += 1
        return World(os.path.join(folder, 'world-%d' % n[0]), with_the_record)

    def case(name, right, said):
        out.append((name, right, said))

    def found(said, part):
        return [line.strip() for line in said.split('\n') if line.strip().startswith(('SENTENCE', 'PATH', 'ARCHIVE', 'Traceback')) and part in line.split(':')[0] + line]

    everything = [FACTS_REL, SPEC_REL, PLAIN_REL]
    if the_record:
        w = world()
        ok, said = step(module, w, everything)
        case('the line is let through in the spec and in the table, and is counted; what the take-in makes is not read a second time',
             ok is True and not found(said, '') and '(2 places of a short sentence' in said and '3 are what take-in.py makes of 4a and were read there' in said
             and 'let through: 2' in said, said)
        w = world(False)
        ok, said = step(module, w, [FACTS_REL, SPEC_REL])
        a, b = said.split('4b. ')[0], said.split('4b. ')[-1]
        case('without the record of plain sentences the same line is named, in the spec and in the table',
             ok is False and len(found(a, 'SENTENCE')) == 2 and any('FACTS.tsv holds' in line for line in found(a, '')) and any('specs/%s.json holds' % FIRST in line for line in found(a, ''))
             and not found(b, ''), said)
        w = world()
        w.change(FACTS_REL, w.record + '\t'.join((FIRST, 'avis-prima', 'Nesting', 'nest2', 'say', 'Words that somebody put here by hand.')) + '\n')
        ok, said = step(module, w, everything, differ=[FACTS_REL])
        a, b = said.split('4b. ')[0], said.split('4b. ')[-1]
        case('a file of the record that is not what the take-in makes is read in (b), whole, and the statement is named there',
             ok is False and not found(a, '') and [FACTS_REL in line for line in found(b, '')] == [True] and '1 read whole, of 0 the lines' in b, said)
        w = world()
        w.change(SPEC_REL, w.spec.replace('"nest1"', '"nest1", "more": "put here by hand"'))
        w.change(PLAIN_REL, w.plain.replace('Made up for a test.', 'Made up for a test, and changed by hand.'))
        ok, said = step(module, w, everything, added={SPEC_REL: ['   "id": "nest1", "more": "put here by hand"']}, differ=[SPEC_REL, PLAIN_REL])
        b = said.split('4b. ')[-1]
        case('a spec and a file of the build’s record that are not what the take-in makes are read whole: no traceback, and the line is named',
             ok is False and 'Traceback' not in said and [SPEC_REL in line for line in found(b, '')] == [True] and '2 read whole, of 0 the lines' in b, said)
    else:
        w = world(False)
        ok, said = step(module, w, [FACTS_REL, SPEC_REL])
        case('(a build of before the eleventh) the short sentence of another bird’s article is named, in the spec and in the table',
             ok is False and len(found(said.split('4b. ')[0], 'SENTENCE')) == 2, said)

    w = world()
    w.change(OWN_REL, 'A note of the site’s own.\nIt says nothing of a bird.\n' + LONG + '\n')
    ok, said = step(module, w, everything + [OWN_REL], added={OWN_REL: [LONG]})
    b = said.split('4b. ')[-1]
    case('a sentence of an article among the new lines of a file of the site’s own is named',
         ok is (False if the_record else ok) and [OWN_REL in line for line in found(b, '')] == [True] and 'of 1 the lines that are new' in b, said)
    w = world()
    w.change(OWN_REL, 'A note of the site’s own.\nIt says nothing of a bird.\n' + LONG + '\nAnother line, of the site’s own words.\n')
    ok, said = step(module, w, everything + [OWN_REL], added={OWN_REL: ['Another line, of the site’s own words.']})
    b = said.split('4b. ')[-1]
    case('the same sentence in a line that the commit already has is not read',
         (ok is True or not the_record) and not found(b, ''), said)
    w = world()
    w.change(OWN_REL, 'A note of the site’s own.\n' + BLOCK + '\n')
    ok, said = step(module, w, everything + [OWN_REL], added={OWN_REL: [BLOCK]})
    b = said.split('4b. ')[-1]
    case('Wikipedia’s own words as the table shows them in a marked block are let through in a file of the site’s own, though the table is not read a second time',
         (ok is True or not the_record) and not found(b, '') and '1 blocks of Wikipedia’s own words let through' in b and 'FACTS.tsv' not in b, said)
    w = world()
    os.makedirs(os.path.join(w.top, 'build', 'sources', 'sections'))
    ok, said = step(module, w, everything)
    case('a folder of sources in the repository’s build stops the step', isinstance(ok, str) and 'never in a repository' in ok, '%s\n%s' % (ok, said))
    return out


def main():
    if not os.path.isfile(os.path.join(TOOLS, 'sections_handover.py')):
        print('test_with_sources: the repository holds no copy of a build (%s/tools/sections_handover.py). Nothing was tried.' % pieces.BUILD)
        return 2
    the_record = os.path.isfile(os.path.join(TOOLS, 'sections_plain.py'))
    module = with_sources()
    folder = tempfile.mkdtemp(prefix='bird-side-test-with-sources-')
    try:
        results = cases(module, folder, the_record)
    finally:
        shutil.rmtree(folder, ignore_errors=True)
    wrong = [r for r in results if not r[1]]
    for name, right, said in results:
        if right:
            print('ok           %s' % name)
        else:
            print('NOT SO       %s\n%s' % (name, ''.join('               %s\n' % line for line in said.strip().split('\n')[:40])))
    if not the_record:
        print('note         the repository’s copy of the build is of before the eleventh build (no %s/tools/sections_plain.py): '
              'the cases of the record of plain sentences were NOT run' % pieces.BUILD)
    print('test_with_sources: %d cases, %d as they should be' % (len(results), len(results) - len(wrong)))
    return 1 if wrong else 0


if __name__ == '__main__':
    sys.exit(main())
