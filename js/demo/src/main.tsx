import {
  autoUpdate, flip, FloatingPortal, offset, shift, useDismiss, useFloating, useFocus, useHover, useInteractions, useRole,
} from '@floating-ui/react'
import { StrictMode, cloneElement, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MultiSelect, type Empty, type Group, type Item, type MultiSelectProps, type TipProps } from 'tk-multi-select'
import 'tk-multi-select/style.css'
import './demo.css'

type Station = 'nwk' | 'hrs' | 'jsq' | 'grv' | 'hob' | 'wtc' | 'chr' | '33s'
const STATIONS: Item<Station>[] = [
  { value: 'nwk', label: 'Newark', color: '#d93a30', href: '#nwk' },
  { value: 'hrs', label: 'Harrison', color: '#d93a30', href: '#hrs' },
  { value: 'jsq', label: 'Journal Square', color: '#ff9900', href: '#jsq' },
  { value: 'grv', label: 'Grove Street', color: '#ff9900', href: '#grv' },
  { value: 'hob', label: 'Hoboken', color: '#4d92fb', href: '#hob' },
  { value: 'wtc', label: 'World Trade Center', color: '#65c100', href: '#wtc' },
  { value: 'chr', label: 'Christopher Street', color: '#4d92fb', href: '#chr' },
  { value: '33s', label: '33rd Street', color: '#ff9900', href: '#33s' },
]
const LINES: Group<Station>[] = [
  { label: 'NWK–WTC', values: ['nwk', 'hrs', 'jsq', 'grv', 'wtc'], color: '#d93a30' },
  { label: 'JSQ–33', values: ['jsq', 'grv', 'chr', '33s'], color: '#ff9900' },
  { label: 'HOB–33', values: ['hob', 'chr', '33s'], color: '#4d92fb' },
  { label: 'HOB–WTC', values: ['hob', 'wtc'], color: '#65c100' },
]
const REGIONS: Group<Station>[] = [
  { label: 'New Jersey', values: ['nwk', 'hrs', 'jsq', 'grv', 'hob'] },
  { label: 'New York', values: ['wtc', 'chr', '33s'] },
]

type Day = 'wkd' | 'sat' | 'sun' | 'hol'
const DAYS: Item<Day>[] = [
  { value: 'wkd', label: 'Weekday', color: '#5b8def' },
  { value: 'sat', label: 'Saturday', color: '#e3a33b' },
  { value: 'sun', label: 'Sunday', color: '#d9763a' },
  { value: 'hol', label: 'Holiday', color: '#9a6fd1', tip: 'A tip: any React content' },
]
const WEEKEND: Group<Day> = { label: 'Weekend', values: ['sat', 'sun'], color: '#e3a33b' }

type Note = 'a' | 'b' | 'c'
const NOTES: Item<Note>[] = [
  { value: 'a', label: 'A long label wraps at the list\'s width cap, so the list stays on a phone\'s screen' },
  { value: 'b', label: 'Another long label, to show the rows\' "only" buttons and checkboxes beside wrapped text' },
  { value: 'c', label: 'A short one' },
]

type Sector = 'bus' | 'rail' | 'path' | 'ferry' | 'car'
const SECTORS: Item<Sector>[] = [
  { value: 'bus', label: 'Bus' },
  { value: 'rail', label: 'Rail' },
  { value: 'path', label: 'PATH' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'car', label: 'Car' },
]

function Tip({ content, children }: TipProps) {
  const [open, setOpen] = useState(false)
  const { refs, floatingStyles, context } = useFloating({
    open, onOpenChange: setOpen, placement: 'right', middleware: [offset(8), flip(), shift({ padding: 8 })], whileElementsMounted: autoUpdate,
  })
  const { getReferenceProps, getFloatingProps } = useInteractions([useHover(context), useFocus(context), useDismiss(context), useRole(context, { role: 'tooltip' })])
  return (
    <>
      {cloneElement(children, { ref: refs.setReference, ...getReferenceProps() } as object)}
      {open && <FloatingPortal><div ref={refs.setFloating} className="tip" style={floatingStyles} {...getFloatingProps()}>{content}</div></FloatingPortal>}
    </>
  )
}

