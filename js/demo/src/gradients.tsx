import { useEffect, useRef, useState } from 'react'
import {
  GradientEditor, PRESETS, colorAt, crop, forTheme, rampCodec, resolve, sameRamp, type Presets, type Ramp, type Scale,
  type Themed, type Gradient, type Undo,
} from 'tk-gradient'
import 'tk-gradient/style.css'
import { Tooltip } from 'tk-tooltip'

/** Whether the page is dark: the scheme the demo picked, or the system's */
function useDark(scheme: string): boolean {
  const query = '(prefers-color-scheme: dark)'
  const [system, setSystem] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const on = () => setSystem(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return scheme === 'light dark' ? system : scheme === 'dark'
}

/** A stand-in for undo-redo-versions' `useUndoable`: each edit is one step, and so is each gesture's (a drag, a held
 *  key) */
function useHistory(value: Ramp, setValue: (r: Ramp) => void): Undo & {
  onChange: (r: Ramp) => void
  gesture: (phase: 'start' | 'end') => void
} {
  const [{ past, future }, setStacks] = useState<{ past: Ramp[], future: Ramp[] }>({ past: [], future: [] })
  // The value as of the last change, which may not have rendered yet, and as the open gesture started
  const latest = useRef(value)
  latest.current = value
  const began = useRef<Ramp | null>(null)
  const push = (r: Ramp) => setStacks(s => ({ past: [...s.past, r], future: [] }))
  return {
    onChange: r => {
      if (began.current === null) push(latest.current)
      latest.current = r
      setValue(r)
    },
    gesture: phase => {
      if (phase === 'start') {
        began.current = latest.current
        return
      }
      const from = began.current
      began.current = null
      if (from !== null && !sameRamp(from, latest.current)) push(from)
    },
    undo: () => {
      const r = past.at(-1)
      if (r === undefined) return
      setStacks({ past: past.slice(0, -1), future: [latest.current, ...future] })
      setValue(r)
    },
    redo: () => {
      const r = future[0]
      if (r === undefined) return
      setStacks({ past: [...past, latest.current], future: future.slice(1) })
      setValue(r)
    },
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  }
}

/** A ramp's value in a URL, as a link would carry it */
const param = (name: string, encoded: string | undefined) => encoded === undefined ? '(none: the default)' : `?${new URLSearchParams({ [name]: encoded })}`

// Years, as path colors them: two shades of its blue, or Inferno's crimson-to-orange band, which clears both floors in both themes

const YEARS = [2011, 2026] as const
const PATH_PRESETS: Presets = {
  shades: { dark: { stops: [[0, '#5b63b0'], [1, '#8189d6']] }, light: { stops: [[0, '#8189d6'], [1, '#5b63b0']] } },
  hues: crop(PRESETS.inferno, [0.5, 0.65]),
  ...PRESETS,
}
const BACKGROUND = { dark: '#1b1b1f', light: '#ffffff' }
const MEAN = { dark: '#e8e8e8', light: '#333333' }
const pathCodec = rampCodec({ init: 'shades', presets: PATH_PRESETS })

function Years({ dark }: { dark: boolean }) {
  const [ramp, setRamp] = useState<Ramp>('shades')
  const h = useHistory(ramp, setRamp)
  const along = { domain: YEARS }
  const g = resolve(ramp, PATH_PRESETS, { dark, ...along })
  const years = Array.from({ length: YEARS[1] - YEARS[0] + 1 }, (_, i) => YEARS[0] + i)
  return (
    <section>
      <h2>Years, as path colors them</h2>
      <p>
        Presets of the site's own ("shades", themed, and "hues") before tk-gradient's: switch the theme and a themed
        preset follows it, while edited stops stay. Marks for the years; a warning (⚠) where a year's color is under 3:1 against
        the background or 2.5:1 against the mean line. Values snap to whole years, and an edit to a preset puts its stops
        on them. ↶ ↷, or ⌘Z and ⇧⌘Z in the editor, undo and redo: a drag, a held key or a color picked is one step.
      </p>
      <GradientEditor
        value={ramp}
        onChange={h.onChange}
        onGesture={h.gesture}
        undo={h}
        presets={PATH_PRESETS}
        dark={dark}
        domain={YEARS}
        step={1}
        reverse
        spaces
        initial="shades"
        marks={years.map(y => ({ value: y, label: y % 5 === 1 ? String(y) : '' }))}
        format={String}
        floor={[
          { name: 'the background', color: forTheme(BACKGROUND, dark), ratio: 3 },
          { name: 'the mean line', color: forTheme(MEAN, dark), ratio: 2.5 },
        ]}
        Tip={Tooltip}
      />
      <svg className="years" viewBox="0 0 320 60" style={{ background: forTheme(BACKGROUND, dark) }}>
        {years.map((y, i) => (
          <polyline
            key={y}
            fill="none"
            strokeWidth={2}
            stroke={colorAt(g, y, along)}
            points={Array.from({ length: 12 }, (_, m) => `${10 + m * 27},${48 - i * 2.2 - 8 * Math.sin((m + i) / 2)}`).join(' ')}
          />
        ))}
        <line x1={10} x2={310} y1={22} y2={22} stroke={forTheme(MEAN, dark)} strokeDasharray="4 3" />
      </svg>
      <p><code>{param('c', pathCodec.encode(ramp))}</code></p>
    </section>
  )
}

// Dollars, as jc-taxes colors its map: its default stops (in sRGB, per theme), and a scale

const JC: Themed<Gradient> = {
  dark: { stops: [[0, '#606060'], [3.8, '#ff0000'], [9.9, '#ffd91a'], [92.6, '#00ff00']], space: 'rgb' },
  light: { stops: [[0, '#ffffff'], [3.8, '#ff4747'], [9.9, '#e6be00'], [92.6, '#00d600']], space: 'rgb' },
}
const JC_LEGACY = '0:606060,3.8:ff0000,9.9:ffd91a,50:00ff00'

function Dollars({ dark }: { dark: boolean }) {
  const initial = forTheme(JC, dark)
  const codec = rampCodec({ init: initial, space: 'rgb' })
  const [ramp, setRamp] = useState<Ramp>(initial)
  const h = useHistory(ramp, setRamp)
  const [scale, setScale] = useState<Scale>('sqrt')
  // The site's choice: a ramp still at one theme's default follows the theme; an edited one stays
  useEffect(() => {
    setRamp(r => sameRamp(r, forTheme(JC, !dark)) ? forTheme(JC, dark) : r)
  }, [dark])
  return (
    <section>
      <h2>Dollars, as jc-taxes colors its map</h2>
      <p>
        Stops in the domain's units ($0–$100), mixed in sRGB as jc-taxes' are, on a scale picked here. Its old links
        still read: <button type="button" onClick={() => setRamp(codec.decode(JC_LEGACY))}>open <code>?c={JC_LEGACY}</code></button>
      </p>
      <GradientEditor
        value={ramp}
        onChange={h.onChange}
        onGesture={h.gesture}
        undo={h}
        presets={{}}
        domain={[0, 100]}
        scale={scale}
        onScale={setScale}
        step={0.1}
        spaces
        initial={initial}
        format={v => `$${v}`}
        Tip={Tooltip}
      />
      <p><code>{param('c', codec.encode(ramp))}</code></p>
    </section>
  )
}

function Plain() {
  const [ramp, setRamp] = useState<Ramp>('viridis')
  return (
    <section>
      <h2>No options</h2>
      <p>The bar, its handles, and "+": a ramp from tk-gradient's presets, with <code>title</code>s for tips.</p>
      <GradientEditor value={ramp} onChange={setRamp} />
    </section>
  )
}

export function Gradients({ scheme }: { scheme: string }) {
  const dark = useDark(scheme)
  return (
    <>
      <Years dark={dark} />
      <Dollars dark={dark} />
      <Plain />
    </>
  )
}
