// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createRef, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnchorTooltip, TitleTooltip, Tooltip, TooltipGroup, pointAt } from '../src/index.js'

// happy-dom's viewport has no size, so Floating UI would shift every tip into its top left corner
beforeEach(() => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1024 })
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 768 })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  Reflect.deleteProperty(document.documentElement, 'clientWidth')
  Reflect.deleteProperty(document.documentElement, 'clientHeight')
})

/** Lay `el` out at `top`, 40px square, 500px from the left (happy-dom does no layout). */
function place(el: Element, top: number) {
  el.getBoundingClientRect = () => ({ x: 500, y: top, left: 500, top, right: 540, bottom: top + 40, width: 40, height: 40, toJSON: () => ({}) })
}

/** Each open tip: its text, then its own `data-*` attributes, sorted. */
function tips(): string[] {
  return screen.queryAllByRole('tooltip').map(tip => {
    const data = [...tip.attributes].map(a => a.name).filter(name => name.startsWith('data-') && !name.startsWith('data-floating-ui'))
    return [tip.textContent, ...data.sort()].join(' ')
  })
}

describe('Tooltip', () => {
  it('opens on hover and closes on leaving, describing its target while open', async () => {
    const user = userEvent.setup()
    render(<Tooltip content="Entries" delay={0}><button>In</button></Tooltip>)
    const button = screen.getByRole('button')
    await user.hover(button)
    const tip = screen.getByRole('tooltip')
    expect([tips(), button.getAttribute('aria-describedby') === tip.id]).toEqual([['Entries'], true])
    await user.unhover(button)
    expect([tips(), button.getAttribute('aria-describedby')]).toEqual([[], null])
  })

  it('opens on keyboard focus, and Escape closes it', async () => {
    const user = userEvent.setup()
    render(<Tooltip content="Entries" delay={0}><button>In</button></Tooltip>)
    await user.tab()
    const open = tips()
    await user.keyboard('{Escape}')
    expect([open, tips()]).toEqual([['Entries'], []])
  })

  it('keeps the child\'s own props, handler and ref', async () => {
    const user = userEvent.setup()
    const ref = createRef<HTMLButtonElement>()
    const clicks: string[] = []
    render(<Tooltip content="Entries" delay={0}><button ref={ref} className="mine" onClick={() => clicks.push('child')}>In</button></Tooltip>)
    const button = screen.getByRole('button')
    place(button, 100)
    await user.hover(button)
    await user.click(button)
    // Positioned against the button: centered above it, 6px up
    await vi.waitFor(() => expect(screen.getByRole('tooltip').style.transform).toBe('translate(520px, 94px)'))
    expect([tips(), clicks, ref.current === button, button.className]).toEqual([['Entries'], ['child'], true, 'mine'])
  })

  it('a function for `content` is called only while the tip is open', async () => {
    const user = userEvent.setup()
    const calls: string[] = []
    render(<Tooltip content={() => { calls.push('A'); return 'Built' }} delay={0}><button>In</button></Tooltip>)
    const idle = [...calls]
    await user.hover(screen.getByRole('button'))
    expect([idle, tips(), [...new Set(calls)]]).toEqual([[], ['Built'], ['A']])
  })

  it('wraps anything but one element in a span', async () => {
    const user = userEvent.setup()
    const { container } = render(<Tooltip content="Explained" delay={0}>plain text</Tooltip>)
    const html = container.innerHTML
    await user.hover(screen.getByText('plain text'))
    expect([html, tips()]).toEqual(['<span class="tk-tip-ref">plain text</span>', ['Explained']])
  })

  it('without content, renders the child alone', async () => {
    const user = userEvent.setup()
    const { container } = render(<Tooltip content={null} delay={0}><button>In</button></Tooltip>)
    await user.hover(screen.getByRole('button'))
    expect([container.innerHTML, tips()]).toEqual(['<button>In</button>', []])
  })

  it('puts `tipProps` on the tip, and `data-interactive` when the pointer may move into it', async () => {
    const user = userEvent.setup()
    render(
      <>
        <Tooltip content="Plain" delay={0} tipProps={{ className: 'mine', style: { color: 'red' }, 'data-keep-pin': '' }}><button>A</button></Tooltip>
        <Tooltip content="Into" delay={0} interactive><button>B</button></Tooltip>
      </>,
    )
    await user.hover(screen.getByRole('button', { name: 'A' }))
    const tip = screen.getByRole('tooltip')
    const plain = [tips(), tip.className, tip.style.color]
    await user.hover(screen.getByRole('button', { name: 'B' }))
    expect([plain, tips()]).toEqual([[['Plain data-keep-pin'], 'tk-tip mine', 'red'], ['Into data-interactive']])
  })

  it('`pinnable`: a click pins it open; Escape or a click elsewhere lets go', async () => {
    const user = userEvent.setup()
    const clicks: string[] = []
    render(
      <>
        <Tooltip content="Details" delay={0} pinnable><button onClick={() => clicks.push('child')}>Row</button></Tooltip>
        <button>Elsewhere</button>
      </>,
    )
    const row = screen.getByRole('button', { name: 'Row' })
    const trace: string[][] = []
    await user.hover(row)
    trace.push(tips())
    await user.click(row)
    await user.unhover(row)
    trace.push(tips())
    await user.keyboard('{Escape}')
    trace.push(tips())
    await user.click(row)
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
    trace.push(tips())
    expect([trace, clicks]).toEqual([
      [
        ['Details data-pinnable'],
        ['Details data-interactive data-pinnable data-pinned'],
        [],
        [],
      ],
      ['child', 'child'],
    ])
  })

  it('`cell`: hovering anywhere in the table cell opens it', async () => {
    const user = userEvent.setup()
    render(
      <table><tbody><tr>
        <td>Ridership <Tooltip content="Per weekday" delay={0} cell>1,234</Tooltip></td>
      </tr></tbody></table>,
    )
    await user.hover(screen.getByRole('cell'))
    expect(tips()).toEqual(['Per weekday'])
  })

  it('draws an arrow when asked', async () => {
    const user = userEvent.setup()
    render(<Tooltip content="Entries" delay={0} arrow><button>In</button></Tooltip>)
    await user.hover(screen.getByRole('button'))
    expect(screen.getByRole('tooltip').querySelector('svg')?.getAttribute('class')).toBe('tk-tip-arrow')
  })

  it('`maxWidth` sets the tip\'s `--tk-tip-max-width`: a number in pixels, or any CSS length', async () => {
    const user = userEvent.setup()
    render(
      <>
        <Tooltip content="A" delay={0} maxWidth={360}><button>a</button></Tooltip>
        <Tooltip content="B" delay={0} maxWidth="20em"><button>b</button></Tooltip>
        <Tooltip content="C" delay={0}><button>c</button></Tooltip>
      </>,
    )
    const widths: string[] = []
    for (const name of ['a', 'b', 'c']) {
      await user.hover(screen.getByRole('button', { name }))
      widths.push(screen.getByRole('tooltip').style.getPropertyValue('--tk-tip-max-width'))
    }
    expect(widths).toEqual(['360px', '20em', ''])
  })

  it('`closeDelay` keeps it open that long after the pointer leaves', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<Tooltip content="Card" delay={0} closeDelay={200}><button>In</button></Tooltip>)
    const button = screen.getByRole('button')
    await user.hover(button)
    await user.unhover(button)
    const left = tips()
    act(() => { vi.advanceTimersByTime(200) })
    expect([left, tips()]).toEqual([['Card'], []])
  })

  describe('a child that drops the tip\'s ref', () => {
    function Plain({ label }: { label: string }) {
      return <button>{label}</button>
    }

    it('warns once, naming the child', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { rerender } = render(<Tooltip content="Floor"><Plain label="≥0" /></Tooltip>)
      rerender(<Tooltip content="Floor"><Plain label="≥1" /></Tooltip>)
      expect(warn.mock.calls).toEqual([[
        "tk-tooltip: <Plain> didn't pass the tip's ref on to a DOM element, so its tip can't open. "
        + 'Pass the ref and props it gets on to a DOM element (React 19: `ref` is a prop), or wrap it in a <span>.',
      ]])
      warn.mockRestore()
    })

    it('says nothing for a DOM element, wrapped content, or no content', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      render(
        <>
          <Tooltip content="A"><button>a</button></Tooltip>
          <Tooltip content="B">text</Tooltip>
          <Tooltip content={null}><Plain label="c" /></Tooltip>
        </>,
      )
      expect(warn.mock.calls).toEqual([])
      warn.mockRestore()
    })
  })
})

