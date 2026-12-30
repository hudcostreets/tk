// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ColorPicker, type ColorPickerProps } from '../src/ColorPicker.js'
import { oklch } from '../src/core.js'
import { GradientEditor, PRESETS, type Presets, type Ramp, type TipProps } from '../src/index.js'

/** What the picker or editor sent, in order: each color or ramp, and gestures' `'start'` and `'end'` */
let events: unknown[]

function Picker({ start, ...props }: Omit<ColorPickerProps, 'value' | 'onChange' | 'onGesture'> & { start: string }) {
  const [value, setValue] = useState(start)
  return (
    <ColorPicker
      value={value}
      onChange={hex => { events.push(hex); setValue(hex) }}
      onGesture={p => { events.push(p) }}
      {...props}
    />
  )
}

function Editor({ start, ...props }: { start: Ramp, swatches?: readonly string[], presets?: Presets }) {
  const [value, setValue] = useState(start)
  return (
    <>
      <GradientEditor value={value} onChange={r => { events.push('change'); setValue(r) }} onGesture={p => { events.push(p) }} {...props} />
      {/* An undo, as far as the editor can tell: a new `value` from outside */}
      <button type="button" onClick={() => setValue(start)}>Outside</button>
    </>
  )
}

const slider = (name: string) => screen.getByRole('slider', { name })
/** Each slider's `aria-valuenow` and `aria-valuetext` */
const readout = () => ['Lightness', 'Chroma', 'Hue'].map(n => [slider(n).getAttribute('aria-valuenow'), slider(n).getAttribute('aria-valuetext')])
const hex = () => screen.getByLabelText('Hex') as HTMLInputElement
const press = (el: HTMLElement, key: string, init: { shiftKey?: boolean, repeat?: number } = {}) => {
  const { repeat = 1, shiftKey = false } = init
  for (let k = 0; k < repeat; k++) fireEvent.keyDown(el, { key, shiftKey, repeat: k > 0 })
  fireEvent.keyUp(el, { key, shiftKey })
}

beforeEach(() => {
  events = []
  // happy-dom lays nothing out: every track is 200px wide, from x = 100
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { left: 100, width: 200, top: 0, height: 20, right: 300, bottom: 20, x: 100, y: 0, toJSON: () => ({}) } as DOMRect
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete (window as { EyeDropper?: unknown }).EyeDropper
})

