// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { cloneElement, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { showSetting, Toggle, type ShowSetting, type TipProps, type ToggleOption } from '../src/index.js'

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
