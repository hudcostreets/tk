// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { Profiler, useRef, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EasePicker, Timeline, type Clock, type Key, type TimelineProps } from '../src/index.js'

/** A clock tests drive by hand, logging `pause` and `play` */
class FakeClock implements Clock {
  currentTime = 0
  paused = true
  log: string[] = []
  pause() { this.paused = true; this.log.push('pause') }
  play() { this.paused = false; this.log.push('play') }
}

let clock: FakeClock
/** The trims `onTrim` got, in order */
let trims: [number, number][]

/** A timeline over 10s, trimmed to `start`–`end` (or not, without them) */
function Harness({ start, end, ...props }: Omit<TimelineProps, 'clock' | 'duration'>) {
  const ref = useRef<Clock>(clock)
  const [range, setRange] = useState(start === undefined || end === undefined ? undefined : { start, end })
  return (
    <Timeline
      clock={ref}
      duration={10}
      {...range ? { ...range, onTrim: (s: number, e: number) => { trims.push([s, e]); setRange({ start: s, end: e }) } } : {}}
      {...props}
    />
  )
}

const track = () => screen.getByRole('group', { name: 'Timeline' })
const frame = () => act(() => new Promise<void>(r => requestAnimationFrame(() => r())))

beforeEach(() => {
  clock = new FakeClock()
  trims = []
  // happy-dom lays nothing out: the track is 200px wide, from x = 100, so a second is 20px
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return { left: 100, width: 200, top: 0, height: 48, right: 300, bottom: 48, x: 100, y: 0, toJSON: () => ({}) } as DOMRect
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Timeline', () => {
  it('a press on the track pauses and seeks, a drag scrubs, and release resumes what was playing', () => {
    render(<Harness />)
    clock.play()
    fireEvent.pointerDown(track(), { pointerId: 1, clientX: 150 })
    const pressed = [clock.currentTime, clock.paused]
    fireEvent.pointerMove(track(), { pointerId: 1, clientX: 200 })
    fireEvent.pointerUp(track(), { pointerId: 1, clientX: 200 })
    // Past the end clamps
    fireEvent.pointerDown(track(), { pointerId: 1, clientX: 400 })
    fireEvent.pointerUp(track(), { pointerId: 1, clientX: 400 })
    expect([pressed, clock.currentTime, clock.log]).toEqual([[2.5, true], 10, ['play', 'pause', 'play', 'pause', 'play']])
  })

  it('leaves a paused clock paused on release', () => {
    render(<Harness />)
    fireEvent.pointerDown(track(), { pointerId: 1, clientX: 150 })
    fireEvent.pointerUp(track(), { pointerId: 1, clientX: 150 })
    expect([clock.currentTime, clock.paused, clock.log]).toEqual([2.5, true, ['pause']])
  })

  it('a trim handle drags with the playhead on it, keeps the minimum length, and returns the playhead to the start', () => {
    render(<Harness start={2} end={8} />)
    const start = screen.getByRole('slider', { name: 'Trim start' })
    fireEvent.pointerDown(start, { pointerId: 1, clientX: 120 })
    const at1 = clock.currentTime
    fireEvent.pointerMove(start, { pointerId: 1, clientX: 290 })
    const atMax = clock.currentTime
    fireEvent.pointerUp(start, { pointerId: 1, clientX: 290 })
    const end = screen.getByRole('slider', { name: 'Trim end' })
    fireEvent.pointerDown(end, { pointerId: 1, clientX: 100 })
    fireEvent.pointerUp(end, { pointerId: 1, clientX: 100 })
    expect([at1, atMax, trims, clock.currentTime, document.querySelector('.tk-kf-times')!.textContent]).toEqual([
      1,
      7.9,
      [[1, 8], [7.9, 8], [7.9, 8]],
      7.9,
      '0:07.900.10s0:08.00',
    ])
  })

  it('a focused trim handle moves a frame per arrow, a second with Shift, and to its limits with Home and End', async () => {
    const user = userEvent.setup()
    render(<Harness start={2} end={8} fps={25} />)
    act(() => screen.getByRole('slider', { name: 'Trim end' }).focus())
    await user.keyboard('{ArrowLeft}{Shift>}{ArrowLeft}{/Shift}{Home}')
    const ends = trims.map(([, e]) => e)
    await user.keyboard('{End}')
    expect([ends, trims.at(-1), clock.currentTime]).toEqual([[8 - 1 / 25, 8 - 1 / 25 - 1, 2.1], [2, 10], 10])
  })

  it('a press on a trim handle focuses it, so its keys work next; a press on the track leaves focus be', () => {
    render(<Harness start={2} end={8} />)
    const end = screen.getByRole('slider', { name: 'Trim end' })
    fireEvent.pointerDown(end, { pointerId: 1, clientX: 260 })
    fireEvent.pointerUp(end, { pointerId: 1, clientX: 260 })
    const pressed = document.activeElement === end
    fireEvent.pointerDown(track(), { pointerId: 1, clientX: 150 })
    fireEvent.pointerUp(track(), { pointerId: 1, clientX: 150 })
    expect([pressed, document.activeElement === end]).toEqual([true, true])
  })

  it('without a trim range: no handles, shade or times', () => {
    render(<Harness />)
    expect([screen.queryAllByRole('slider').length, document.querySelectorAll('.tk-kf-shade, .tk-kf-range, .tk-kf-times').length]).toEqual([0, 0])
  })

  it('keyframe marks are buttons that seek, by pointer or Enter, without scrubbing', async () => {
    const user = userEvent.setup()
    render(<Harness marks={[0.5, 1.9, 4]} />)
    clock.play()
    const marks = screen.getAllByRole('button')
    fireEvent.pointerDown(marks[1]!, { pointerId: 1, clientX: 138 })
    fireEvent.pointerUp(marks[1]!, { pointerId: 1, clientX: 138 })
    const pressed = [clock.currentTime, [...clock.log]]
    act(() => marks[2]!.focus())
    await user.keyboard('{Enter}')
    expect([marks.map(m => m.getAttribute('aria-label')), pressed, clock.currentTime, clock.log]).toEqual([
      ['Keyframe at 0:00.50', 'Keyframe at 0:01.90', 'Keyframe at 0:04.00'],
      [1.9, ['play', 'pause']],
      4,
      ['play', 'pause', 'pause'],
    ])
  })

  it('the playhead and the tint follow the clock every frame, without re-rendering', async () => {
    let commits = 0
    render(<Profiler id="t" onRender={() => { commits++ }}><Harness marks={[0, 2, 5, 10]} /></Profiler>)
    const before = commits
    const seen: string[][] = []
    for (const t of [1, 3, 5]) {
      clock.currentTime = t
      await frame()
      await frame()
      const [head, seg] = ['.tk-kf-playhead', '.tk-kf-seg'].map(s => document.querySelector(s) as HTMLElement)
      seen.push([head!.style.left, seg!.style.left, seg!.style.width])
    }
    expect([seen, commits - before]).toEqual([
      [['10%', '0%', '20%'], ['30%', '20%', '30%'], ['50%', '50%', '50%']],
      0,
    ])
  })

  it('tints no segment with fewer than three marks', () => {
    render(<Harness marks={[0, 2]} />)
    expect(document.querySelectorAll('.tk-kf-seg').length).toBe(0)
  })

  it('draws the strip under the track', () => {
    render(<Harness strip={<canvas data-strip="" />} />)
    expect(document.querySelector('.tk-kf-strip > [data-strip]') !== null).toBe(true)
  })
})

