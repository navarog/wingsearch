import { TestBed, ComponentFixture } from '@angular/core/testing'
import { MockStore, provideMockStore } from '@ngrx/store/testing'
import { CardPageSignComponent, COUNTING, LOADING, SAYS_SO_AFTER } from './card-page-sign.component'
import { TranslatePipe } from '../../translate.pipe'

// What the empty sheet of a card's page says while the page waits: the card's name and one line,
// seen only once the wait is half a second long, and told to a screen reader once, at that moment.
// The page puts the sign in while its content is held back (bird-card-detail.component.spec.ts);
// these hold the sign itself, in the test browser, with its real stylesheet.
describe('CardPageSignComponent', () => {
  let fixture: ComponentFixture<CardPageSignComponent>
  let store: MockStore

  const app = (translatedContent = {}) => ({ app: { translatedContent, language: 'en' } })
  const sign = (name = 'Bronzed Cowbird'): HTMLElement => {
    fixture = TestBed.createComponent(CardPageSignComponent)
    fixture.componentRef.setInput('name', name)
    // In the document: a stylesheet's animation runs only for what is drawn.
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
    return fixture.nativeElement
  }
  const seen = (el: HTMLElement) => el.querySelector<HTMLElement>('.sign')
  const status = (el: HTMLElement) => el.querySelector<HTMLElement>('[role="status"]')
  const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()))
  /** The sign's half second has begun to count. */
  const counting = async (el: HTMLElement) => {
    for (let frames = 0; frames < 10 && !el.classList.contains(COUNTING); frames++)
      await frame()
    expect(el.classList.contains(COUNTING)).toBe(true)
  }
  /** The browser says the sign has begun to show. */
  const begins = (el: HTMLElement) => {
    seen(el).dispatchEvent(new AnimationEvent('animationstart', { animationName: 'sign' }))
    fixture.detectChanges()
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [CardPageSignComponent],
      providers: [provideMockStore({ initialState: app() }), TranslatePipe],
    })
    store = TestBed.inject(MockStore)
  })

  afterEach(() => fixture?.nativeElement.remove())

  it('says the card\'s name and "Loading…", for the eye only', () => {
    const el = sign()

    expect(seen(el).querySelector('.sign-name').textContent).toBe('Bronzed Cowbird')
    expect(seen(el).querySelector('.sign-line').textContent).toBe('Loading…')
    expect(LOADING).toBe('Loading…')
    expect(seen(el).getAttribute('aria-hidden')).toBe('true')
  })

  // The wait is the browser's: the delay of an animation, and not a timer of the page's, which a
  // busy page comes to late.
  it('is not seen at first, and waits half a second by the stylesheet\'s clock', async () => {
    const el = sign()
    const style = getComputedStyle(seen(el))

    expect(SAYS_SO_AFTER).toBe(500)
    expect(style.opacity).toBe('0')
    await counting(el)
    expect(style.opacity).toBe('0')
    // The stylesheet's `sign`, under the name Angular gives a component's keyframes.
    expect(style.animationName).toMatch(/(^|_)sign$/)
    expect(style.animationDelay).toBe('0.5s')
    expect(style.animationFillMode).toBe('forwards')
  })

  // A page is put into the document in a frame in which it is not seen: its dialog fades in from
  // the frame after. The stylesheet's clock runs from the frame an element is first given its
  // animation in, so the sign gives itself the animation in its second frame. Counted from its
  // first, the half second was over 0.1 to 0.25 s after the bar was first seen on a slow device,
  // where that unseen frame takes long to draw.
  it('begins to count in its second frame, the first in which its page can be seen', async () => {
    const el = sign()
    const clock = () => seen(el).getAnimations().length

    expect(el.classList.contains(COUNTING)).toBe(false)
    expect(clock()).toBe(0)
    // A frame callback that is asked for now runs after the sign's own of the same frame.
    await frame()
    expect(el.classList.contains(COUNTING)).toBe(false)
    expect(clock()).toBe(0)
    await frame()
    expect(el.classList.contains(COUNTING)).toBe(true)
    expect(clock()).toBe(1)
  })

  it('does not begin to count once it is taken out of the page', async () => {
    const el = sign()
    fixture.destroy()
    await frame()
    await frame()
    await frame()

    expect(el.classList.contains(COUNTING)).toBe(false)
  })

  it('is seen once the half second is over, and stays', async () => {
    const el = sign()
    const begun = performance.now()
    const started = new Promise<number>(done =>
      seen(el).addEventListener('animationstart', () => done(performance.now() - begun), { once: true }))
    const ended = new Promise<void>(done => seen(el).addEventListener('animationend', () => done(), { once: true }))

    expect(await started).toBeGreaterThanOrEqual(SAYS_SO_AFTER - 20)
    expect(el.classList.contains(COUNTING)).toBe(true)
    await ended
    expect(getComputedStyle(seen(el)).opacity).toBe('1')
  })

  it('takes no room and no press: it lies over the page', () => {
    const el = sign()
    const style = getComputedStyle(el)

    expect(style.position).toBe('absolute')
    expect(style.pointerEvents).toBe('none')
  })

  // Not in the icon font or a face of the site's: those are among the files the page waits for.
  it('is set in a font the device has', () => {
    const family = getComputedStyle(seen(sign())).fontFamily

    expect(family).toBe('system-ui, sans-serif')
  })

  describe('for a screen reader', () => {
    it('has a status line from the start, without words: a line that comes with its words is not read', () => {
      const el = sign()

      expect(el.querySelectorAll('[role="status"]').length).toBe(1)
      expect(status(el).textContent).toBe('')
      expect(status(el).contains(seen(el))).toBe(false)
    })

    it('says "Loading…" when the sign begins to show, and not the card\'s name, which the dialog is named by', () => {
      const el = sign()
      begins(el)

      expect(status(el).textContent).toBe('Loading…')
    })

    it('says it once: the line is set once, whatever comes after', () => {
      const el = sign()
      const line = status(el)
      const changes: MutationRecord[] = []
      const watcher = new MutationObserver(records => changes.push(...records))
      watcher.observe(line, { childList: true, characterData: true, subtree: true })

      begins(el)
      begins(el)
      // The visitor's language arrives while the sign is up: the sign's words change where they
      // stand, and the line a screen reader was read is left as it was said.
      store.setState(app({ [LOADING]: { Translated: 'Wird geladen…' } }))
      fixture.detectChanges()
      fixture.componentRef.setInput('name', 'Bronzekuhstärling')
      fixture.detectChanges()
      changes.push(...watcher.takeRecords())
      watcher.disconnect()

      expect(seen(el).querySelector('.sign-line').textContent).toBe('Wird geladen…')
      expect(seen(el).querySelector('.sign-name').textContent).toBe('Bronzekuhstärling')
      expect(status(el).textContent).toBe('Loading…')
      expect(changes.length).toBe(1)
    })

    it('says it in the visitor\'s language when that is here by then', () => {
      store.setState(app({ [LOADING]: { Translated: 'Wird geladen…' } }))
      const el = sign()
      begins(el)

      expect(status(el).textContent).toBe('Wird geladen…')
    })
  })
})
