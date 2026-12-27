// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { cloneElement, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { showSetting, Toggle, ToggleButton, type ShowSetting, type TipProps, type ToggleOption } from '../src/index.js'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear()
})

type Mode = 'lines' | 'stack' | 'pct' | 'off'
const OPTIONS: ToggleOption<Mode>[] = [
  { value: 'lines', label: 'Lines', icon: <b>L</b> },
  { value: 'stack', label: 'Stacked', icon: <b>S</b>, tip: 'Stacked bars' },
  { value: 'pct', label: '%', tip: 'Percent' },
  { value: 'off', label: 'Off', icon: <b>O</b>, tip: 'No labels: lines have none', disabled: true },
]

/** Marks the option with its tip, as a tooltip would wrap it. */
const MarkTip = ({ content, children }: TipProps) => cloneElement(children as ReactElement<{ 'data-tip': unknown }>, { 'data-tip': content })

/** Each option: its name for screen readers, what it shows, whether it's on or disabled, and its tip (from `Tip`, or
 *  its `title`). */
function shown(): string[] {
  return [...document.querySelectorAll<HTMLLabelElement>('.tk-tg-option')].map(label => {
    const input = label.querySelector('input')!
    const icon = label.querySelector('.tk-tg-icon')
    const name = label.querySelector('.tk-tg-sr')?.textContent ?? label.textContent
    const tip = label.dataset.tip ?? label.title
    return [
      `${name}:`,
      icon ? `icon ${icon.textContent}` : 'text',
      input.checked && 'on',
      input.getAttribute('aria-disabled') === 'true' && 'disabled',
      tip && `tip "${tip}"`,
    ].filter(Boolean).join(' ')
  })
}

describe('Toggle', () => {
  it('shows icons, naming each option for screen readers and in its tip, and text where an option has no icon', () => {
    render(<Toggle legend="Mode" options={OPTIONS} value="stack" onChange={() => {}} Tip={MarkTip} />)
    expect(shown()).toEqual([
      'Lines: icon L tip "Lines"',
      'Stacked: icon S on tip "Stacked bars"',
      '%: text tip "Percent"',
      'Off: icon O disabled tip "No labels: lines have none"',
    ])
    expect(screen.getByRole('radio', { name: 'Stacked' })).toBe(screen.getAllByRole('radio')[1])
  })

  it('shows text, with tips only where an option has its own', () => {
    render(<Toggle legend="Mode" options={OPTIONS} value="stack" onChange={() => {}} Tip={MarkTip} show="text" />)
    expect(shown()).toEqual([
      'Lines: text',
      'Stacked: text on tip "Stacked bars"',
      '%: text tip "Percent"',
      'Off: text disabled tip "No labels: lines have none"',
    ])
  })

  it('puts tips that are strings in `title` without a `Tip`, and leaves out others', () => {
    const options: ToggleOption<Mode>[] = [
      { value: 'lines', label: 'Lines', icon: <b>L</b> },
      { value: 'stack', label: 'Stacked', tip: <i>Stacked bars</i> },
    ]
    render(<Toggle aria-label="Mode" options={options} value="lines" onChange={() => {}} />)
    expect(shown()).toEqual(['Lines: icon L on tip "Lines"', 'Stacked: text'])
  })

  it('picks an option on a click, but not a disabled one or the one already on', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Toggle legend="Mode" options={OPTIONS} value="stack" onChange={onChange} show="text" />)
    await user.click(screen.getByText('Off'))
    await user.click(screen.getByText('Stacked'))
    await user.click(screen.getByText('Lines'))
    expect(onChange.mock.calls).toEqual([['lines']])
  })

  it('lets arrow keys reach a disabled option, without picking it', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Toggle legend="Mode" options={OPTIONS} value="pct" onChange={onChange} show="text" />)
    await user.tab()
    await user.keyboard('{ArrowRight}')
    const focused = document.activeElement as HTMLInputElement
    expect([focused.value, focused.disabled, onChange.mock.calls, shown()]).toEqual([
      'off',
      false,
      [],
      ['Lines: text', 'Stacked: text tip "Stacked bars"', '%: text on tip "Percent"', 'Off: text disabled tip "No labels: lines have none"'],
    ])
  })

  it('is a group named by its legend or `aria-label`, its radios sharing a name of their own', () => {
    const { container } = render(<>
      <Toggle legend="Mode" options={OPTIONS} value="stack" onChange={() => {}} className="mine" />
      <Toggle aria-label="Mode, again" options={OPTIONS} value="lines" onChange={() => {}} look="dots" />
    </>)
    const groups = [screen.getByRole('group', { name: 'Mode' }), screen.getByRole('group', { name: 'Mode, again' })]
    const names = groups.map(g => [...new Set([...g.querySelectorAll('input')].map(i => i.name))])
    expect([
      groups.map(g => [g.className, g.dataset.look]),
      names.map(n => n.length),
      names[0]![0] === names[1]![0],
      [...container.querySelectorAll('legend')].map(l => l.textContent),
    ]).toEqual([
      [['tk-tg mine', 'buttons'], ['tk-tg', 'dots']],
      [1, 1],
      false,
      ['Mode'],
    ])
  })

  it('uses `name` for its radios when given', () => {
    render(<Toggle aria-label="Mode" name="mode" options={OPTIONS} value="stack" onChange={() => {}} />)
    expect(screen.getAllByRole('radio').map(r => (r as HTMLInputElement).name)).toEqual(['mode', 'mode', 'mode', 'mode'])
  })

  it('leaves none on for `null` or a value no option has; a click then picks one', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(<Toggle legend="Mode" options={OPTIONS} value={null} onChange={onChange} show="text" />)
    const none = shown()
    rerender(<Toggle legend="Mode" options={OPTIONS} value={'custom' as Mode} onChange={onChange} show="text" />)
    const unknown = shown()
    await user.click(screen.getByText('Stacked'))
    expect([none, unknown, onChange.mock.calls]).toEqual([
      ['Lines: text', 'Stacked: text tip "Stacked bars"', '%: text tip "Percent"', 'Off: text disabled tip "No labels: lines have none"'],
      ['Lines: text', 'Stacked: text tip "Stacked bars"', '%: text tip "Percent"', 'Off: text disabled tip "No labels: lines have none"'],
      [['stack']],
    ])
  })

  it('gives each option `data-value`, and its own `className`', () => {
    const options: ToggleOption<'a' | 'b'>[] = [{ value: 'a', label: 'A', className: 'current' }, { value: 'b', label: 'B' }]
    render(<Toggle aria-label="Span" options={options} value="a" onChange={() => {}} look="pills" />)
    const labels = [...document.querySelectorAll<HTMLLabelElement>('.tk-tg-option')]
    expect([screen.getByRole('group').dataset.look, labels.map(l => [l.className, l.dataset.value])]).toEqual([
      'pills',
      [['tk-tg-option current', 'a'], ['tk-tg-option', 'b']],
    ])
  })
})

