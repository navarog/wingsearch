import { NgModule } from '@angular/core'
import { Routes, RouterModule } from '@angular/router'
import { AppComponent } from './app.component'
import { DAILY_PATH } from './daily/daily-route'
import { RULINGS_PATH } from './store/router'
import { rulesPage } from './store/rules-page'

export const routes: Routes = [
  {path: 'card/:id', component: AppComponent},
  // The rules question page: like a card, a dialog over the list, opened from the address. It is a
  // route only while the site has the page (store/rules-page.ts).
  {path: RULINGS_PATH, component: AppComponent, canMatch: [rulesPage]},
  // Without the page its address is the list's: a link from before, a bookmark or an entry of the
  // history opens the list, and the list's own address takes the entry's place, so Back does not
  // come by here again. The router does it, before anything is drawn or counted for the address.
  {path: RULINGS_PATH, pathMatch: 'full', redirectTo: ''},
  // Birdle, the daily puzzle. Like a card's route it draws nothing itself: AppComponent shows the
  // puzzle in place of the list while the address is this one.
  {path: DAILY_PATH, component: AppComponent},
]

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
