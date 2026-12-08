import { APIResponse, Route, TestInfo, test } from '@playwright/test'

// A handler that answers a page's request from the tests' own server (pages-server.mjs) asks that server
// itself, with `route.fetch`. That request can fail without the site having done anything: on 7 Dec 2026 the
// server closed a kept connection in the moment a request was written on it, and a test of the run that deploys
// `master` failed on `route.fetch: socket hang up (ECONNRESET)` and, after it, on whatever it was waiting for.
//
// Every such handler asks through `fromOwnServer`. When the server does not answer, the page is told that its
// request failed, as a browser is told by a server that hangs up, the file and the error's words are written
// down for the test that is running, and that test fails at its end (the guard of fixtures.ts asks
// `ownServerAnswered`, before it looks at what went wrong in the page) with one sentence that names the file.
// Nothing is asked a second time.
// README.md, "When the tests' own server does not answer", has what was measured.

type Asked = Parameters<Route['fetch']>[0]

/** For each test in which it happened: the files the tests' own server did not answer for, each with the error's words. */
const unanswered = new WeakMap<TestInfo, string[]>()

/** The test that is running, or none between two tests. */
const running = (): TestInfo | null => {
  try { return test.info() } catch { return null }
}

/**
 * True for an error that says the request itself failed. Node names such an error by a code (ECONNRESET for a
 * connection the server closed, ECONNREFUSED for a server that is gone), and Playwright calls a request that
 * got no answer in its time a TimeoutError. Any other error is not the server's: a context that was closed
 * under the handler, a mistake in what was asked.
 */
const failed = (error: unknown): error is Error =>
  error instanceof Error && (/^E[A-Z0-9_]+$/.test(String((error as { code?: unknown }).code ?? '')) || error.name === 'TimeoutError')

/**
 * The answer of the tests' own server to the request of `route`, asked as `route.fetch(asked)` asks it. `null`
 * when the server did not answer: the page's request has then been answered as a failed one, and the handler
 * has nothing left to do but return.
 *
 *     const response = await fromOwnServer(route)
 *     if (!response) return
 */
export async function fromOwnServer(route: Route, asked?: Asked): Promise<APIResponse | null> {
  const asking = running()
  try {
    return await route.fetch(asked)
  } catch (error) {
    // An error of another kind, or one that comes when the test that asked is over, is thrown on as it was.
    if (!asking || asking !== running() || !failed(error)) throw error
    const files = unanswered.get(asking) ?? []
    unanswered.set(asking, files)
    files.push(`${asked?.url ?? route.request().url()} (${error.message.split('\n')[0]})`)
    // A page that is gone by now is told nothing: what was written down fails the test all the same.
    await route.abort('failed').catch(() => {})
    return null
  }
}

/** At most this many files are named in the sentence; the others are counted. */
const NAMED = 3

/** The sentence a test fails with when the tests' own server did not answer for `files`. */
export function unansweredSentence(files: string[]): string {
  const named = files.slice(0, NAMED).join(', and for ') + (files.length > NAMED ? `, and for ${files.length - NAMED} more` : '')
  return `The tests' own server did not answer for ${named}: the page was told that ${files.length === 1 ? 'this request' : 'these requests'} failed, `
    + 'whatever else this test reports may come of that, and "When the tests\' own server does not answer" in e2e/README.md says what it means.'
}

/** Fails the test `info`, with that sentence, if the tests' own server did not answer for a file while it ran. */
export function ownServerAnswered(info: TestInfo): void {
  const files = unanswered.get(info) ?? []
  if (files.length) throw new Error(unansweredSentence(files))
}
