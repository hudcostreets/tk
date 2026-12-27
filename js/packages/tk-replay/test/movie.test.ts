// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { useMovieSeek, type MovieMap } from '../src/index.js'

afterEach(cleanup)

function fakeMap() {
  const idle = new Set<() => void>()
  const map = {
    tiles: true,
    loaded: () => true,
    areTilesLoaded: () => map.tiles,
    on: (_: 'idle', f: () => void) => idle.add(f),
    off: (_: 'idle', f: () => void) => idle.delete(f),
    goIdle: () => { map.tiles = true; for (const f of [...idle]) f() },
  }
  return map satisfies MovieMap
}

function movie(o: { on?: boolean, timeoutMs?: number } = {}) {
  const map = fakeMap()
  const loaded = new Set<number>()
  const hook = renderHook(() => {
    const [t, setT] = useState(0)
    return { t, ...useMovieSeek({ on: o.on ?? true, setT, ready: t => loaded.has(t), map: () => map, timeoutMs: o.timeoutMs }) }
  })
  return { ...hook, map, loaded }
}
const flush = () => act(async () => {})

describe('useMovieSeek', () => {
  it('resolves once the moment is loaded, drawn, and the map has its tiles', async () => {
    const { result, rerender, map, loaded } = movie()
    map.tiles = false
    let done = false
    const seeking = result.current.seek(5).then(() => { done = true })
    const states: [number, boolean][] = []
    const step = async (f: () => void) => {
      act(f)
      await flush()
      states.push([result.current.t, done])
    }
    await step(() => {})
    await step(() => { loaded.add(5); rerender() })
    await step(() => result.current.onFrame(null))
    await step(() => result.current.onFrame(5))
    await step(() => map.goIdle())
    await seeking
    expect(states).toEqual([[5, false], [5, false], [5, false], [5, false], [5, true]])
  })
  it('names the stage that hangs', async () => {
    const { result, loaded } = movie({ timeoutMs: 20 })
    loaded.add(5)
    await expect(result.current.seek(5)).rejects.toThrow('Seek to 5: deck draw timed out after 20ms: {"t":5,"ready":true,"drawn":null,"mapLoaded":true,"tilesLoaded":true}')
  })
  it('seeks one at a time, in order', async () => {
    const { result, loaded } = movie()
    loaded.add(1).add(2)
    const order: number[] = []
    const a = result.current.seek(1).then(() => order.push(1))
    const b = result.current.seek(2).then(() => order.push(2))
    await flush()
    const first = result.current.t
    act(() => result.current.onFrame(1))
    await flush()
    act(() => result.current.onFrame(2))
    await Promise.all([a, b])
    expect([first, result.current.t, order]).toEqual([1, 2, [1, 2]])
  })
  it('waits for no map without one', async () => {
    const loaded = new Set([5])
    const { result } = renderHook(() => {
      const [t, setT] = useState(0)
      return { t, ...useMovieSeek({ on: true, setT, ready: t => loaded.has(t) }) }
    })
    let done = false
    const seeking = result.current.seek(5).then(() => { done = true })
    await flush()
    const before = done
    act(() => result.current.onFrame(5))
    await seeking
    expect([before, done, result.current.t]).toEqual([false, true, 5])
  })
  it('works only in movie mode', async () => {
    await expect(movie({ on: false }).result.current.seek(5)).rejects.toThrow('Movie mode is off')
  })
})