describe('tips for screen readers', () => {
  /** A tip that describes its child while it's open, as a tooltip does (tk-tooltip's, through Floating UI's `useRole`) */
  const DescribeTip = ({ content, children }: TipProps) => {
    const id = `tip-${(children.props as { 'data-value'?: string })['data-value']}`
    return <>
      {cloneElement(children as ReactElement<{ 'aria-describedby': string }>, { 'aria-describedby': id })}
      <span id={id} role="tooltip">{content}</span>
    </>
  }

  it("describe the option's radio, not its label, so a screen reader reads a tip (and a disabled option's reason)", () => {
    render(<Toggle legend="Labels" options={OPTIONS} value="lines" onChange={() => {}} Tip={DescribeTip} />)
    const described = [...document.querySelectorAll<HTMLLabelElement>('.tk-tg-option')].map(label => [
      label.querySelector('input')!.getAttribute('aria-describedby'),
      label.getAttribute('aria-describedby'),
    ])
    expect([described, screen.getByRole('radio', { name: 'Off' }).getAttribute('aria-describedby')]).toEqual([
      [['tip-lines', null], ['tip-stack', null], ['tip-pct', null], ['tip-off', null]],
      'tip-off',
    ])
  })
})

describe('ToggleButton', () => {
  /** The button: its name for screen readers, what it shows, whether it's pressed or disabled, and its tip. */
  function button(): string {
    const b = screen.getByRole('button')
    const icon = b.querySelector('.tk-tg-icon')
    const name = b.querySelector('.tk-tg-sr')?.textContent ?? b.textContent
    const tip = b.dataset.tip ?? b.title
    return [
      `${name}:`,
      icon ? `icon ${icon.textContent}` : 'text',
      b.getAttribute('aria-pressed') === 'true' ? 'pressed' : 'not pressed',
      b.getAttribute('aria-disabled') === 'true' && 'disabled',
      tip && `tip "${tip}"`,
    ].filter(Boolean).join(' ')
  }

  it('toggles on a click, saying whether it is pressed', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(<ToggleButton label="Notes" pressed={false} onChange={onChange} />)
    const off = button()
    await user.click(screen.getByRole('button'))
    rerender(<ToggleButton label="Notes" pressed onChange={onChange} />)
    await user.click(screen.getByRole('button'))
    expect([off, button(), onChange.mock.calls]).toEqual(['Notes: text not pressed', 'Notes: text pressed', [[true], [false]]])
  })

  it('shows its icon, named for screen readers and in its tip; or text', () => {
    const { rerender } = render(<ToggleButton label="Play" icon={<b>▶</b>} pressed={false} onChange={() => {}} Tip={MarkTip} />)
    const icon = button()
    rerender(<ToggleButton label="Play" icon={<b>▶</b>} show="text" pressed={false} onChange={() => {}} Tip={MarkTip} />)
    expect([icon, button()]).toEqual(['Play: icon ▶ not pressed tip "Play"', 'Play: text not pressed'])
  })

  it('when disabled, takes focus and shows its tip, but a click or Enter does nothing', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<ToggleButton label="Annotations" tip="None in this range" disabled pressed={false} onChange={onChange} />)
    await user.tab()
    const focused = document.activeElement === screen.getByRole('button')
    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button'))
    expect([focused, button(), onChange.mock.calls]).toEqual([
      true,
      'Annotations: text not pressed disabled tip "None in this range"',
      [],
    ])
  })

  it("runs its own `onClick` first, which can cancel the change", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const clicks: string[] = []
    render(<ToggleButton label="Notes" pressed={false} onChange={onChange} onClick={e => { clicks.push('own'); e.preventDefault() }} className="mine" />)
    await user.click(screen.getByRole('button'))
    expect([clicks, onChange.mock.calls, screen.getByRole('button').className]).toEqual([['own'], [], 'tk-tg-button mine'])
  })
})