/** A picker with its own state, and the state shown beside it. */
function Demo<T extends string>({ title, note, initial = [], ...props }: { title: string, note: ReactNode, initial?: T[] } & Omit<MultiSelectProps<T>, 'selected' | 'onChange'>) {
  const [selected, setSelected] = useState<T[]>(initial)
  return (
    <section>
      <h2>{title}</h2>
      <p>{note}</p>
      <div className="row">
        <MultiSelect<T> {...props} selected={selected} onChange={setSelected} />
        <code>{JSON.stringify(selected)}</code>
      </div>
    </section>
  )
}

const EMPTY: Record<Empty, string> = {
  all: 'goes back to all',
  default: 'goes back to the defaults',
  lock: "can't be unchecked",
  allow: 'leaves none',
}

function App() {
  const [scheme, setScheme] = useState<'light dark' | 'light' | 'dark'>('light dark')
  document.documentElement.style.colorScheme = scheme
  return (
    <main>
      <h1><code>tk-multi-select</code></h1>
      <p className="row">
        Theme:
        {(['light dark', 'light', 'dark'] as const).map(s => (
          <label key={s}><input type="radio" name="scheme" checked={scheme === s} onChange={() => setScheme(s)} /> {s === 'light dark' ? 'system' : s}</label>
        ))}
      </p>
      <Demo<Station>
        title="Overlapping groups, swatches, links"
        note={<>Lines and regions overlap: checking a line partly checks the regions. <code>empty="all"</code> (the default): the last item {EMPTY.all}.</>}
        label="Stations"
        items={STATIONS}
        groupSections={[{ heading: 'Lines', groups: LINES }, { heading: 'Regions', groups: REGIONS }]}
      />
      <Demo<Day>
        title="A nested group, tips, a named summary"
        note={<>
          <code>defaults</code> leave out Holiday, and the button looks filtered only away from them.{' '}
          <code>empty="default"</code>: the last item {EMPTY.default}, and so does unchecking "All". Holiday has a tip.
        </>}
        label="Day Types"
        items={DAYS}
        initial={['wkd', 'sat', 'sun']}
        defaults={['wkd', 'sat', 'sun']}
        nestedGroups={[WEEKEND]}
        empty="default"
        Tip={Tip}
        summary={s => s.length === 2 && s[0] === 'sat' && s[1] === 'sun' ? 'Weekends' : undefined}
      />
      <Demo<Note>
        title="Long labels"
        note={<><code>empty="allow"</code>: the last item {EMPTY.allow}. <code>defaults={'{[]}'}</code>: none is the unfiltered state. The list's width is capped (<code>--tk-ms-max-width</code>), and its labels wrap.</>}
        label="Notes"
        items={NOTES}
        defaults={[]}
        empty="allow"
        summary={s => `${s.length}/${NOTES.length} excluded`}
      />
      <Demo<Sector>
        title="Groups without a heading"
        note={<><code>empty="lock"</code>: the last item {EMPTY.lock}.</>}
        label="Sectors"
        items={SECTORS}
        initial={['bus', 'rail', 'path', 'ferry']}
        groupSections={[{ groups: [{ label: 'Transit', values: ['bus', 'rail', 'path', 'ferry'] }] }]}
        empty="lock"
      />
      <Demo<Sector> title="Disabled" note="Doesn't open." label="Sectors" items={SECTORS} disabled />
      <div className="spacer" />
      <Demo<Station>
        title="At the foot of the page"
        note="Opens upward when there's no room below."
        label="Stations"
        items={STATIONS}
        groupSections={[{ heading: 'Lines', groups: LINES }]}
      />
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
