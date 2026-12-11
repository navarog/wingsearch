import { HttpInterceptorFn, withInterceptors } from '@angular/common/http'
import { ErrorHandler, Injectable, Provider, inject } from '@angular/core'
import { tap } from 'rxjs/operators'
import { fileKind } from './count-families'
import { CountService } from './count.service'

/**
 * Tells the count without cookies that the app met an error it did not catch: `error-app`, once
 * for a page load, whatever the error and however many there are. Nothing of the error is read:
 * not its text, not where it was thrown. The error then goes where it always went, to the
 * console.
 *
 * This is Angular's own place for such an error, so it hears what Angular hears: an error thrown
 * while a page is drawn or in a handler of a template, in a timer, in a promise nobody waits
 * for, and one that a stream of the store hands on (a language's file that could not be fetched
 * is such an error: the effect that asks for it does not catch it). An error thrown outside
 * Angular's zone ends at the window, where the count's service listens for it by itself.
 */
@Injectable()
export class CountedErrors extends ErrorHandler {
  private count = inject(CountService)

  override handleError(error: unknown) {
    this.count.met('error-app')
    super.handleError(error)
  }
}

/**
 * Tells the count without cookies that a file of the site did not arrive, by the kind of file it
 * is (`fileKind`: a language's texts, the part about a bird, the plates' credits): a request the
 * app made for one of them that ended with an error, which is a file the server does not have, a
 * server that does not answer, no connection, or an answer that is not what the file should be.
 * Once a kind for a page load. Of the request it reads which kind of file it is for, and nothing
 * of the answer. The error goes on to whoever asked for the file, as it did: each of them shows
 * the page without the file, and none of them asks again because of this.
 */
export const countMissingFiles: HttpInterceptorFn = (request, next) => {
  const count = inject(CountService)
  const kind = fileKind(request.url)
  return kind ? next(request).pipe(tap({ error: () => count.met('error-file', kind) })) : next(request)
}

/**
 * What the app's module is handed, so that it names neither class: the handler of errors, and the
 * feature of its HTTP client that hears of a file that did not arrive.
 */
export const COUNTED_ERRORS: Provider = { provide: ErrorHandler, useClass: CountedErrors }
export const COUNTED_FILES = withInterceptors([countMissingFiles])
