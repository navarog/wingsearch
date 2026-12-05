import { NgModule } from '@angular/core'
import { Routes, RouterModule } from '@angular/router'
import { AppComponent } from './app.component'
import { DAILY_PATH } from './daily/daily-route'
import { RULINGS_PATH } from './store/router'

const routes: Routes = [
  {path: 'card/:id', component: AppComponent},
  // The rules question page: like a card, a dialog over the list, opened from the address.
  {path: RULINGS_PATH, component: AppComponent},
  // Birdle, the daily puzzle. Like a card's route it draws nothing itself: AppComponent shows the
  // puzzle in place of the list while the address is this one.
  {path: DAILY_PATH, component: AppComponent},
]

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
