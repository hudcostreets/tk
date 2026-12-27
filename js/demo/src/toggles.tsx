import { useEffect, useState, type ReactNode } from 'react'
import { showSetting, Toggle as TkToggle, ToggleButton as TkToggleButton, type ToggleButtonProps, type ToggleOption, type ToggleProps } from 'tk-toggle'
import 'tk-toggle/style.css'
import { Tooltip, TooltipGroup } from 'tk-tooltip'

/** The site's setting, made once */
const show = showSetting('tk-demo:show')

/** The site's toggle: its tooltip, and the setting. A call can still pass its own `show`. */
function Toggle<V extends string>(props: ToggleProps<V>) {
  return <TkToggle Tip={Tooltip} show={show.useShow()} {...props} />
}

/** The site's on/off button, likewise */
function ToggleButton(props: ToggleButtonProps) {
  return <TkToggleButton Tip={Tooltip} show={show.useShow()} {...props} />
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 20 16" width={20} height={16} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

type Mode = 'lines' | 'stack' | 'group'
const MODES: ToggleOption<Mode>[] = [
  { value: 'lines', label: 'Lines', icon: <Icon><path d="M2 12 7 7l4 3 7-7" /></Icon> },
  { value: 'stack', label: 'Stacked', tip: 'Stacked bars', icon: <Icon><path d="M5 14V8M5 8V4M12 14V9M12 9V5" strokeWidth={4} strokeLinecap="butt" /><path d="M3 8h4M10 9h4" stroke="Canvas" /></Icon> },
  { value: 'group', label: 'Grouped', tip: 'Grouped bars', icon: <Icon><path d="M4 14V5M8 14V9M13 14V3M17 14V8" strokeWidth={3} strokeLinecap="butt" /></Icon> },
]

type Value = 'n' | 'pct'
const VALUES: ToggleOption<Value>[] = [
  { value: 'n', label: '#', tip: 'Counts' },
  { value: 'pct', label: '%', tip: "Percent of each year's total" },
]

type Labels = 'off' | 'in' | 'out'
function labels(mode: Mode): ToggleOption<Labels>[] {
  const lines = mode === 'lines'
  return [
    { value: 'off', label: 'No labels', icon: <Icon><path d="M6 14V7M14 14V4" strokeWidth={5} strokeLinecap="butt" /></Icon> },
    {
      value: 'in', label: 'Inside', disabled: lines,
      tip: lines ? 'Values inside bars: lines have no value labels' : 'Values inside bars',
      icon: <Icon><path d="M6 14V7M14 14V4" strokeWidth={5} strokeLinecap="butt" /><path d="M5 10h2M13 9h2" stroke="Canvas" /></Icon>,
    },
    {
      value: 'out', label: 'Above', disabled: lines,
      tip: lines ? 'Values above bars: lines have no value labels' : 'Values above bars',
      icon: <Icon><path d="M6 14V9M14 14V6" strokeWidth={5} strokeLinecap="butt" /><path d="M5 5.5h2M13 2.5h2" /></Icon>,
    },
  ]
}

type Period = 'am' | 'mid' | 'pm'
const PERIODS: ToggleOption<Period>[] = [
  { value: 'am', label: <>Morning<small>6–10am</small></> },
  { value: 'mid', label: <>Midday<small>10am–3pm</small></> },
  { value: 'pm', label: <>Evening<small>3–7pm</small></> },
]

type Window = 'all' | 'yr' | 'mo'
const WINDOWS: ToggleOption<Window>[] = [
  { value: 'all', label: 'All', tip: 'Every month since 2013' },
  { value: 'yr', label: '12mo', tip: 'The last 12 months' },
  { value: 'mo', label: '1mo', tip: 'Last month only', disabled: true },
]

type Range = '1w' | '1mo' | '3mo' | '1y' | 'all'
const RANGES: ToggleOption<Range>[] = [
  { value: '1w', label: '1w', tip: 'The last week' },
  { value: '1mo', label: '1mo', tip: 'The last month' },
  { value: '3mo', label: '3mo', tip: 'The last 3 months' },
  { value: '1y', label: '1y', tip: 'The last year' },
  { value: 'all', label: 'All', tip: 'Since 2013' },
]

type Sort = 'riders' | 'name' | 'change'
const SORTS: ToggleOption<Sort>[] = [
  { value: 'riders', label: 'Most riders' },
  { value: 'name', label: 'Name' },
  { value: 'change', label: 'Biggest change since last year' },
]

/** Shift+I, as a site's omnibar binds it */
function useShiftI() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'I' && e.shiftKey && !(e.target instanceof HTMLInputElement && e.target.type !== 'radio')) show.toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

