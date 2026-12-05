import { NgModule } from '@angular/core'
import { Routes, RouterModule } from '@angular/router'
import { AppComponent } from './app.component'
import { RULINGS_PATH } from './store/router'

const routes: Routes = [
  {path: 'card/:id', component: AppComponent},
  // The rules question page: like a card, a dialog over the list, opened from the address.
  {path: RULINGS_PATH, component: AppComponent},
]

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