describe('showSetting', () => {
  it('starts at its fallback, and keeps what is set in `localStorage`', () => {
    const show = showSetting('test:a')
    const seen: string[] = []
    show.subscribe(() => seen.push(show.get()))
    show.set('text')
    show.toggle()
    show.toggle()
    expect([seen, window.localStorage.getItem('test:a'), showSetting('test:a').get(), showSetting('test:b', 'text').get()])
      .toEqual([['text', 'icons', 'text'], 'text', 'text', 'text'])
  })

  it('ignores values it does not know', () => {
    window.localStorage.setItem('test:junk', 'both')
    expect(showSetting('test:junk').get()).toBe('icons')
  })

  it("follows other tabs' changes, and other copies' in this one", () => {
    const show = showSetting('test:c')
    const copy = showSetting('test:c')
    const seen: string[] = []
    show.subscribe(() => seen.push(show.get()))
    window.dispatchEvent(new window.StorageEvent('storage', { key: 'test:c', newValue: 'text' }))
    window.dispatchEvent(new window.StorageEvent('storage', { key: 'test:other', newValue: 'icons' }))
    copy.set('icons')
    copy.set('text')
    window.localStorage.clear()
    window.dispatchEvent(new window.StorageEvent('storage', { key: null }))
    expect(seen).toEqual(['text', 'icons', 'text', 'icons'])
  })

  it('works in this tab when `localStorage` is blocked', () => {
    const storage = window.localStorage
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError') })
    const show = showSetting('test:d')
    const seen: string[] = []
    show.subscribe(() => seen.push(show.get()))
    show.set('text')
    expect([seen, storage.getItem('test:d')]).toEqual([['text'], null])
  })

  it('re-renders toggles through `useShow`', () => {
    const show: ShowSetting = showSetting('test:e')
    function Site() {
      return <Toggle aria-label="Mode" options={OPTIONS.slice(0, 2)} value="lines" onChange={() => {}} show={show.useShow()} />
    }
    render(<Site />)
    const before = shown()
    act(() => show.toggle())
    expect([before, shown()]).toEqual([
      ['Lines: icon L on tip "Lines"', 'Stacked: icon S tip "Stacked bars"'],
      ['Lines: text on', 'Stacked: text tip "Stacked bars"'],
    ])
  })
})
