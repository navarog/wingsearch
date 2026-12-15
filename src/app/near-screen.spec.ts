import { NO_ERRORS_SCHEMA } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { BirdCardComponent } from './bird-card/bird-card.component'
import { HummingbirdCardComponent } from './hummingbird-card/hummingbird-card.component'
import { IconizePipe } from './iconize.pipe'
import { NEAR_THE_SCREEN, NearScreen } from './near-screen'
import { initialState } from './store/app.reducer'
import { BirdCard, isBirdCard, isHummingbirdCard } from './store/app.interfaces'
import { displayFor, hasPlate } from './store/asset-packs'
import { TranslatePipe } from './translate.pipe'
import { WORDS } from './words.directive'

// The wait is shorter than the 5 s Jasmine gives a spec. A wait as long as that ran out after its
// spec had: the error then belonged to no spec, and the whole run broke off at it. It goes by the
// clock and not by a count of turns: a timer that is held back runs late, and on a machine slow
// enough a hundred and twenty turns of 25 ms are more than those 5 s.
const WAITS = 3000
const until = async (done: () => boolean, what: string) => {
  const end = performance.now() + WAITS
  while (!done()) {
    if (performance.now() >= end)
      throw new Error(`waited ${WAITS / 1000} s for ${what}`)
    await new Promise(resolve => setTimeout(resolve, 25))
  }
}
const frames = (count: number) => new Promise<void>(resolve => {
  const next = (left: number) => left ? requestAnimationFrame(() => next(left - 1)) : resolve()
  next(count)
})