export function Toggles() {
  useShiftI()
  const current = show.useShow()
  const [mode, setMode] = useState<Mode>('stack')
  const [value, setValue] = useState<Value>('n')
  const [label, setLabel] = useState<Labels>('off')
  const [period, setPeriod] = useState<Period>('am')
  const [win, setWin] = useState<Window>('all')
  const [dots, setDots] = useState<Window>('yr')
  const [range, setRange] = useState<Range | null>('3mo')
  const [sort, setSort] = useState<Sort>('riders')
  const [notes, setNotes] = useState(false)
  const [playing, setPlaying] = useState(false)
  return (
    <>
      <section>
        <h2>Icons or text, site-wide</h2>
        <p>
          The setting is <code>showSetting('tk-demo:show')</code>, kept in <code>localStorage</code> and shared with other
          tabs. Switch it here, with Shift+I, or from a <code>SpeedDial</code> action ({current === 'icons' ? 'now: icons' : 'now: text'}).
          Options without an icon always show text. An icon's tip names it.
        </p>
        <div className="row">
          <Toggle
            legend="Buttons"
            show="text"
            options={[{ value: 'icons', label: 'Icons' }, { value: 'text', label: 'Text' }] as const}
            value={current}
            onChange={show.set}
          />
        </div>
        <div className="row">
          <TooltipGroup>
            <Toggle aria-label="Plot mode" options={MODES} value={mode} onChange={setMode} />
            <Toggle aria-label="Values" options={VALUES} value={value} onChange={setValue} />
            <Toggle aria-label="Value labels" options={labels(mode)} value={mode === 'lines' ? 'off' : label} onChange={setLabel} />
          </TooltipGroup>
          <code>{JSON.stringify({ mode, value, label })}</code>
        </div>
        <p>
          Value labels keep all three options; with lines, two are disabled and their tips say why. The three toggles are in
          a <code>TooltipGroup</code>, so moving along them swaps tips at once. Tab to one, then use the arrow keys.
        </p>
      </section>
      <section>
        <h2>A legend above</h2>
        <p>njt's look: <code>--tk-tg-direction: column</code>, options sharing the width, a note under each label.</p>
        <Toggle className="stacked" legend="Time of day" options={PERIODS} value={period} onChange={setPeriod} />
      </section>
      <section>
        <h2>Text, a disabled option, and plain radio buttons</h2>
        <div className="row">
          <Toggle legend="Window" options={WINDOWS} value={win} onChange={setWin} />
          <Toggle legend="Window" look="dots" options={WINDOWS} value={dots} onChange={setDots} />
        </div>
        <p>Without a <code>Tip</code>, tips that are strings become native <code>title</code>s:</p>
        <TkToggle legend="Window" options={WINDOWS} value={win} onChange={setWin} />
      </section>
      <section>
        <h2>Pills, none on, a column, and on/off buttons</h2>
        <p>
          <code>look="pills"</code>. A range picked by hand matches no preset, so <code>value</code> is <code>null</code> and
          none is on; picking a preset turns it on again.
        </p>
        <div className="row">
          <Toggle legend="Range" look="pills" options={RANGES} value={range} onChange={setRange} />
          <button onClick={() => setRange(null)}>Pick dates by hand</button>
          <code>{JSON.stringify({ range })}</code>
        </div>
        <p><code>--tk-tg-options-direction: column</code>, as plain radio buttons and as joined buttons:</p>
        <div className="row top">
          <Toggle className="column" legend="Sort" look="dots" options={SORTS} value={sort} onChange={setSort} />
          <Toggle className="column" legend="Sort" options={SORTS} value={sort} onChange={setSort} />
        </div>
        <p><code>ToggleButton</code>: one <code>aria-pressed</code> button in the same look. The third is disabled, and its tip says why.</p>
        <div className="row">
          <ToggleButton label="Notes" show="text" pressed={notes} onChange={setNotes} />
          <ToggleButton
            label={playing ? 'Pause' : 'Play'}
            icon={<Icon>{playing ? <path d="M7 3v10M13 3v10" strokeWidth={2.4} /> : <path d="M6 3l9 5-9 5z" fill="currentColor" />}</Icon>}
            pressed={playing}
            onChange={setPlaying}
          />
          <ToggleButton label="Annotations" show="text" tip="No annotations in this range" disabled pressed={false} onChange={() => {}} />
        </div>
      </section>
    </>
  )
}
