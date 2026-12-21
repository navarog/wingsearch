import { PlatformLocation } from '@angular/common'
import { BrowserModule } from '@angular/platform-browser'
import { ReactiveFormsModule, FormsModule } from '@angular/forms'
import { provideHttpClient } from '@angular/common/http'
import { NgModule, inject, provideAppInitializer } from '@angular/core'
import { MatAutocompleteModule } from '@angular/material/autocomplete'
import { MatButtonModule } from '@angular/material/button'
import { MatCardModule } from '@angular/material/card'
import { MatChipsModule } from '@angular/material/chips'
import { MatDialogModule } from '@angular/material/dialog'
import { MatFormFieldModule } from '@angular/material/form-field'
import { MatInputModule } from '@angular/material/input'
import { MatIconModule } from '@angular/material/icon'
import { MAT_SELECT_CONFIG, MatSelectModule } from '@angular/material/select'
import { MatTooltipModule } from '@angular/material/tooltip'
import { ServiceWorkerModule } from '@angular/service-worker'
import { InfiniteScrollDirective } from 'ngx-infinite-scroll'
import { EffectsModule } from '@ngrx/effects'
import { StoreModule } from '@ngrx/store'
import { StoreDevtoolsModule } from '@ngrx/store-devtools'
import { StoreRouterConnectingModule, routerReducer } from '@ngrx/router-store'
import { UrlHandlingStrategy, UrlSerializer } from '@angular/router'

import { AppRoutingModule } from './app-routing.module'
import { AppComponent } from './app.component'
import { SearchComponent } from './search/search.component'
import { environment } from '../environments/environment'
import { appReducer } from './store/app.reducer'
import { DisplayComponent } from './display/display.component'
import { BonusCardOptionComponent } from './bonus-card-option/bonus-card-option.component'
import { OptionListRoomDirective } from './bonus-card-option/option-list-room.directive'
import { BirdCardComponent } from './bird-card/bird-card.component'
import { HummingbirdCardComponent } from './hummingbird-card/hummingbird-card.component'
import { BonusCardComponent } from './bonus-card/bonus-card.component'
import { RulingCardComponent } from './ruling-card/ruling-card.component'
import { IconizePipe } from './iconize.pipe'
import { FilterTileComponent } from './search/filter-tile/filter-tile.component'
import { FilterRangeComponent } from './search/filter-range/filter-range.component'
import { FilterChipsComponent } from './search/filter-chips/filter-chips.component'
import { CookiesService } from './cookies.service'
import { BirdCardDetailComponent } from './bird-card/bird-card-detail/bird-card-detail.component'
import { BonusCardDetailComponent } from './bonus-card/bonus-card-detail/bonus-card-detail.component'
import { AppEffects } from './store/app.effects'
import { TranslatePipe } from './translate.pipe'
import { WordsModule } from './words.directive'
import { UnderstoodComponent } from './search/understood/understood.component'
import { LanguageDialogComponent } from './search/language-dialog/language-dialog.component'
import { AssetPackDialogComponent } from './search/asset-pack-dialog/asset-pack-dialog.component'
import { COUNTED_ERRORS, COUNTED_FILES } from './count-errors'
import { CountShown } from './count-shown'
import { CountDirective } from './count.directive'
import { ApplinkDirective } from './applink.directive'
import { BarRoom } from './bar-room'
import { PageLanguage } from './page-language'
import { PressToOpenDirective } from './press-to-open.directive'
import { RulingSourcePipe } from './ruling-source.pipe'
import { RulingNoteComponent } from './ruling-note/ruling-note.component'
import { LanguagePickerComponent } from './language-picker/language-picker.component'
import { FirstVisitComponent } from './first-visit/first-visit.component'
import { CorrectionComponent } from './correction/correction.component'
import { LanguageSheetComponent } from './language-sheet/language-sheet.component'
import { RulingOriginalComponent } from './ruling-original/ruling-original.component'
import { TranslationNoteComponent } from './translation-note/translation-note.component'
import { TranslationFooterComponent } from './translation-note/translation-footer.component'
import { FitTextDirective} from './fittext.directive'
import { SafePipe } from './safe.pipe'
import { SpeciesLinksComponent } from './species-links/species-links.component'
import { DailyLinkComponent } from './daily/daily-link.component'
import { BandComponent } from './band/band.component'
import { ThinHeadComponent } from './band/thin-head.component'
import { PlateCreditsDialogComponent } from './plates/plate-credits-dialog.component'
import { PagePlateComponent } from './page-plate/page-plate.component'
import { FanArtComponent } from './fan-art/fan-art.component'
import { ArtWantedComponent } from './art-wanted/art-wanted.component'
import { DrawAskComponent } from './art-wanted/draw-ask.component'
import { CorrectPageComponent } from './bird-page-forms/correct-page.component'
import { ProposePageComponent } from './bird-page-forms/propose-page.component'
import { BirdSideComponent } from './bird-side/bird-side.component'
import { BirdTextsNoteComponent } from './bird-side/bird-texts-note.component'
import { CardPageBarComponent } from './bird-card/card-page-bar/card-page-bar.component'
import { CardPageHeadComponent } from './bird-card/card-page-head/card-page-head.component'
import { CardPageSignComponent } from './bird-card/card-page-sign/card-page-sign.component'
import { CardTilesComponent } from './bird-card/card-tiles/card-tiles.component'
import { PackBeakComponent } from './bird-card/pack-beak/pack-beak.component'
import { BonusStripComponent } from './bonus-card/bonus-strip/bonus-strip.component'
import { RulingFinderComponent } from './ruling-finder/ruling-finder.component'
import { RulingFinderLinkComponent } from './ruling-finder/ruling-finder-link.component'
import { LenientUrlSerializer, ViewUrlStrategy } from './view-url-strategy'
import { SitePlatformLocation } from './browser-history'