// A card of the list asks for its bird's picture when the card comes near the screen. These run
// in a page made tall enough to have a place that is far away. A card that is drawn is looked at
// once, by where it stands: within a window's height of the window it is near. A card that was far
// then is told by the browser's own observer when the page is scrolled. The specs' page is a frame
// inside the test runner's page, and the observer counts nothing of a frame as near that the
// frame's own edge cuts off: after a scroll a card is near here when it is in sight. That a scroll
// brings the cards up to a window's height away is held on the built site (e2e/near-screen.spec.ts).
describe('a card of the list and its bird\'s picture', () => {
  let spacer: HTMLElement
  let made: HTMLElement[]

  /** A box of a card's size, `down` window heights below the top of the page. */
  const boxAt = (down: number): HTMLElement => {
    const box = document.createElement('div')
    box.style.cssText = `position: absolute; left: 0; top: ${Math.round(down * window.innerHeight)}px; width: 200px; height: 300px`
    document.body.append(box)
    made.push(box)
    return box
  }

  beforeEach(() => {
    made = []
    // The page is as tall as ten windows, so that a place can be far from the one in sight.
    spacer = document.createElement('div')
    spacer.style.cssText = `position: absolute; left: 0; top: 0; width: 1px; height: ${window.innerHeight * 10}px`
    document.body.append(spacer)
    window.scrollTo(0, 0)
  })

  afterEach(() => {
    made.forEach(element => element.remove())
    spacer.remove()
    window.scrollTo(0, 0)
  })

  describe('NearScreen', () => {
    let nearScreen: NearScreen

    beforeEach(() => nearScreen = TestBed.inject(NearScreen))

    it('counts a window\'s height above and below the window as near', () => {
      expect(NEAR_THE_SCREEN).toBe('100% 0px')
    })

    it('tells a card that is in sight, and tells it once', async () => {
      let told = 0
      nearScreen.watch(boxAt(0.2), () => told++)

      await until(() => told === 1, 'the card to be told')
      window.scrollTo(0, window.innerHeight * 3)
      await frames(5)
      window.scrollTo(0, 0)
      await frames(5)
      expect(told).toBe(1)
    })

    it('tells a card that is drawn within a window\'s height below the window, at once and without the observer', async () => {
      let told = 0
      // Out of sight, and nearer than a window's height: the card's top is 1.6 windows down the page.
      nearScreen.watch(boxAt(1.6), () => told++)
      expect(told).toBe(0)

      // In the turn the card was drawn in: no frame has passed.
      await Promise.resolve()
      expect(told).toBe(1)
      expect(window.scrollY).toBe(0)
      await frames(5)
      expect(told).toBe(1)
    })

    it('leaves a card that is drawn just past a window\'s height below the window to wait', async () => {
      let told = 0
      nearScreen.watch(boxAt(2.1), () => told++)
      await frames(5)
      expect(told).toBe(0)

      window.scrollTo(0, window.innerHeight * 1.8)
      await until(() => told === 1, 'the card to be told that it is near')
    })

    it('looks once at the cards that are drawn together, and tells the near ones in the order they were drawn', async () => {
      const told: string[] = []
      const measured = spyOn(Element.prototype, 'getBoundingClientRect').and.callThrough()
      nearScreen.watch(boxAt(0.1), () => told.push('first'))
      nearScreen.watch(boxAt(6), () => told.push('far'))
      nearScreen.watch(boxAt(1.2), () => told.push('third'))
      const gone = nearScreen.watch(boxAt(0.5), () => told.push('gone'))
      gone()

      await Promise.resolve()
      expect(told).toEqual(['first', 'third'])
      // One reading for each card that still waits, all in the one look.
      expect(measured).toHaveBeenCalledTimes(3)
    })

    it('tells a card that is far down the page nothing until the page is scrolled to it', async () => {
      let told = 0
      nearScreen.watch(boxAt(5), () => told++)
      await frames(5)
      expect(told).toBe(0)

      // Two windows above the card.
      window.scrollTo(0, window.innerHeight * 2)
      await frames(5)
      expect(told).toBe(0)

      window.scrollTo(0, window.innerHeight * 4.6)
      await until(() => told === 1, 'the card to be told that it is near')
      window.scrollTo(0, window.innerHeight * 6)
      await frames(5)
      expect(told).toBe(1)
    })

    it('tells a card nothing once its wait is ended', async () => {
      let told = 0
      const end = nearScreen.watch(boxAt(5), () => told++)
      end()

      window.scrollTo(0, window.innerHeight * 5)
      await frames(8)
      expect(told).toBe(0)
    })

    it('tells every card that still waits when the page goes to paper', async () => {
      const told: string[] = []
      nearScreen.watch(boxAt(5), () => told.push('fifth window'))
      nearScreen.watch(boxAt(8), () => told.push('eighth window'))
      const end = nearScreen.watch(boxAt(9), () => told.push('gone'))
      end()
      await frames(5)
      expect(told).toEqual([])

      window.dispatchEvent(new Event('beforeprint'))
      expect(told).toEqual(['fifth window', 'eighth window'])

      // Each once: the page scrolled to them afterwards tells them nothing more.
      window.scrollTo(0, window.innerHeight * 7)
      await frames(8)
      expect(told).toEqual(['fifth window', 'eighth window'])
    })
  })

  describe('the card', () => {
    // A card that has a plate is the first of its kind that the card data holds.
    const plated = (kind: 'bird' | 'hummingbird'): BirdCard => initialState.birdCards
      .find(bird => (kind === 'bird' ? isBirdCard(bird) : isHummingbirdCard(bird)) && hasPlate(bird.id))
    const art = (el: HTMLElement) => el.querySelector<HTMLElement>('.content-wrapper').style.backgroundImage
    // The display of a visitor who has chosen nothing: the plate where the bird has one.
    const chosen = displayFor('')

    /** A card drawn `down` window heights below the top of the page, as the list draws it or as a page does. */
    type Card = typeof BirdCardComponent | typeof HummingbirdCardComponent
    const draw = (component: Card, bird: BirdCard, down: number, whenNear: boolean): ComponentFixture<unknown> => {
      TestBed.configureTestingModule({
        declarations: [component, ...WORDS, IconizePipe, TranslatePipe],
        providers: [provideMockStore({ initialState: { app: { ...initialState, assetPack: chosen } } }), TranslatePipe],
        schemas: [NO_ERRORS_SCHEMA],
      })
      const fixture: ComponentFixture<unknown> = TestBed.createComponent<unknown>(component)
      boxAt(down).append(fixture.nativeElement)
      fixture.componentRef.setInput('card', bird)
      if (whenNear) fixture.componentRef.setInput('artWhenNear', true)
      fixture.detectChanges()
      return fixture
    }
    const shown = async (fixture: ComponentFixture<unknown>, picture: string) => until(() => {
      fixture.detectChanges()
      return art(fixture.nativeElement).includes(picture)
    }, `the card to paint ${picture}`)

    for (const [kind, component] of [['bird', BirdCardComponent], ['hummingbird', HummingbirdCardComponent]] as const) {
      it(`of a ${kind} far down the list paints no bird, and paints its plate once the list is scrolled near it`, async () => {
        const bird = plated(kind)
        const fixture = draw(component, bird, 6, true)
        await frames(5)
        fixture.detectChanges()

        // No picture, so nothing for the browser to ask for. What the card says is all there.
        expect(art(fixture.nativeElement)).toBe('')
        expect(fixture.nativeElement.querySelector('.content-wrapper').getAttribute('style') ?? '').not.toContain('url(')
        expect(fixture.nativeElement.textContent).toContain(bird['Common name'])
        // The beak mark of a card that is told to draw one does not wait for the picture.
        fixture.componentRef.setInput('showBeakDirection', true)
        fixture.detectChanges()
        expect(fixture.nativeElement.querySelector('.beak')).not.toBeNull()

        window.scrollTo(0, window.innerHeight * 5.5)
        await shown(fixture, `assets/cards/birds-plates/${bird.id}.webp`)
      })

      it(`of a ${kind} in the list's first screen paints its bird in the turn it is drawn in, without a scroll`, async () => {
        const bird = plated(kind)
        const fixture = draw(component, bird, 0.3, true)

        // No frame and no timer has passed: the first screen's pictures are asked for with the rest of what the page draws.
        await Promise.resolve()
        fixture.detectChanges()
        expect(art(fixture.nativeElement)).toContain(`assets/cards/birds-plates/${bird.id}.webp`)
        expect(window.scrollY).toBe(0)
      })

      // The card of a bird's page, of the puzzle's reveal and of a link's preview picture.
      it(`of a ${kind} that is not the list's paints its bird at once, wherever it stands`, () => {
        const bird = plated(kind)
        const fixture = draw(component, bird, 6, false)

        expect(art(fixture.nativeElement)).toContain(`assets/cards/birds-plates/${bird.id}.webp`)
      })
    }

    it('keeps the silhouette, when it is near, for a bird that has no plate', async () => {
      // The bird without a plate is the spec's own: a bird of the data that has none today can get
      // one tomorrow. It is a whole row of the card data under an id and a name that no card has.
      const birds = initialState.birdCards.filter(isBirdCard)
      const bare: BirdCard = { ...birds[0], id: 900001, 'Common name': 'A bird that no pack has' }
      expect(hasPlate(bare.id)).toBe(false)
      expect(initialState.birdCards.some(other => other.id === bare.id)).toBe(false)
      const fixture = draw(BirdCardComponent, bare, 0.3, true)

      await shown(fixture, `assets/cards/birds/${bare.id}.webp`)
    })

    it('follows a change of the display once it paints, and waits no second time', async () => {
      const bird = plated('bird')
      const fixture = draw(BirdCardComponent, bird, 0.3, true)
      await shown(fixture, `assets/cards/birds-plates/${bird.id}.webp`)

      TestBed.inject(MockStore).setState({ app: { ...initialState, assetPack: 'silhouette' } })
      fixture.detectChanges()
      expect(art(fixture.nativeElement)).toContain(`assets/cards/birds/${bird.id}.webp`)
    })

    it('ends its wait when it is taken out of the list before it was near', async () => {
      const fixture = draw(BirdCardComponent, plated('bird'), 6, true)
      const end = spyOn(fixture.componentInstance as unknown as { endWait: () => void }, 'endWait').and.callThrough()

      fixture.destroy()
      expect(end).toHaveBeenCalledTimes(1)
    })
  })
})
