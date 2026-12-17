#!/usr/bin/env python3
"""with-sources.py: the checks of the bird pages that need the pinned sources. Run by hand, where the sources are.

    BIRD_SIDE_SOURCES=<folder> [ANAGE_ARCHIVE=<file>] python3 -I scripts/bird-side/with-sources.py [--scrub <git ref>] [--red [name …]]

The pinned sources are the articles of Wikipedia and the items of Wikidata as they were fetched, and the scans of
the books. They are never in a repository (an article is another's text under its own licence, a scan is large),
so the workflow cannot run this, and `npm run test:data` skips it without the folder (test/bird-side-sources.test.mjs
runs it where BIRD_SIDE_SOURCES is set). A hand-over holds the folder as build/sources.

A fifth source is the pinned archive of an open data set (AnAge; build/dataset/README.md). It lies in no folder of
the build and in no hand-over: ANAGE_ARCHIVE names its place. The generator, the checker and the planted faults
read it where a page has a line that rests on a row of it, and each is handed the name. Where a page of the
repository has such a line and ANAGE_ARCHIVE names no file, nothing is checked and this says so.

It copies the repository's build to a folder of its own and there

  1. runs the generator (build/page/sections.py) on the pinned sources and takes what it makes in, in memory, as
     take-in.py would: every file must be the file the repository has. So the pages, the record, the lists of the
     maps and the files the site serves are what the repository's own build makes of the sources today;
  2. runs the build's checker (build/page/test_sections.py) on what was made: every line against the sentence it
     rests on, the readings by the key of their grounds, the words of Wikipedia's on a page, the pictures' readings;
  3. runs the build's test of the base's borders whole, where NATURAL_EARTH_DIR names the folder of Natural
     Earth's layers (the one test that reads them is left out of the workflow's check);
  4. with --scrub <git ref>: runs build/tools/sections_handover.py twice, each time beside the pinned articles: no
     sentence of Wikipedia's whole outside a marked block, and no path of a machine, in anything that is about to
     be committed.
     (a) On what the repository's build is and what it makes of the sources (step 1), whole, as a hand-over lies.
         There the build's check knows where a line stands. Since the eleventh build a short sentence (five to
         seven words) that also stands in ANOTHER bird's article is no finding in a line of the page's own wording
         that a second reader has read "true" (the build's record of plain sentences, build/page/sections/plain/),
         and the check can tell such a line only in the build's own files: a spec, a record, the generator's
         tables and pages. An earlier build's check knows no such line, and (a) is then the same strict reading.
     (b) On every other file that differs from that commit or is not yet in a commit. Of a file that commit
         already has, the lines this change adds are read and no other: what that commit holds is not about to be
         committed.
     A file that is, byte for byte, what take-in.py makes of (a) is read in (a), in the file it is a copy of or is
     cut from, and is not read a second time in (b): cut for the site (the record of a page, the site's data) it
     lies where the build's check knows no line, and every statement that holds such a sentence would be a
     finding there. The generator's FACTS.tsv lies in (b) for its marked blocks alone; (a) has read it. A file of
     the take-in's folders that is NOT what the take-in makes (step 1 names it) is read in (b), and whole;
  5. with --red: runs the build's own planted faults (build/page/red_run_sections.py; all of them take hours, so
     names of changes can follow).

Standard library only. No request: the generator reads files.
"""
import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pieces  # noqa: E402

NEEDS_THE_LAYERS = 'the 1:50m layer'