describe('TooltipGroup', () => {
  /** Tips open after hovering A, after waiting out the delay, then after moving straight onto B. */
  async function trace(wrap: (children: ReactNode) => ReactNode) {
    // `shouldAdvanceTime`: user-event waits on a real `setTimeout` between steps
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(wrap(
      <>
        <Tooltip content="A" delay={500}><button>a</button></Tooltip>
        <Tooltip content="B" delay={500}><button>b</button></Tooltip>
      </>,
    ))
    const steps: string[][] = []
    await user.hover(screen.getByRole('button', { name: 'a' }))
    steps.push(tips())
    act(() => { vi.advanceTimersByTime(500) })
    steps.push(tips())
    await user.hover(screen.getByRole('button', { name: 'b' }))
    steps.push(tips())
    return steps
  }

  it('a neighbor opens at once while a tip is open', async () => {
    expect(await trace(children => <TooltipGroup delay={500}>{children}</TooltipGroup>)).toEqual([[], ['A'], ['B']])
  })

  it('without the group, each tip waits out its delay', async () => {
    expect(await trace(children => children)).toEqual([[], ['A'], []])
  })
})

describe('AnchorTooltip', () => {
  /** A button at `top`, 40px square, 500px from the left. */
  function anchor(top: number): HTMLElement {
    const el = document.createElement('button')
    document.body.append(el)
    place(el, top)
    return el
  }

  it('follows the anchor it\'s given on each render, not only the first', async () => {
    const [a, b] = [anchor(100), anchor(300)]
    const { rerender } = render(<AnchorTooltip title="Search" anchor={a} />)
    const tip = () => screen.getByRole('tooltip')
    // Placed left of the anchor (6px gap), centered on it
    await vi.waitFor(() => expect(tip().style.transform).toBe('translate(494px, 120px)'))
    rerender(<AnchorTooltip title="Theme" anchor={b} />)
    await vi.waitFor(() => expect([tip().textContent, tip().style.transform]).toEqual(['Theme', 'translate(494px, 320px)']))
  })

  describe('at a point (`pointAt`)', () => {
    const tip = () => screen.getByRole('tooltip')

    it('in viewport pixels', async () => {
      const { rerender } = render(<AnchorTooltip title="9:41" anchor={pointAt(300, 200)} placement="top" />)
      // Above the point (6px gap), centered on it
      await vi.waitFor(() => expect(tip().style.transform).toBe('translate(300px, 194px)'))
      rerender(<AnchorTooltip title="9:42" anchor={pointAt(310, 200)} placement="top" />)
      await vi.waitFor(() => expect(tip().style.transform).toBe('translate(310px, 194px)'))
    })

    it('from an element\'s corner, in pixels', async () => {
      const box = anchor(100)
      render(<AnchorTooltip title="9:41" anchor={pointAt(10, 20, box)} placement="top" />)
      await vi.waitFor(() => expect(tip().style.transform).toBe('translate(510px, 114px)'))
    })

    it('in an SVG element\'s own units, through its screen transform', async () => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      document.body.append(svg)
      // A `viewBox` drawn at twice its size, its origin at (100, 50) in the viewport
      svg.getScreenCTM = () => ({ a: 2, b: 0, c: 0, d: 2, e: 100, f: 50 }) as DOMMatrix
      render(<AnchorTooltip title="9:41" anchor={pointAt(10, 20, svg)} placement="top" />)
      await vi.waitFor(() => expect(tip().style.transform).toBe('translate(120px, 84px)'))
    })
  })
})

describe('TitleTooltip', () => {
  it('takes `title`, as use-kbd\'s `TooltipComponent` passes it', async () => {
    const user = userEvent.setup()
    render(<TitleTooltip title="Show shortcuts" delay={0}><kbd>?</kbd></TitleTooltip>)
    await user.hover(screen.getByText('?'))
    expect(tips()).toEqual(['Show shortcuts'])
  })
})
