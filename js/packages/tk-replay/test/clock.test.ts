// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { advance, useReplayClock, type ReplayClock } from '../src/index.js'

describe('advance', () => {
  const gaps = (t: number) => t < 10 ? t : t < 100 ? 100 : t < 200 ? t : null
  it('steps by wall-clock time times rate, skips gaps, and ends', () => {
    expect([advance(0, 16, 60), advance(8, 50, 60, gaps), advance(150, 16, 60, gaps), advance(199.5, 16, 60, gaps)]).toEqual([0.96, 100, 150.96, null])
  })
  it('counts at most 100 ms a frame, after a tab was in the background', () => {
    expect(advance(0, 30_000, 60)).toBe(6)
  })
})

describe('useReplayClock', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] }) })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })
  /** Frames are 16 ms apart under fake timers */
  const frames = (n: number) => act(() => { vi.advanceTimersByTime(16 * n) })
  const clock = (o: Partial<ReplayClock>) => renderHook((p: ReplayClock) => useReplayClock(p), { initialProps: { start: 0, rate: 1000, playing: true, ...o } })

  it('plays, waits while not ready, and stops at the end', () => {
    const onEnd = vi.fn()
    const { result, rerender } = clock({ next: t => t <= 64 ? t : null, onEnd })
    const t = () => Math.round(result.current[0])
    frames(2)
    const played = t()
    rerender({ start: 0, rate: 1000, playing: true, ready: false, next: t => t <= 64 ? t : null, onEnd })
    frames(3)
    const waited = t()
    rerender({ start: 0, rate: 1000, playing: true, next: t => t <= 64 ? t : null, onEnd })
    frames(10)
    expect([played, waited, t(), onEnd.mock.calls.length]).toEqual([32, 32, 64, 1])
  })
  it('asks a `ready` function at each frame, and steps on from where it waited', () => {
    let loaded = 32
    const { result } = clock({ ready: t => t <= loaded })
    const t = () => Math.round(result.current[0])
    frames(5)
    const waited = t()
    loaded = 1000
    frames(2)
    expect([waited, t()]).toEqual([48, 80])
  })
  it('keeps one loop when `ready` is a new function each render, as an inline one is', () => {
    const cancel = vi.spyOn(window, 'cancelAnimationFrame')
    const { result } = renderHook(() => useReplayClock({ start: 0, rate: 1000, playing: true, ready: t => t >= 0 }))
    for (let i = 0; i < 5; i++) frames(1)
    expect([Math.round(result.current[0]), cancel.mock.calls.length]).toEqual([80, 0])
  })
  it('gives its time as a ref, current before React renders it', () => {
    const { result } = clock({})
    frames(2)
    const [shown, seek, ref] = result.current
    let read = [0, 0]
    act(() => {
      seek(500)
      read = [ref.current, result.current[0]]
    })
    expect([Math.round(shown), read, result.current[0], result.current[2] === ref]).toEqual([32, [500, shown], 500, true])
  })
  it('loops', () => {
    const { result } = clock({ next: t => t <= 40 ? t : null, loop: 0 })
    frames(3)
    expect(Math.round(result.current[0])).toBe(0)
  })
  it('steps on from a seek', () => {
    const { result } = clock({})
    act(() => result.current[1](500))
    frames(1)
    expect(Math.round(result.current[0])).toBe(516)
  })
})