describe('EasePicker', () => {
  const KEYS: Key<number>[] = [{ t: 0, value: 0, ease: 'linear' }, { t: 2, value: 1, ease: 'smooth' }, { t: 3, value: 2, ease: 'hold' }]

  function Picker({ start, onKeys }: { start: Key<number>[], onKeys?: (k: Key<number>[]) => void }) {
    const ref = useRef<Clock>(clock)
    const [keys, setKeys] = useState(start)
    return <EasePicker clock={ref} keys={keys} onChange={k => { onKeys?.(k); setKeys(k) }} />
  }
  const radios = () => screen.getAllByRole('radio').map(r => [r.getAttribute('value'), (r as HTMLInputElement).checked])
  const named = () => screen.getAllByRole('radio').map(r => (r.closest('label') as HTMLElement).textContent)

  it('edits the segment the playhead is in, and shows its times with three or more keyframes', async () => {
    const changed: Key<number>[][] = []
    clock.currentTime = 2
    render(<Picker start={KEYS} onKeys={k => changed.push(k)} />)
    await frame()
    const shown = [named(), radios(), document.querySelector('.tk-kf-span')!.textContent]
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Hold' }))
    expect([shown, changed]).toEqual([
      [
        ['Linear', 'Smooth', 'In', 'Out', 'Hold'],
        [['linear', false], ['smooth', true], ['in', false], ['out', false], ['hold', false]],
        '0:02.00–0:03.00',
      ],
      [[KEYS[0], { ...KEYS[1], ease: 'hold' }, KEYS[2]]],
    ])
  })

  it('follows the playhead into another segment', async () => {
    render(<Picker start={KEYS} />)
    await frame()
    const first = radios().filter(([, on]) => on)
    clock.currentTime = 2.5
    await frame()
    await frame()
    expect([first, radios().filter(([, on]) => on)]).toEqual([[['linear', true]], [['smooth', true]]])
  })

  it('shows no times with two keyframes, nothing with fewer, and no ease on for a Bézier', async () => {
    const { unmount } = render(<Picker start={[{ t: 0, value: 0, ease: { bezier: [0.25, 0.1, 0.25, 1] } }, { t: 1, value: 1, ease: 'linear' }]} />)
    await frame()
    const two = [radios().filter(([, on]) => on).length, document.querySelectorAll('.tk-kf-span').length]
    unmount()
    const { container } = render(<Picker start={[KEYS[0]!]} />)
    expect([two, container.innerHTML]).toEqual([[0, 0], ''])
  })

  it('puts tips in a `Tip`', async () => {
    const Tip = ({ content, children }: { content: ReactNode, children: ReactNode }) => <span data-tip={String(content)}>{children}</span>
    const ref = { current: clock }
    render(<EasePicker clock={ref} keys={KEYS} onChange={() => {}} Tip={Tip} />)
    await frame()
    expect([...document.querySelectorAll('[data-tip]')].map(t => t.getAttribute('data-tip'))).toEqual([
      'Constant speed',
      'S-curve: eases out of one keyframe and into the next',
      'Starts slow, ends fast',
      'Starts fast, ends slow',
      'No motion: holds this keyframe, then cuts to the next',
      'The ease of this segment, between two keyframes (tinted on the timeline). Move the playhead to set another\'s.',
    ])
  })
})