@NgModule({
  declarations: [
    AppComponent,
    SearchComponent,
    UnderstoodComponent,
    DisplayComponent,
    BonusCardOptionComponent,
    OptionListRoomDirective,
    BirdCardComponent,
    HummingbirdCardComponent,
    BonusCardComponent,
    RulingCardComponent,
    IconizePipe,
    FilterTileComponent,
    FilterRangeComponent,
    FilterChipsComponent,
    BirdCardDetailComponent,
    BonusCardDetailComponent,
    TranslatePipe,
    LanguageDialogComponent,
    AssetPackDialogComponent,
    ApplinkDirective,
    PressToOpenDirective,
    RulingSourcePipe,
    RulingNoteComponent,
    LanguagePickerComponent,
    FirstVisitComponent,
    CorrectionComponent,
    LanguageSheetComponent,
    RulingOriginalComponent,
    TranslationNoteComponent,
    TranslationFooterComponent,
    FitTextDirective,
    SafePipe,
    SpeciesLinksComponent,
    DailyLinkComponent,
    BandComponent,
    ThinHeadComponent,
    PlateCreditsDialogComponent,
    PagePlateComponent,
    FanArtComponent,
    ArtWantedComponent,
    DrawAskComponent,
    ProposePageComponent,
    CorrectPageComponent,
    BirdSideComponent,
    BirdTextsNoteComponent,
    CardPageBarComponent,
    CardPageHeadComponent,
    CardPageSignComponent,
    CardTilesComponent,
    PackBeakComponent,
    BonusStripComponent,
    RulingFinderComponent,
    RulingFinderLinkComponent,
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    FormsModule,
    InfiniteScrollDirective,
    MatAutocompleteModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    ReactiveFormsModule,
    WordsModule,
    CountDirective,
    StoreModule.forRoot({ app: appReducer, router: routerReducer }, {}),
    StoreRouterConnectingModule.forRoot(),
    StoreDevtoolsModule.instrument({ maxAge: 25, logOnly: environment.production }),
    ServiceWorkerModule.register('ngsw-worker.js', { enabled: environment.production }),
    EffectsModule.forRoot([AppEffects]),
  ],
  providers: [
    CookiesService,
    TranslatePipe,
    // HttpClientModule is gone; the effects layer fetches the i18n files with HttpClient.
    provideHttpClient(COUNTED_FILES),
    COUNTED_ERRORS,
    // A single-selection option gained a trailing checkmark in v15; v9 marked the selected one by
    // highlighting it alone. The language and asset-pack lists are already keyed by flag and
    // artwork, so the tick only crowded them.
    { provide: MAT_SELECT_CONFIG, useValue: { hideSingleSelectionIndicator: true } },
    // The view kept in the address (search text, filters) is not part of what the router routes on.
    { provide: UrlHandlingStrategy, useClass: ViewUrlStrategy },
    // A card's address is still the card's when the query string after it is broken.
    { provide: UrlSerializer, useClass: LenientUrlSerializer },
    // The router writes its addresses with the browser's own history functions, and hears Back and
    // Forward before any script the page loads later.
    { provide: PlatformLocation, useClass: SitePlatformLocation },
    // `<html lang>` and `<html dir>` follow the language from the first moment on.
    provideAppInitializer(() => inject(PageLanguage).follow()),
    provideAppInitializer(() => inject(CountShown).follow()),
    // The root element says how much room this browser's own bars take, for the site's own bar.
    provideAppInitializer(() => inject(BarRoom).follow()),
  ],
  bootstrap: [AppComponent]
  // `entryComponents` was removed with ViewEngine: Ivy resolves dialog components from the
  // `open()` call site, so the dialogs need no separate declaration.
})
export class AppModule { }