def take_in():
    spec = importlib.util.spec_from_file_location('take_in', os.path.join(HERE, 'take-in.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run(args, env, cwd=None):
    done = subprocess.run(args, env=env, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
    return done.returncode, done.stdout


def git(*args):
    done = subprocess.run(('git',) + args, cwd=pieces.REPO, stdout=subprocess.PIPE, stderr=subprocess.PIPE, universal_newlines=True)
    if done.returncode:
        raise SystemExit('with-sources: git %s failed: %s' % (' '.join(args), done.stderr.strip()))
    return [line for line in done.stdout.split('\n') if line]


def added_lines(ref, rel):
    """The lines of a file that are not in the commit's file, or None for a file the commit does not have."""
    had = subprocess.run(('git', 'cat-file', '-e', '%s:%s' % (ref, rel)), cwd=pieces.REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if had.returncode:
        return None
    done = subprocess.run(('git', 'diff', '--no-color', '--no-ext-diff', '-U0', ref, '--', rel), cwd=pieces.REPO,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if done.returncode:
        raise SystemExit('with-sources: git diff %s -- %s failed: %s' % (ref, rel, done.stderr.decode('utf-8', 'replace').strip()))
    lines = done.stdout.decode('utf-8', 'replace').split('\n')
    if any(line.startswith('Binary files ') for line in lines[:6]):
        return None
    return [line[1:] for line in lines if line.startswith('+') and not line.startswith('+++ ')]


def shown(out, limit=60):
    """The lines of the build's check that are printed: all but the places it lets through, which its closing lines count."""
    return [line for line in out.strip().split('\n') if not line.startswith(('PLAIN ', 'BEGINS ', 'NOT READ '))][:limit]


def taken_in(rel):
    """Whether a path from the repository's top lies where only take-in.py writes."""
    return rel in pieces.OWNED_FILES or any(rel.startswith(folder + '/') for folder in pieces.OWNED)


def scrub(top, sources, ref, env, made, differ):
    """Step 4: nothing of Wikipedia's, and no path, in what is about to be committed. Prints what it finds; True where
    both readings end without a finding.

    `top` holds the copy of the repository's build and what the generator made beside it (step 1), `made` is what
    take-in.py makes of that ({path from the repository's top: bytes}) and `differ` the paths of it that the
    repository does not have in those bytes."""
    tool = os.path.join(top, 'build', 'tools', 'sections_handover.py')
    ok = True

    # (a) what the build is and makes, whole, as a hand-over lies: the pinned articles are its build/sources there
    beside = os.path.join(top, 'build', 'sources')
    if os.path.lexists(beside):
        raise SystemExit('with-sources: the repository’s build holds a folder “sources” (%s/sources): pinned sources are never in a repository' % pieces.BUILD)
    shutil.copytree(os.path.join(sources, 'sections', 'wikipedia'), os.path.join(beside, 'sections', 'wikipedia'))
    code, out = run([sys.executable, '-I', '-B', tool, top], {k: v for k, v in env.items() if k != 'HANDOVER_NOT_READ'})
    through = sum(1 for line in out.split('\n') if line.startswith('PLAIN '))
    print('4a. build/tools/sections_handover.py on what the repository’s build is and makes, whole (%d places of a short sentence of another bird’s article '
          'let through by the build’s record of plain sentences):' % through)
    print('\n'.join('     ' + line for line in shown(out)))
    if code:
        ok = False

    # (b) every other file that is about to be committed
    names = sorted(set(git('diff', '--name-only', '--diff-filter=d', ref) + git('ls-files', '--others', '--exclude-standard')))
    as_made = set(made) - set(differ)
    folder = os.path.join(top, 'to-be-committed')
    os.makedirs(folder)
    whole = lines_alone = in_a = 0
    for rel in names:
        src = os.path.join(pieces.REPO, *rel.split('/'))
        if not os.path.isfile(src):
            continue
        if rel in as_made:                      # what the take-in makes of (a): read there
            in_a += 1
            continue
        os.makedirs(os.path.dirname(os.path.join(folder, rel)), exist_ok=True)
        # a file of the take-in's folders that the take-in does not make so: whole (a spec cut to some lines is no spec)
        added = None if taken_in(rel) else added_lines(ref, rel)
        if added is None:
            whole += 1
            shutil.copy(src, os.path.join(folder, rel))
        else:
            lines_alone += 1
            with open(os.path.join(folder, rel), 'w', encoding='utf-8') as f:
                f.write('\n'.join(added) + '\n')
    shutil.copy(os.path.join(top, 'FACTS.tsv'), os.path.join(folder, 'FACTS.tsv'))        # the tool reads the marked blocks there
    os.rename(beside, os.path.join(folder, 'sources'))
    code, out = run([sys.executable, '-I', '-B', tool, folder], dict(env, HANDOVER_NOT_READ='FACTS.tsv'))
    print('4b. build/tools/sections_handover.py on the files that differ from %s or are in no commit yet: %d files; %d are what take-in.py makes of 4a and were read there; '
          '%d read whole, of %d the lines that are new:' % (ref, whole + lines_alone + in_a, in_a, whole, lines_alone))
    print('\n'.join('     ' + line for line in shown(out)))
    if code:
        ok = False
    return ok


def main(argv):
    sources = os.environ.get('BIRD_SIDE_SOURCES')
    if not sources or not os.path.isdir(os.path.join(sources, 'sections', 'wikipedia')):
        print('with-sources: BIRD_SIDE_SOURCES does not name a folder of pinned sources (it holds sections/wikipedia). Nothing was checked.')
        return 2
    sources = os.path.abspath(sources)
    # The archive of the open data set, for the three steps that read it (1, 2 and 5). A page with a line of the
    # data set cannot be made, or held to its row, without it.
    archive = os.environ.get('ANAGE_ARCHIVE')
    with_a_line = sorted(rel for rel in pieces.Repo().files(pieces.RECORD + '/facts')
                         if '\tdataset\t' in pieces.Repo().text(rel))
    if archive and not os.path.isfile(archive):
        print('with-sources: ANAGE_ARCHIVE names no file (%s). Nothing was checked.' % archive)
        return 2
    if with_a_line and not archive:
        print('with-sources: %d pages have a line that rests on the open data set (the first: %s), and ANAGE_ARCHIVE is not set: '
              'the pinned archive lies in no folder of the build. Nothing was checked.' % (len(with_a_line), with_a_line[0]))
        return 2
    ref = argv[argv.index('--scrub') + 1] if '--scrub' in argv and argv.index('--scrub') + 1 < len(argv) else None
    red = argv[argv.index('--red') + 1:] if '--red' in argv else None
    ok = True
    top = tempfile.mkdtemp(prefix='bird-side-with-sources-')
    try:
        for name in ('build', 'map'):
            shutil.copytree(os.path.join(HERE, name), os.path.join(top, name), ignore=shutil.ignore_patterns('__pycache__'))
        for name in ('borders.json', 'RULES-SECTIONS.md'):
            shutil.copy(os.path.join(HERE, name), os.path.join(top, name))
        env = {k: v for k, v in os.environ.items() if k not in ('BIRD_MAP_TOOLS', 'BIRD_MAP_DIR', 'SECTIONS_LET_CLOSE', 'SECTIONS_ONLY', 'MOCK_OUT_DIR', 'MOCK_OUT')}
        env.update(BIRD_SIDE_SOURCES=sources, SECTIONS_OUT_DIR=top, PYTHONDONTWRITEBYTECODE='1')
        if archive:
            env['ANAGE_ARCHIVE'] = os.path.abspath(archive)
        print('0. the archive of the open data set (ANAGE_ARCHIVE): %s; %d pages of the repository have a line that rests on it' % (
            'handed to the generator, the checker and the planted faults' if archive else 'not set', len(with_a_line)))

        # 1. the generator, and what it makes against the repository
        code, out = run([sys.executable, '-I', '-B', os.path.join(top, 'build', 'page', 'sections.py')], env)
        if code:
            print('1. the generator did not build the pages:\n' + out[-3000:])
            return 1
        tool = take_in()
        try:
            files, info = tool.plan(top)
        except pieces.Refused as e:
            print('1. what the generator made cannot be taken in: %s' % e)
            return 1
        repo = pieces.Repo()
        differ = [rel for rel, data in sorted(files.items()) if not repo.has(rel) or repo.bytes(rel) != data]
        gone = sorted(tool.owned_now(pieces.REPO) - set(files))
        if differ or gone:
            ok = False
            print('1. the repository is NOT what its build makes of the pinned sources today: %d files differ, %d are not made' % (len(differ), len(gone)))
            for rel in (differ + gone)[:40]:
                print('     ' + rel)
        else:
            print('1. the generator made %d pages from the pinned sources; taken in, every one of the %d files is the file the repository has'
                  % (len(info['order']), len(files)))

        # 2. the build's checker
        code, out = run([sys.executable, '-I', '-B', os.path.join(top, 'build', 'page', 'test_sections.py')], env)
        tail = [line for line in out.strip().split('\n') if line][-4:]
        print('2. build/page/test_sections.py: %s' % ' | '.join(tail[-3:]))
        if code:
            ok = False
            print(out[-6000:])

        # 3. the borders, whole
        if os.environ.get('NATURAL_EARTH_DIR'):
            code, out = run([sys.executable, '-I', '-B', os.path.join(top, 'build', 'tools', 'test_borders.py')], env)
            print('3. build/tools/test_borders.py with Natural Earth’s layers: %s' % ' | '.join([line for line in out.strip().split('\n') if line][-3:]))
            if code:
                ok = False
                print(out[-6000:])
        else:
            print('3. NATURAL_EARTH_DIR is not set: the test of the borders that reads %s was NOT run' % NEEDS_THE_LAYERS)

        # 4. nothing of Wikipedia's, and no path, in what is about to be committed
        if ref:
            if not scrub(top, sources, ref, env, files, differ):
                ok = False
        else:
            print('4. --scrub <git ref> was not given: what is about to be committed was NOT read for Wikipedia’s sentences')

        # 5. the build's own planted faults
        if red is not None:
            record = os.path.join(top, 'red-run.txt')
            code, out = run([sys.executable, '-I', '-B', os.path.join(top, 'build', 'page', 'red_run_sections.py'), record] + red, env)
            print('5. build/page/red_run_sections.py%s:' % (' (%s)' % ', '.join(red) if red else ''))
            if os.path.isfile(record):
                with open(record, encoding='utf-8') as f:
                    print('\n'.join('     ' + line for line in f.read().strip().split('\n')))
            print('\n'.join('     ' + line for line in out.strip().split('\n')[-6:]))
            if code:
                ok = False
    finally:
        shutil.rmtree(top, ignore_errors=True)
    print('with-sources: %s' % ('everything that was run is right' if ok else 'SOMETHING IS WRONG, see above'))
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