describe('ColorPicker', () => {
  it('opens on the color without sending anything, its sliders at its OKLCH', () => {
    render(<Picker start="#5b63b0" />)
    expect([events, readout(), hex().value]).toEqual([
      [],
      [['53', '53%'], ['0.12', '0.12'], ['277', '277°']],
      '#5b63b0',
    ])
  })

  it('an arrow key on a slider is one gesture around one change; a held key, with its repeats, is one', () => {
    render(<Picker start="#5b63b0" />)
    press(slider('Lightness'), 'ArrowRight')
    const once = [...events]
    events.length = 0
    press(slider('Lightness'), 'ArrowRight', { repeat: 2 })
    expect([once, events]).toEqual([
      ['start', '#5e66b3', 'end'],
      ['start', '#6069b6', '#636cba', 'end'],
    ])
  })

  it("keeps the keys its sliders use from the page's own shortcuts (jc-taxes pans its map by arrows)", async () => {
    const user = userEvent.setup()
    const reached: string[] = []
    const listen = (e: globalThis.KeyboardEvent) => { reached.push(e.key) }
    window.addEventListener('keydown', listen)
    try {
      render(<Picker start="#5b63b0" />)
      for (const name of ['Lightness', 'Chroma', 'Hue']) {
        act(() => slider(name).focus())
        await user.keyboard('{ArrowRight}{ArrowUp}{ArrowLeft}{ArrowDown}{Shift>}{ArrowRight}{/Shift}{Home}{End}x')
      }
      expect([reached, readout()]).toEqual([
        ['Shift', 'x', 'Shift', 'x', 'Shift', 'x'],
        [['100', '100%'], ['0.33', '0.33'], ['360', '360°']],
      ])
    } finally {
      window.removeEventListener('keydown', listen)
    }
  })

  it('a drag along the hue track is one gesture, its changes at most one a frame, ending where it let go', () => {
    render(<Picker start="#5b63b0" />)
    const hue = slider('Hue')
    fireEvent.pointerDown(hue, { pointerId: 1, clientX: 150 })
    fireEvent.pointerMove(hue, { pointerId: 1, clientX: 200 })
    fireEvent.pointerMove(hue, { pointerId: 1, clientX: 250 })
    fireEvent.pointerUp(hue, { pointerId: 1, clientX: 250 })
    expect([events, hue.getAttribute('aria-valuenow'), document.activeElement === hue]).toEqual([
      ['start', '#5166b1', 'end'],
      '270',
      true,
    ])
  })

  it('a touch sets nothing until it moves sideways or taps: a vertical swipe (cancelled for the scroll) changes nothing', () => {
    render(<Picker start="#5b63b0" />)
    const hue = slider('Hue')
    fireEvent.pointerDown(hue, { pointerId: 1, clientX: 150, pointerType: 'touch' })
    fireEvent.pointerMove(hue, { pointerId: 1, clientX: 151, pointerType: 'touch' })
    fireEvent.pointerCancel(hue, { pointerId: 1, pointerType: 'touch' })
    const swipe = [...events]
    fireEvent.pointerDown(hue, { pointerId: 2, clientX: 152, pointerType: 'touch' })
    fireEvent.pointerUp(hue, { pointerId: 2, clientX: 152, pointerType: 'touch' })
    expect([swipe, events]).toEqual([[], ['start', '#816900', 'end']])
  })

  it('keeps the chroma it was given: a lightness where that\'s out of gamut gets the most there is, and back is the original', () => {
    render(<Picker start="#ff0000" />)
    press(slider('Lightness'), 'ArrowRight', { shiftKey: true })
    const [, up] = events
    press(slider('Lightness'), 'ArrowLeft', { shiftKey: true })
    expect([up, oklch(up as string).map(v => +v.toFixed(2)), slider('Chroma').getAttribute('aria-valuenow'), events.at(-2)]).toEqual([
      '#ff7866',
      [0.73, 0.17, 29.49],
      '0.258',
      '#ff0000',
    ])
  })

  it('at chroma 0, the hue slider keeps its hue, and moves without changing the gray; more chroma brings that hue', () => {
    render(<Picker start="#5b63b0" />)
    press(slider('Chroma'), 'Home')
    const gray = [...events, slider('Hue').getAttribute('aria-valuetext')]
    events.length = 0
    press(slider('Hue'), 'ArrowRight', { shiftKey: true })
    const turned = [...events, slider('Hue').getAttribute('aria-valuetext')]
    events.length = 0
    press(slider('Chroma'), 'ArrowRight', { shiftKey: true })
    expect([gray, turned, events]).toEqual([
      ['start', '#6c6c6c', 'end', '277°'],
      ['start', 'end', '292°'],
      ['start', '#6c6787', 'end'],
    ])
  })

  it('the hex field: #rgb or #rrggbb; anything else is marked invalid and changes nothing, and blur shows the color again', () => {
    render(<Picker start="#5b63b0" />)
    act(() => hex().focus())
    fireEvent.change(hex(), { target: { value: '#F00' } })
    const red = [...events]
    fireEvent.change(hex(), { target: { value: '#f0' } })
    const invalid = [hex().value, hex().getAttribute('aria-invalid')]
    act(() => hex().blur())
    expect([red, invalid, [hex().value, hex().getAttribute('aria-invalid')], events]).toEqual([
      ['start', '#ff0000'],
      ['#f0', 'true'],
      ['#ff0000', null],
      ['start', '#ff0000', 'end'],
    ])
  })

  it('a swatch is one edit; the sliders follow it', async () => {
    render(<Picker start="#5b63b0" swatches={['#00FF00', '#00ff00', '#123456']} />)
    const swatches = within(screen.getByRole('group', { name: 'Swatches' })).getAllByRole('button')
    await userEvent.setup().click(swatches[1]!)
    expect([swatches.map(b => b.getAttribute('aria-label')), events, readout()]).toEqual([
      ['#00ff00', '#123456'],
      ['start', '#123456', 'end'],
      [['31.9', '32%'], ['0.072', '0.072'], ['251.2', '251°']],
    ])
  })

  it('an eyedropper where the browser has one: its pick is one edit', async () => {
    const without = screen.queryByRole('button', { name: 'Pick a color from the screen' })
    cleanup()
    ;(window as { EyeDropper?: unknown }).EyeDropper = class { open = async () => ({ sRGBHex: '#123456' }) }
    render(<Picker start="#5b63b0" />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pick a color from the screen' }))
    expect([without, events]).toEqual([null, ['start', '#123456', 'end']])
  })
})

describe('the editor\'s picker', () => {
  const THREE: Ramp = { stops: [[0, '#000000'], [0.5, '#5b63b0'], [1, '#ffffff']], space: 'rgb' }
  const open = async (i: number) => {
    act(() => within(screen.getByRole('group', { name: 'Color ramp' })).getAllByRole('slider')[i]!.focus())
    fireEvent.click(screen.getByRole('button', { name: /^Stop color/ }))
    return screen.findByRole('group', { name: 'Stop color' })
  }

  it('buttons\' tips open on a mouse\'s hover only (a tap on a phone left them open); a handle\'s value tip opens on touch too', async () => {
    const seen = new Map<string, boolean | undefined>()
    function SpyTip({ content, children, mouseOnly }: TipProps) {
      seen.set(String(content), mouseOnly)
      return <>{children}</>
    }
    ;(window as { EyeDropper?: unknown }).EyeDropper = class { open = async () => ({ sRGBHex: '#123456' }) }
    render(
      <GradientEditor
        value={THREE}
        onChange={() => {}}
        reverse
        initial="viridis"
        undo={{ undo() {}, redo() {}, canUndo: true, canRedo: false }}
        Tip={SpyTip}
      />,
    )
    await open(1)
    expect(Object.fromEntries(seen)).toEqual({
      'Reverse the ramp': true,
      'Add a stop': true,
      'Back to the default': true,
      'Undo (Ctrl+Z)': true,
      'Redo (Ctrl+Shift+Z)': true,
      0: undefined,
      0.5: undefined,
      1: undefined,
      'Pick a color': true,
      'Remove this stop': true,
      'Close the color picker': true,
      'Pick a color from the screen': true,
      '#000000': true,
      '#ffffff': true,
    })
  })

  it('opens from the stop\'s swatch button, changing nothing, and offers the other stops\' colors, then the site\'s', async () => {
    render(<Editor start={THREE} swatches={['#ff0000', '#ffffff']} />)
    const picker = await open(1)
    const button = screen.getByRole('button', { name: /^Stop color/ })
    expect([
      events,
      [button.getAttribute('aria-label'), button.getAttribute('aria-expanded'), button.getAttribute('aria-controls') === picker.id],
      within(picker).getAllByRole('button').map(b => b.getAttribute('aria-label')),
    ]).toEqual([
      [],
      ['Stop color, #5b63b0', 'true', true],
      ['#000000', '#ffffff', '#ff0000'],
    ])
  })

  it('edits the selected stop, as one gesture per slider move', async () => {
    render(<Editor start={THREE} />)
    await open(1)
    press(slider('Lightness'), 'ArrowRight')
    expect([events, screen.getByRole('button', { name: /^Stop color/ }).getAttribute('aria-label')]).toEqual([
      ['start', 'change', 'end'],
      'Stop color, #5e66b3',
    ])
  })

  it('follows a change from outside (an undo), and another stop when it\'s selected', async () => {
    render(<Editor start={THREE} />)
    await open(1)
    press(slider('Lightness'), 'ArrowRight', { shiftKey: true })
    const edited = slider('Lightness').getAttribute('aria-valuenow')
    fireEvent.click(screen.getByRole('button', { name: 'Outside' }))
    const undone = slider('Lightness').getAttribute('aria-valuenow')
    act(() => within(screen.getByRole('group', { name: 'Color ramp' })).getAllByRole('slider')[2]!.focus())
    expect([edited, undone, readout()]).toEqual(['63', '53', [['100', '100%'], ['0', '0'], ['277', '277°']]])
  })

  it('Escape closes it and focuses the swatch button; removing its stop closes it', async () => {
    render(<Editor start={THREE} />)
    const picker = await open(1)
    fireEvent.keyDown(slider('Hue'), { key: 'Escape' })
    const button = screen.getByRole('button', { name: /^Stop color/ })
    const escaped = [picker.isConnected, button.getAttribute('aria-expanded'), document.activeElement === button]
    await open(1)
    fireEvent.click(screen.getByRole('button', { name: 'Remove this stop' }))
    expect([escaped, screen.queryByRole('group', { name: 'Stop color' })]).toEqual([[false, 'false', true], null])
  })

  it('a preset, which clears the selection, closes it: selecting a stop after doesn\'t reopen it', async () => {
    render(<Editor start={THREE} presets={PRESETS} />)
    await open(1)
    fireEvent.change(screen.getByLabelText('Preset'), { target: { value: 'viridis' } })
    const cleared = screen.queryByRole('group', { name: 'Stop color' })
    act(() => within(screen.getByRole('group', { name: 'Color ramp' })).getAllByRole('slider')[2]!.focus())
    expect([cleared, screen.getByRole('button', { name: /^Stop color/ }).getAttribute('aria-expanded'), screen.queryByRole('group', { name: 'Stop color' })]).toEqual([null, 'false', null])
  })
})
