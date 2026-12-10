import { ChangeDetectorRef, ElementRef, NO_ERRORS_SCHEMA } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { Router } from '@angular/router'
import { MAT_DIALOG_DATA, MatDialog } from '@angular/material/dialog'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { NEVER } from 'rxjs'
import { AnalyticsService } from '../analytics.service'
import { CookiesService } from '../cookies.service'
import { AssetPackDialogComponent } from '../search/asset-pack-dialog/asset-pack-dialog.component'
import { SearchComponent } from '../search/search.component'
import { TranslatePipe } from '../translate.pipe'
import { WORDS } from '../words.directive'
import { FakeAddressBar } from '../view-address.fake'
import { ADDRESS_BAR } from '../view-address.service'
import { changeAssetPack } from './app.actions'
import { initialState } from './app.reducer'
import { displayFor } from './asset-packs'
import { LOCAL_PACKS, LocalPack, addLocalPack } from './local-packs'
import ExtraAssets from '../../assets/data/extra-assets.json'

// The "Bird display" select and the packs behind it. These specs run the code the public site
// runs: nothing here starts at the local build's entry file, so no local pack is added unless a
// spec adds one itself.
describe('picture packs', () => {
    let cookies: jasmine.SpyObj<CookiesService>
    let store: MockStore
    let cookieJar: { [name: string]: string }
    const index: { [pack: string]: { [id: string]: boolean } } = ExtraAssets

    /** The search form, as a page builds it for a visitor who has these cookies. */
    function openForm(): SearchComponent {
        cookies = jasmine.createSpyObj('CookiesService', ['getCookie', 'setCookie', 'deleteCookie', 'hasConsent'])
        cookies.getCookie.and.callFake((name: string) => cookieJar[name] || '')
        cookies.hasConsent.and.callFake(() => !!cookieJar.consent)
        TestBed.configureTestingModule({
            providers: [
                provideMockStore({ initialState: { app: initialState } }),
                { provide: CookiesService, useValue: cookies },
                { provide: MatDialog, useValue: {} },
                { provide: AnalyticsService, useValue: jasmine.createSpyObj('AnalyticsService', ['pageAddress', 'setLanguage']) },
                { provide: ADDRESS_BAR, useValue: new FakeAddressBar() },
                { provide: Router, useValue: { events: NEVER } },
                { provide: ChangeDetectorRef, useValue: jasmine.createSpyObj('ChangeDetectorRef', ['markForCheck']) },
                // The form is built here and not rendered, so there is no host element to inject. It looks
                // in its host for the chip to focus after one is removed (search.component.ts).
                { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
                // The lookup: the packs' names go through it.
                TranslatePipe,
            ],
        })
        store = TestBed.inject(MockStore)
        spyOn(store, 'dispatch').and.callThrough()
        const form = TestBed.runInInjectionContext(() => new SearchComponent())
        form.ngOnInit()
        return form
    }

    /** What the dialog says for a pack, paragraph by paragraph, and its links: the words and the address. */
    function openDialog(assetPack: string, name: string): { paragraphs: string[], links: string[][], text: string, title: string } {
        TestBed.configureTestingModule({
            declarations: [AssetPackDialogComponent, ...WORDS],
            providers: [
                { provide: MAT_DIALOG_DATA, useValue: { assetPack, name } },
                // The dialog's own words go through the lookup; a local pack's are the pack's.
                provideMockStore({ initialState: { app: initialState } }),
                { provide: MatDialog, useValue: {} },
                TranslatePipe,
            ],
            // The dialog's Material parts are not what is under test.
            schemas: [NO_ERRORS_SCHEMA],
        })
        const fixture = TestBed.createComponent(AssetPackDialogComponent)
        fixture.detectChanges()
        const element: HTMLElement = fixture.nativeElement
        const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
        return {
            paragraphs: Array.from(element.querySelectorAll('p')).map(p => tidy(p.textContent)),
            links: Array.from(element.querySelectorAll('a')).map(a => [tidy(a.textContent), a.href]),
            text: tidy(element.textContent),
            title: tidy(element.querySelector('h2').textContent),
        }
    }

    const assetPackChanges = () => (store.dispatch as jasmine.Spy).calls.allArgs().map(args => args[0])
        .filter(action => action.type === changeAssetPack.type)

    beforeEach(() => {
        cookieJar = {}
    })

    describe('on the public site', () => {
        it('has no pack that only a local build has', () => {
            expect(LOCAL_PACKS).toEqual([])
        })

        it('offers the silhouettes, the hand-drawn birds and the historical plates, and nothing else', () => {
            expect(openForm().assetPacks).toEqual([
                { value: 'silhouette', display: 'Silhouettes' },
                { value: 'robbie', display: 'Robbie\'s birds' },
                { value: 'plates', display: 'Historical plates' },
            ])
        })

        it('has pictures for the hand-drawn birds and the historical plates only', () => {
            expect(Object.keys(index)).toEqual(['robbie', 'plates'])
        })

        it('says nothing about the AI-made pictures in the dialog of the pack it has', () => {
            const dialog = openDialog('robbie', 'Robbie\'s birds')

            expect(dialog.title).toBe('Robbie\'s birds')
            expect(dialog.paragraphs).toEqual(['This fan art is drawn by Robbie with the help from nightpool 👏'])
            expect(dialog.text).not.toMatch(/\bAI\b|diffusion/i)
        })

        // A visitor who chose the AI-made pack while the public site had it still has that choice
        // in a cookie.
        describe('for a visitor whose stored choice is a pack it no longer has', () => {
            let form: SearchComponent

            beforeEach(() => {
                cookieJar = { consent: 'granted', assetPack: 'diffusion' }
                form = openForm()
            })

            // What a visitor who never chose is shown: the historical plates.
            it('shows the default display, in the select and on the cards', () => {
                expect(form.assetPack).toBe('plates')
                // The select's closed field prints this. With the stored value left in place it
                // threw, because the list has no such pack.
                expect(form.currentAssetPackDisplay()).toBe('Historical plates')
                expect(assetPackChanges()).toEqual([changeAssetPack({ assetPack: 'plates' })])
            })

            // The store starts with the same display, on the pages that draw no search form too
            // (the daily puzzle), where the stored choice stays until the visitor is at the list.
            it('starts every page on the default display, before the form has taken the choice away', () => {
                expect(displayFor('diffusion')).toBe('plates')
                expect(displayFor('diffusion')).toBe(displayFor(''))
            })

            it('takes the stored choice away, where the select wrote it and on the base path', () => {
                expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('assetPack', true)
                // The specs' page is at the root of its server, so that is the base path here.
                expect(cookies.setCookie).toHaveBeenCalledOnceWith('assetPack', '', -1, true, '/')
            })
        })

        // An answer to the cookie question can run out before the choice does. Storing needs an
        // answer; taking a stored value away does not.
        it('takes that stored choice away without an answer to the cookie question too', () => {
            cookieJar = { assetPack: 'diffusion' }
            const form = openForm()

            expect(form.assetPack).toBe('plates')
            expect(cookies.deleteCookie).toHaveBeenCalledOnceWith('assetPack', true)
            expect(cookies.setCookie).toHaveBeenCalledOnceWith('assetPack', '', -1, true, '/')
        })

        it('keeps a stored choice of a pack it has', () => {
            cookieJar = { consent: 'granted', assetPack: 'robbie' }
            const form = openForm()

            expect(form.assetPack).toBe('robbie')
            expect(form.currentAssetPackDisplay()).toBe('Robbie\'s birds')
            expect(cookies.deleteCookie).not.toHaveBeenCalled()
            expect(cookies.setCookie).not.toHaveBeenCalled()
            expect(assetPackChanges()).toEqual([])
        })

        it('writes and deletes nothing for a visitor who never chose', () => {
            const form = openForm()

            expect(form.assetPack).toBe('plates')
            expect(cookies.deleteCookie).not.toHaveBeenCalled()
            expect(cookies.setCookie).not.toHaveBeenCalled()
            expect(assetPackChanges()).toEqual([])
        })
    })

    describe('in a local build that adds a pack', () => {
        const pack: LocalPack = {
            value: 'sketches',
            display: 'Sketches (local)',
            pictures: { 2: true, 7: true },
            note: 'These pictures are part of this local build only.',
            links: [
                { text: 'How they were made', href: 'https://example.org/how' },
                { text: 'The scripts', href: 'https://example.org/scripts' },
            ],
        }
        let remove: () => void

        beforeEach(() => {
            remove = addLocalPack(pack)
        })

        afterEach(() => {
            remove()
            expect(LOCAL_PACKS).toEqual([])
            expect(Object.keys(index)).toEqual(['robbie', 'plates'])
        })

        it('offers the pack in the select, after the public ones', () => {
            expect(openForm().assetPacks.map(({ value, display }) => ({ value, display }))).toEqual([
                { value: 'silhouette', display: 'Silhouettes' },
                { value: 'robbie', display: 'Robbie\'s birds' },
                { value: 'plates', display: 'Historical plates' },
                { value: 'sketches', display: 'Sketches (local)' },
            ])
        })

        it('puts the pack\'s pictures in the index the cards read', () => {
            expect(index.sketches).toEqual({ 2: true, 7: true })
            expect(index.robbie[2]).toBe(true)
        })

        it('keeps a stored choice of the pack', () => {
            cookieJar = { consent: 'granted', assetPack: 'sketches' }
            const form = openForm()

            expect(displayFor('sketches')).toBe('sketches')
            expect(form.assetPack).toBe('sketches')
            expect(form.currentAssetPackDisplay()).toBe('Sketches (local)')
            expect(cookies.deleteCookie).not.toHaveBeenCalled()
            expect(cookies.setCookie).not.toHaveBeenCalled()
        })

        it('says what the pack is in its dialog, in the pack\'s own words and with its links', () => {
            const dialog = openDialog('sketches', 'Sketches (local)')

            // The note is headed by the pack's own name, as the select has it.
            expect(dialog.title).toBe('Sketches (local)')
            expect(dialog.paragraphs.length).toBe(1)
            expect(dialog.paragraphs[0].startsWith('These pictures are part of this local build only.')).toBe(true)
            expect(dialog.links).toEqual([
                ['How they were made', 'https://example.org/how'],
                ['The scripts', 'https://example.org/scripts'],
            ])
            expect(dialog.text).toContain('Note that this asset pack is not an official art that comes with Wingspan.')
        })

        it('leaves the dialog of the other pack as it is', () => {
            expect(openDialog('robbie', 'Robbie\'s birds').paragraphs)
                .toEqual(['This fan art is drawn by Robbie with the help from nightpool 👏'])
        })
    })
})
