// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HoverCard, TooltipGroup } from '../src/index.js'

// happy-dom's viewport has no size, so Floating UI would shift every card into its top left corner
beforeEach(() => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1024 })
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 768 })
  // `shouldAdvanceTime`: user-event waits on a real `setTimeout` between steps. Real time then moves the clock too, a
  // few milliseconds a step, so a delay is checked with room to spare
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  Reflect.deleteProperty(document.documentElement, 'clientWidth')
  Reflect.deleteProperty(document.documentElement, 'clientHeight')
})

/** `user-event` on the fake clock. */
const setup = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

/** Each open card's text. */
function cards(): string[] {
  return screen.queryAllByRole('dialog').map(card => card.textContent ?? '')
}

describe('HoverCard', () => {
  it('opens once the pointer rests its delay, as a dialog the link says it has', async () => {
    const user = setup()
    render(<HoverCard content="Ada Lovelace, Senator"><a href="#ada">Ada</a></HoverCard>)
    const link = screen.getByRole('link')
    await user.hover(link)
    const before = cards()
    wait(300)
    const almost = cards()
    wait(100)
    const card = screen.getByRole('dialog')
    expect([before, almost, cards(), card.className, link.getAttribute('aria-haspopup'), link.getAttribute('aria-expanded')])
      .toEqual([[], [], ['Ada Lovelace, Senator'], 'tk-card', 'dialog', 'true'])
  })

  it('a function is called only while the card is open, as a component of its own', async () => {
    const user = setup()
    const built: string[] = []
    function Card({ name }: { name: string }) {
      // A hook, as a query would be: called inline, it would break the hooks of the card around it
      const [text] = useState(`${name}'s card`)
      built.push(name)
      return text
    }
    render(
      <>
        <HoverCard content={() => <Card name="Ada" />} delay={0}><a href="#ada">Ada</a></HoverCard>
        <HoverCard content={() => <Card name="Bo" />} delay={0}><a href="#bo">Bo</a></HoverCard>
      </>,
    )
    const idle = [...built]
    await user.hover(screen.getByRole('link', { name: 'Ada' }))
    expect([idle, cards(), [...new Set(built)]]).toEqual([[], ["Ada's card"], ['Ada']])
  })

  it('`onIntent` is called as the pointer enters, before the card opens', async () => {
    const user = setup()
    const intents: string[] = []
    render(<HoverCard content="Card" onIntent={() => intents.push('Ada')}><a href="#ada">Ada</a></HoverCard>)
    await user.hover(screen.getByRole('link'))
    const entered = [[...intents], cards()]
    wait(400)
    expect([entered, [intents, cards()]]).toEqual([[['Ada'], []], [['Ada'], ['Card']]])
  })

  it('keyboard focus opens it after the delay; Tab moves into it; Escape closes it and goes back to the link', async () => {
    const user = setup()
    const intents: string[] = []
    render(
      <>
        <HoverCard content={<a href="#bio">Biography</a>} onIntent={() => intents.push('Ada')}><a href="#ada">Ada</a></HoverCard>
        <button>After</button>
      </>,
    )
    const focused = () => document.activeElement?.textContent
    const trace: unknown[] = []
    await user.tab()
    trace.push([focused(), cards(), [...intents]])
    wait(400)
    trace.push([focused(), cards()])
    await user.tab()
    trace.push([focused(), cards()])
    await user.keyboard('{Escape}')
    wait(1000)
    trace.push([focused(), cards()])
    expect(trace).toEqual([
      ['Ada', [], ['Ada']],
      ['Ada', ['Biography']],
      ['Biography', ['Biography']],
      ['Ada', []],
    ])
  })

  it('a tap goes where the link goes, and opens no card', async () => {
    // As a browser says after a tap. (happy-dom says any focus is visible, which would be the keyboard's.)
    const matches = Element.prototype.matches
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === ':focus-visible' ? false : matches.call(this, selector)
    })
    const user = setup()
    const intents: string[] = []
    const clicks: string[] = []
    render(
      <HoverCard content="Card" onIntent={() => intents.push('Ada')}>
        <a href="#ada" onClick={() => clicks.push('Ada')}>Ada</a>
      </HoverCard>,
    )
    await user.pointer({ keys: '[TouchA]', target: screen.getByRole('link') })
    wait(1000)
    expect([clicks, intents, cards()]).toEqual([['Ada'], [], []])
  })

  it('`width` sets the card\'s `--tk-card-width`, and `cardProps` go on it', async () => {
    const user = setup()
    render(
      <HoverCard content="Card" delay={0} width={320} cardProps={{ className: 'person', 'aria-label': 'Ada' }}>
        <a href="#ada">Ada</a>
      </HoverCard>,
    )
    await user.hover(screen.getByRole('link'))
    const card = screen.getByRole('dialog', { name: 'Ada' })
    expect([card.className, card.style.getPropertyValue('--tk-card-width')]).toEqual(['tk-card person', '320px'])
  })

  it('in a `TooltipGroup`, a card waits its own delay, not the group\'s; then its neighbor opens at once', async () => {
    const user = setup()
    render(
      <TooltipGroup>
        <HoverCard content="A"><a href="#a">a</a></HoverCard>
        <HoverCard content="B"><a href="#b">b</a></HoverCard>
      </TooltipGroup>,
    )
    const steps: string[][] = []
    await user.hover(screen.getByRole('link', { name: 'a' }))
    // The group's own delay, for tips
    wait(80)
    steps.push(cards())
    wait(320)
    steps.push(cards())
    await user.hover(screen.getByRole('link', { name: 'b' }))
    steps.push(cards())
    expect(steps).toEqual([[], ['A'], ['B']])
  })

  it('without content, renders the child alone', async () => {
    const user = setup()
    const { container } = render(<HoverCard content={null} delay={0}><a href="#ada">Ada</a></HoverCard>)
    await user.hover(screen.getByRole('link'))
    expect([container.innerHTML, cards()]).toEqual(['<a href="#ada">Ada</a>', []])
  })
})
