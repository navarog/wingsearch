import { Pipe, PipeTransform, inject, signal } from '@angular/core'
import { Store } from '@ngrx/store'
import { AppState } from './store/app.interfaces'

@Pipe({
  standalone: false,
  name: 'translate'
})
export class TranslatePipe implements PipeTransform {
  private store = inject<Store<{
    app: AppState;
}>>(Store)

  // A signal so that a template calling `transform` through a component method (the cookie
  // banner, which is on screen before the language file arrives) is refreshed when it does.
  // The `| translate` pipe itself is pure and only re-runs when its input changes.
  private readonly translatedContent = signal<{ [key: string]: string }>({})

  transform(value: string): string {
    return this.translatedContent()[value] || value
  }

  constructor() {
    const store = this.store

    store.select(({ app }) => app.translatedContent)
      .subscribe(translatedContent => {
        this.translatedContent.set(Object.entries(translatedContent).reduce((acc, val) =>
          ({ ...acc, [val[0].replace(/[\u00A0\u1680\u180e\u2000-\u200a\u200b\u202f\u205f\u3000]/g, ' ')]: val[1].Translated }),
          {}))
      })
  }
}
