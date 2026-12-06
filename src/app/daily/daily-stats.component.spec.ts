import { Component, signal, viewChild } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { initialState } from '../store/app.reducer'
import { TranslatePipe } from '../translate.pipe'
import { Stats } from './daily-progress'
import { DailyStatsComponent } from './daily-stats.component'

// The results sheet by itself, opened from a button the way the page opens it. Its question,
// "Clear every result and the streak?", takes the place of the button that asks it and goes again
// with its answers, so each time the focus would be left on the page's body. Where it goes instead
// is the sheet's to see to, and what this holds.
@Component({
  imports: [DailyStatsComponent],
  template: `
    @if (opener()) {
      <button type="button" class="opener" (click)="sheet().open()">Results</button>
    }
    <app-daily-stats [stats]="stats" (cleared)="cleared.set(cleared() + 1)" (openerGone)="gone.set(gone() + 1)" />`,
})
class HostComponent {
  readonly sheet = viewChild.required(DailyStatsComponent)
  readonly stats: Stats = { played: 1, won: 1, streak: 1, best: 1, spread: [1, 0, 0, 0, 0, 0, 0, 0] }
  readonly opener = signal(true)
  readonly cleared = signal(0)
  readonly gone = signal(0)
}

describe('DailyStatsComponent', () => {
  let fixture: ComponentFixture<HostComponent>
  let host: HostComponent
  let element: HTMLElement

  const sheet = () => element.querySelector<HTMLDialogElement>('dialog')
  const button = (name: string) => element.querySelector<HTMLButtonElement>(`button.${name}`)
  const focused = () => document.activeElement === document.body ? 'body' : document.activeElement.className
  /** Presses a button of the page and draws what follows. */
  function press(name: string) {
    button(name).click()
    fixture.detectChanges()
  }
  /** Opens the sheet from the page's button, which has the focus as it does after a key or a click. */
  function open() {
    button('opener').focus()
    press('opener')
  }
  /** The browser tells of a closed sheet when it next draws the page, which is after any key that is already waiting. */
  const told = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)))

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideMockStore({ initialState: { app: initialState } }), TranslatePipe],
    })
    fixture = TestBed.createComponent(HostComponent)
    host = fixture.componentInstance
    element = fixture.nativeElement
    fixture.detectChanges()
  })

  afterEach(() => {
    if (sheet().open)
      sheet().close()
  })

  it('puts the focus on "Keep them" when it asks, in a group named by the question', () => {
    open()
    expect(focused()).toBe('done')
    press('clear')
    expect(focused()).toBe('clear-no')
    const group = button('clear-no').closest('[role=group]')
    expect(document.getElementById(group.getAttribute('aria-labelledby')).textContent).toBe('Clear every result and the streak?')
    expect([...group.querySelectorAll('button')].map(answer => answer.textContent)).toEqual(['Yes, clear', 'Keep them'])
  })

  it('gives the focus back to "Clear my results" after either answer, and is no group once answered', () => {
    open()
    press('clear')
    press('clear-no')
    expect(focused()).toBe('clear')
    expect(host.cleared()).toBe(0)
    expect(element.querySelector('[role=group]')).toBeNull()

    press('clear')
    expect(focused()).toBe('clear-no')
    press('clear-yes')
    expect(focused()).toBe('clear')
    expect(host.cleared()).toBe(1)
    expect(element.querySelector('.note').textContent).toBe('Cleared.')
    expect(element.querySelector('[role=group]')).toBeNull()
  })

  // The question can be left without an answer: Escape, or a click beside the sheet, closes the
  // sheet with the question still in it. The browser gives the focus to a control the sheet holds
  // at the moment it is shown, so nothing is drawn here between the press and the look.
  it('puts a question that was left unanswered away before it is shown again', () => {
    open()
    press('clear')
    sheet().close()
    expect(button('clear-yes')).not.toBeNull()

    button('opener').focus()
    button('opener').click()
    expect(sheet().open).toBeTrue()
    expect([...sheet().querySelectorAll('button')].map(control => control.className)).toEqual(['clear', 'done'])
    expect(focused()).toBe('done')

    fixture.detectChanges()
    expect(focused()).toBe('done')
    expect(element.querySelector('[role=group]')).toBeNull()
  })

  // A second press in the same moment goes to what has the focus. Shown as it was left, that was
  // "Yes, clear", for a question the visitor had not been shown again.
  it('hands a second press in the same moment to "Close", not to an answer of the question it was left with', () => {
    open()
    press('clear')
    sheet().close()

    button('opener').focus()
    button('opener').click();
    (document.activeElement as HTMLElement).click()
    fixture.detectChanges()
    expect(host.cleared()).toBe(0)
    expect(sheet().open).toBeFalse()
    expect(element.querySelector('.note').textContent).toBe('')
  })

  it('leaves the focus to the browser when the button that opened it is still on the page', async () => {
    open()
    press('done')
    await told()
    expect(focused()).toBe('opener')
    expect(host.gone()).toBe(0)
  })

  it('says that its opener is gone when it closes after the opener left the page', async () => {
    open()
    host.opener.set(false)
    fixture.detectChanges()
    sheet().close()
    await told()
    expect(host.gone()).toBe(1)
  })

  // A key pressed right after the sheet closed is handled before the browser tells of the closing.
  // The sheet is then open again, from a button that may yet go.
  it('is not misled by the word of an earlier closing that arrives while it is open again', async () => {
    open()
    sheet().close()
    open()
    await told()
    expect(host.gone()).toBe(0)

    host.opener.set(false)
    fixture.detectChanges()
    sheet().close()
    await told()
    expect(host.gone()).toBe(1)
  })
})
