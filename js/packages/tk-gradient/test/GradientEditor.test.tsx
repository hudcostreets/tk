// @vitest-environment happy-dom
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GradientEditor, PRESETS, type GradientEditorProps, type Ramp } from '../src/index.js'

const BW: Ramp = { stops: [[0, '#000000'], [1, '#ffffff']], space: 'rgb' }
const THREE: Ramp = { stops: [[0, '#000000'], [0.5, '#ff0000'], [1, '#ffffff']], space: 'rgb' }

/** The ramps the editor hands its `onChange`, in order */
let changes: Ramp[]

function Harness({ start, ...props }: Omit<GradientEditorProps, 'value' | 'onChange'> & { start: Ramp }) {
  const [value, setValue] = useState(start)
  return <GradientEditor value={value} onChange={r => { changes.push(r); setValue(r) }} {...props} />
}

/** Each handle's value and color, from its ARIA attributes, as the editor shows them */
const stops = () => screen.getAllByRole('slider').map(h => [+h.getAttribute('aria-valuenow')!, h.getAttribute('aria-label')!.split(', ')[1]])
const focused = () => document.activeElement?.getAttribute('aria-valuenow')
const bar = () => screen.getByRole('group', { name: 'Color ramp' })

beforeEach(() => {
  changes = []
  // happy-dom lays nothing out: the bar is 200px wide, from x = 100
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { left: 100, width: 200, top: 0, height: 20, right: 300, bottom: 20, x: 100, y: 0, toJSON: () => ({}) } as DOMRect
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('GradientEditor', () => {
  it('shows a handle per stop, where it falls along the bar', () => {
    render(<Harness start={THREE} domain={[0, 1]} scale="sqrt" />)
    expect([stops(), screen.getAllByRole('slider').map(h => h.style.left)]).toEqual([
      [[0, '#000000'], [0.5, '#ff0000'], [1, '#ffffff']],
      ['0%', '70.711%', '100%'],
    ])
  })

  it('drags a handle by pointer, and selects it', () => {
    render(<Harness start={THREE} />)
    const handle = screen.getAllByRole('slider')[1]!
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 200 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 250 })
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 250 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 120 })
    expect([stops(), screen.getAllByRole('slider').map(h => h.hasAttribute('data-selected')), changes.length]).toEqual([
      [[0, '#000000'], [0.75, '#ff0000'], [1, '#ffffff']],
      [false, true, false],
      1,
    ])
  })

  it('keeps dragging the same stop past a neighbor, and focus follows it', () => {
    render(<Harness start={THREE} />)
    const handle = screen.getAllByRole('slider')[0]!
    act(() => handle.focus())
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 100 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 260 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 280 })
    fireEvent.pointerUp(handle, { pointerId: 1 })
    expect([stops(), focused()]).toEqual([[[0.5, '#ff0000'], [0.9, '#000000'], [1, '#ffffff']], '0.9'])
  })

  it('drags the same stop when moves come faster than renders', () => {
    render(<Harness start={THREE} />)
    const handle = screen.getAllByRole('slider')[0]!
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 100 })
    // Two moves before React renders: past the red stop, then on
    act(() => {
      for (const clientX of [220, 240]) handle.dispatchEvent(createEvent.pointerMove(handle, { pointerId: 1, clientX }))
    })
    fireEvent.pointerUp(handle, { pointerId: 1 })
    expect(stops()).toEqual([[0.5, '#ff0000'], [0.7, '#000000'], [1, '#ffffff']])
  })

  it('adds a stop where the bar is clicked, in the color already there, and focuses it', async () => {
    render(<Harness start={BW} />)
    await userEvent.setup().pointer({ target: bar(), coords: { clientX: 150 }, keys: '[MouseLeft]' })
    expect([stops(), focused(), (screen.getByLabelText('Stop color') as HTMLInputElement).value]).toEqual([
      [[0, '#000000'], [0.25, '#404040'], [1, '#ffffff']],
      '0.25',
      '#404040',
    ])
  })

  it('adds no stop on a click on a handle', async () => {
    render(<Harness start={BW} />)
    await userEvent.setup().click(screen.getAllByRole('slider')[0]!)
    expect([stops(), changes]).toEqual([[[0, '#000000'], [1, '#ffffff']], []])
  })

  it('"+" adds a stop in the middle of the widest gap', async () => {
    // Halfway from red to white, 127.5 rounds down: (0.6 - 0.2) / 0.8 is a hair under ½ in floats
    render(<Harness start={{ stops: [[0, '#000000'], [0.2, '#ff0000'], [1, '#ffffff']], space: 'rgb' }} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add a stop' }))
    expect([stops(), focused()]).toEqual([[[0, '#000000'], [0.2, '#ff0000'], [0.6, '#ff7f7f'], [1, '#ffffff']], '0.6'])
  })

  it('moves a focused stop by keys, past a neighbor, and focus follows it', async () => {
    const user = userEvent.setup()
    render(<Harness start={{ stops: [[0, '#000000'], [0.5, '#ff0000'], [0.55, '#00ff00'], [1, '#ffffff']], space: 'rgb' }} />)
    await user.click(screen.getAllByRole('slider')[1]!)
    await user.keyboard('{ArrowRight}')
    const once = [stops(), focused()]
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}')
    const twice = [stops(), focused()]
    await user.keyboard('{End}')
    expect([once, twice, [stops(), focused()]]).toEqual([
      [[[0, '#000000'], [0.51, '#ff0000'], [0.55, '#00ff00'], [1, '#ffffff']], '0.51'],
      [[[0, '#000000'], [0.55, '#00ff00'], [0.61, '#ff0000'], [1, '#ffffff']], '0.61'],
      [[[0, '#000000'], [0.55, '#00ff00'], [1, '#ff0000'], [1, '#ffffff']], '1'],
    ])
  })

  it('moves a stop at least a step per key, where 1% of the bar is less', async () => {
    const user = userEvent.setup()
    render(<Harness start="greys" domain={[2011, 2026]} step={1} />)
    await user.click(screen.getAllByRole('slider')[0]!)
    await user.keyboard('{ArrowRight}{ArrowRight}')
    const right = stops().map(([v]) => v)
    await user.keyboard('{ArrowLeft}')
    expect([right, stops().map(([v]) => v)]).toEqual([[2013, 2026], [2012, 2026]])
  })

  it("keeps the keys a handle uses from the page's own shortcuts (jc-taxes pans its map by arrows)", async () => {
    const user = userEvent.setup()
    const reached: string[] = []
    const listen = (e: globalThis.KeyboardEvent) => { reached.push(e.key) }
    window.addEventListener('keydown', listen)
    try {
      render(<Harness start={{ stops: [[0, '#000000'], [0.3, '#ff0000'], [0.6, '#00ff00'], [1, '#ffffff']] }} />)
      await user.click(screen.getAllByRole('slider')[1]!)
      await user.keyboard('{ArrowRight}{ArrowUp}{ArrowLeft}{ArrowDown}{Shift>}{ArrowRight}{/Shift}{Home}{End}{Delete}{Backspace}x')
      expect([stops().length, reached]).toEqual([2, ['Shift', 'x']])
    } finally {
      window.removeEventListener('keydown', listen)
    }
  })

  it('Delete removes the focused stop and focuses the next; never below 2 stops', async () => {
    const user = userEvent.setup()
    render(<Harness start={THREE} />)
    await user.click(screen.getAllByRole('slider')[1]!)
    await user.keyboard('{Delete}')
    const once = [stops(), focused()]
    await user.keyboard('{Backspace}')
    expect([once, [stops(), focused()], (screen.getByRole('button', { name: 'Remove this stop' }) as HTMLButtonElement).disabled]).toEqual([
      [[[0, '#000000'], [1, '#ffffff']], '1'],
      [[[0, '#000000'], [1, '#ffffff']], '1'],
      true,
    ])
  })

  it('edits the selected stop\'s color and value, keeping focus as it passes a neighbor', async () => {
    const user = userEvent.setup()
    render(<Harness start={{ stops: [[0, '#000000'], [50, '#ff0000'], [60, '#00ff00'], [100, '#ffffff']], space: 'rgb' }} domain={[0, 100]} format={v => `$${v}`} />)
    await user.click(screen.getAllByRole('slider')[1]!)
    fireEvent.input(screen.getByLabelText('Stop color'), { target: { value: '#0000ff' } })
    // Cleared, then typed: what a browser's input events carry
    const value = screen.getByLabelText('Stop value')
    act(() => value.focus())
    for (const typed of ['', '7', '70']) fireEvent.change(value, { target: { value: typed } })
    expect([stops(), value.isConnected && document.activeElement === value, document.querySelector('.tk-gr-stop-value')!.textContent]).toEqual([
      [[0, '#000000'], [60, '#00ff00'], [70, '#0000ff'], [100, '#ffffff']],
      true,
      '$70',
    ])
  })

  it('picks presets, reverses a preset by name and a gradient by its stops', async () => {
    const user = userEvent.setup()
    render(<Harness start="inferno_r" presets={PRESETS} reverse />)
    const select = screen.getByLabelText('Preset') as HTMLSelectElement
    const shown = [select.value, [...select.options].map(o => o.value)]
    await user.click(screen.getByRole('button', { name: 'Reverse' }))
    await user.selectOptions(select, 'greys')
    await user.click(screen.getByRole('button', { name: 'Reverse' }))
    await user.click(screen.getAllByRole('slider')[0]!)
    await user.keyboard('{ArrowRight}')
    await user.click(screen.getByRole('button', { name: 'Reverse' }))
    expect([shown, changes, select.value]).toEqual([
      ['inferno', ['viridis', 'inferno', 'magma', 'cividis', 'greys']],
      [
        'inferno', 'greys', 'greys_r',
        { stops: [[0.01, '#ffffff'], [1, '#000000']] },
        { stops: [[0, '#000000'], [0.99, '#ffffff']] },
      ],
      '',
    ])
  })

  it('keeps the selected stop selected through a reverse, and selects none after picking a preset', async () => {
    const user = userEvent.setup()
    render(<Harness start="viridis" presets={PRESETS} reverse />)
    const selected = () => screen.getAllByRole('slider').flatMap((h, i) => h.hasAttribute('data-selected') ? [i] : [])
    await user.click(screen.getAllByRole('slider')[1]!)
    const before = selected()
    await user.click(screen.getByRole('button', { name: 'Reverse' }))
    const after = selected()
    await user.selectOptions(screen.getByLabelText('Preset'), 'magma')
    expect([before, after, selected()]).toEqual([[1], [9], []])
  })

  it('switches the space, and the scale through `onScale`', async () => {
    const user = userEvent.setup()
    const scales: string[] = []
    render(<Harness start={BW} spaces onScale={s => scales.push(s)} />)
    await user.selectOptions(screen.getByLabelText('Mix in'), 'oklch')
    await user.selectOptions(screen.getByLabelText('Scale'), 'log')
    expect([changes, scales]).toEqual([[{ stops: [[0, '#000000'], [1, '#ffffff']], space: 'oklch' }], ['log']])
  })

  it('shows a reset only while the ramp differs from the default', async () => {
    const user = userEvent.setup()
    render(<Harness start="viridis" initial="viridis" />)
    const before = screen.queryByRole('button', { name: 'Reset' })
    await user.click(screen.getByRole('button', { name: 'Add a stop' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    expect([before, changes.at(-1), screen.queryByRole('button', { name: 'Reset' })]).toEqual([null, 'viridis', null])
  })

  it('warns once per run of marks under the same floor, in a row of its own; end marks\' labels run inward', () => {
    const years = Array.from({ length: 16 }, (_, i) => 2011 + i)
    render(
      <Harness
        start="greys"
        domain={[2011, 2026]}
        format={String}
        marks={years.map(y => ({ value: y, label: y % 5 === 1 ? String(y) : '' }))}
        floor={[{ name: 'the background', color: '#111', ratio: 3 }, { name: 'the mean line', color: '#eee', ratio: 2.5 }]}
      />,
    )
    const marks = [...document.querySelectorAll('.tk-gr-mark')]
    const runs = [...document.querySelectorAll('.tk-gr-warn-run')] as HTMLElement[]
    expect([
      marks.filter(m => m.textContent).map(m => [m.textContent, m.getAttribute('data-end')]),
      marks.flatMap((m, i) => m.hasAttribute('data-low-contrast') ? [years[i]] : []),
      runs.map(r => [r.style.left, r.style.width, r.getAttribute('data-end'), r.querySelector('.tk-gr-warn')!.getAttribute('title')]),
    ]).toEqual([
      [['2011', 'start'], ['2016', null], ['2021', null], ['2026', 'end']],
      [2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2022, 2023, 2024, 2025, 2026],
      [
        ['0%', '46.667%', null, '2011–2018 are under 3:1 against the background (#111111): 1.04:1 at worst, 2014 (#161616)'],
        ['73.333%', '26.667%', null, '2022–2026 are under 2.5:1 against the mean line (#eeeeee): 1.04:1 at worst, 2025 (#e9e9e9)'],
      ],
    ])
  })

  it('warns on a lone mark at an end, inward, and on stops when there are no marks', () => {
    render(<Harness start="greys" domain={[2011, 2026]} format={String} floor={[{ name: 'the background', color: '#111', ratio: 3 }]} />)
    const runs = [...document.querySelectorAll('.tk-gr-warn-run')] as HTMLElement[]
    expect([
      document.querySelectorAll('.tk-gr-mark').length,
      runs.map(r => [r.style.left, r.style.width, r.getAttribute('data-end'), r.querySelector('.tk-gr-warn')!.getAttribute('title')]),
    ]).toEqual([0, [['0%', '0%', 'start', '2011 (#000000) is 1.11:1 against the background (#111111), under 3:1']]])
  })

  it('puts tips in a `Tip`, and no `title`s', () => {
    const Tip = ({ content, children }: { content: ReactNode, children: ReactNode }) => <span data-tip={String(content)}>{children}</span>
    render(<Harness start={THREE} Tip={Tip} reverse />)
    expect([
      [...document.querySelectorAll('[data-tip]')].map(t => t.getAttribute('data-tip')),
      document.querySelectorAll('[title]').length,
    ]).toEqual([['Reverse the ramp', 'Add a stop', '0', '0.5', '1'], 0])
  })

  it('follows the theme of a themed preset', () => {
    const presets = { shades: { dark: { stops: [[0, '#5b63b0'], [1, '#8189d6']] as const }, light: { stops: [[0, '#8189d6'], [1, '#5b63b0']] as const } } }
    const { rerender } = render(<GradientEditor value="shades" onChange={() => {}} presets={presets} />)
    const dark = stops()
    act(() => rerender(<GradientEditor value="shades" onChange={() => {}} presets={presets} dark={false} />))
    expect([dark, stops()]).toEqual([[[0, '#5b63b0'], [1, '#8189d6']], [[0, '#8189d6'], [1, '#5b63b0']]])
  })
})
