import { platformBrowser } from '@angular/platform-browser'

import { AppModule } from './app/app.module'
import { keepFontsOffline } from './app/offline-fonts'

// No enableProdMode() call: the production build strips development-mode code
// itself, and platform-browser-dynamic (which needed the JIT compiler) is gone.
platformBrowser().bootstrapModule(AppModule)
  .catch(err => console.error(err))

// Before the service worker can take control, which it only does in a production build.
keepFontsOffline()
