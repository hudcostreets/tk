// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { exposeMovie, type MoviePage } from '../src/index.js'
import { useMoviePage } from '../src/react.js'

describe('exposeMovie', () => {
  it('puts the page on `window` until cleaned up, and leaves a newer page alone', () => {
    const a: MoviePage = { frames: 1, fps: 30, seek: async () => {} }
    const b: MoviePage = { frames: 2, fps: 30, seek: async () => {} }
    const offA = exposeMovie(a)
    expect(window.__movie).toBe(a)
    const offB = exposeMovie(b)
    offA()
    expect(window.__movie).toBe(b)
    offB()
    expect(window.__movie).toBe(undefined)
  })
})

describe('useMoviePage', () => {
  it('keeps one object on `window`, reading the latest page', async () => {
    const seeks: string[] = []
    const page = (name: string, frames: number, draw?: MoviePage['draw']): MoviePage => ({ frames, fps: 30, seek: async i => { seeks.push(`${name} ${i}`) }, draw })
    const drawn: string[] = []
    const { rerender, unmount } = renderHook((p: MoviePage | null) => useMoviePage(p), { initialProps: page('first', 10) as MoviePage | null })
    const held = window.__movie!
    expect([held.frames, held.draw]).toEqual([10, undefined])
    await held.seek(3)
    rerender(page('second', 20, ctx => { drawn.push(`${ctx.canvas.width}`) }))
    await held.seek(4)
    held.draw!({ canvas: { width: 640 } } as never)
    expect([window.__movie, held.frames, seeks, drawn]).toEqual([held, 20, ['first 3', 'second 4'], ['640']])
    rerender(null)
    expect(window.__movie).toBe(undefined)
    unmount()
  })
})
