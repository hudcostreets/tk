import { StrictMode, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MultiSelect, solo, toggle, type Empty, type Group, type Item, type MultiSelectProps } from 'tk-multi-select'
import 'tk-multi-select/style.css'
import { AnchorTooltip, HoverCard, Tooltip, TooltipGroup, pointAt } from 'tk-tooltip'
import 'tk-tooltip/style.css'
import './demo.css'
import { Catalogs } from './catalog.js'
import { Gradients } from './gradients.js'
import { Keyframes } from './keyframes.js'
import { Replay } from './replay.js'
import { Toggles } from './toggles.js'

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
const WEEKEND: Group<Day> = { label: 'Weekend', values: ['sat', 'sun'], color: '#e3a33b', tip: 'Saturday and Sunday: a group can have a tip too' }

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

type Severity = 'fatal' | 'injury' | 'other'
const SEVERITIES: Item<Severity>[] = [
  { value: 'fatal', label: 'Fatal', color: '#d62728' },
  { value: 'injury', label: 'Injury', color: '#ff7f0e' },
  { value: 'other', label: 'Other', color: '#7f7f7f' },
]
type Victim = 'driver' | 'passenger' | 'pedestrian' | 'cyclist' | 'unknown'
const VICTIMS: Item<Victim>[] = [
  { value: 'driver', label: 'Driver' },
  { value: 'passenger', label: 'Passenger' },
  { value: 'pedestrian', label: 'Pedestrian' },
  { value: 'cyclist', label: 'Cyclist' },
  { value: 'unknown', label: 'Unknown' },
]

/** Crashes by make, most first: a count at each row's end, and a bar for its share */
const MAKE_COUNTS: [string, number][] = [
  ['Toyota', 1_610_000], ['Honda', 1_340_000], ['Ford', 1_210_000], ['Nissan', 980_000], ['Chevrolet', 870_000],
  ['Hyundai', 610_000], ['Jeep', 540_000], ['Dodge', 420_000], ['Kia', 310_000], ['Subaru', 260_000], ['BMW', 240_000],
  ['Mercedes-Benz', 230_000], ['Volkswagen', 190_000], ['Lexus', 150_000], ['Acura', 140_000], ['GMC', 120_000],
  ['Mazda', 110_000], ['Ram', 98_000], ['Audi', 92_000], ['Infiniti', 71_000], ['Chrysler', 64_000], ['Buick', 52_000],
  ['Cadillac', 47_000], ['Volvo', 41_000], ['Mitsubishi', 38_000], ['Lincoln', 33_000], ['Tesla', 21_000], ['Saab', 4_000],
]
const count = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1e3)}k`
const MAKES: Item<string>[] = MAKE_COUNTS.map(([make, n]) => ({ value: make.toLowerCase(), label: make, detail: count(n) }))
const SHARE = Object.fromEntries(MAKE_COUNTS.map(([make, n]) => [make.toLowerCase(), n / MAKE_COUNTS[0]![1]]))

/** Stations, with a strip map above the list: a click on a dot selects with the package's own rules. */
function MapDemo() {
  const all = STATIONS.map(s => s.value)
  const [selected, setSelected] = useState<Station[]>([])
  const on = selected.length ? selected : all
  const map = (
    <svg className="strip" viewBox="0 0 240 36" role="group" aria-label="Map">
      <line x1={12} y1={18} x2={228} y2={18} />
      {STATIONS.map((st, i) => (
        <circle
          key={st.value}
          cx={12 + i * 30.8}
          cy={18}
          r={7}
          fill={on.includes(st.value) ? st.color : 'transparent'}
          stroke={st.color}
          onClick={e => setSelected(e.shiftKey ? solo(all, [st.value]) : toggle(all, on, [st.value], 'all'))}
        >
          <title>{st.label}</title>
        </circle>
      ))}
    </svg>
  )
  return (
    <section>
      <h2>Extras in the list</h2>
      <p>
        <code>header</code>: a strip map above the rows. A click on a station toggles it with the exported <code>toggle</code>{' '}
        (Shift+click: <code>solo</code>), so it follows the same rules as the checkboxes. <code>footer</code>: a note.
      </p>
      <div className="row">
        <MultiSelect<Station> label="Stations" items={STATIONS} selected={selected} onChange={setSelected} header={map} footer={<small>Shift+click a station for only it.</small>} />
        <code>{JSON.stringify(selected)}</code>
      </div>
    </section>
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

function InlinePair() {
  const [severity, setSeverity] = useState<Severity[]>([])
  const [victims, setVictims] = useState<Victim[]>(['pedestrian', 'cyclist'])
  return (
    <div className="row top">
      <MultiSelect<Severity> inline legend="Severity" label="Severities" items={SEVERITIES} selected={severity} onChange={setSeverity} />
      <MultiSelect<Victim> inline legend="Victim type" label="Victims" items={VICTIMS} selected={victims} onChange={setVictims} />
      <code>{JSON.stringify({ severity, victims })}</code>
    </div>
  )
}

/** Buttons standing in for icon toggles. */
const ICONS = [
  { icon: '▲', tip: 'Entries' },
  { icon: '▼', tip: 'Exits' },
  { icon: '◆', tip: 'Both' },
  { icon: '●', tip: 'By hour' },
  { icon: '■', tip: 'By day' },
]
function Icons() {
  return <span className="icons">{ICONS.map(({ icon, tip }) => <Tooltip key={tip} content={tip}><button aria-label={tip}>{icon}</button></Tooltip>)}</span>
}

/** Stands in for use-kbd's `SpeedDial`: it tracks which button is hovered, and keeps one renderer mounted while the
 *  pointer moves between them. */
const DIAL = [
  { icon: '⌕', title: 'Search' },
  { icon: '◐', title: 'Theme' },
  { icon: '⌨', title: 'Keyboard shortcuts' },
  { icon: '⎇', title: 'Source code' },
]
function Dial() {
  const [tip, setTip] = useState<{ title: string, anchor: HTMLElement } | null>(null)
  return (
    <div className="dial" onMouseLeave={() => setTip(null)}>
      {DIAL.map(({ icon, title }) => (
        <button key={title} aria-label={title} onMouseEnter={e => setTip({ title, anchor: e.currentTarget })}>{icon}</button>
      ))}
      {tip && <AnchorTooltip title={tip.title} anchor={tip.anchor} />}
    </div>
  )
}

/** Riders a day, Mon–Sun: a tip at each point, in the SVG's own units, so it lands right at any width. */
const RIDERS = [['Mon', 61], ['Tue', 66], ['Wed', 68], ['Thu', 65], ['Fri', 58], ['Sat', 31], ['Sun', 26]] as const
function Chart() {
  const svg = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const x = (i: number) => 20 + i * 43
  const y = (v: number) => 90 - v
  const day = hover === null ? null : RIDERS[hover]
  return (
    <>
      <svg ref={svg} className="chart" viewBox="0 0 300 100" onMouseLeave={() => setHover(null)}>
        <polyline points={RIDERS.map(([, v], i) => `${x(i)},${y(v)}`).join(' ')} />
        {RIDERS.map(([d, v], i) => <circle key={d} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3.5} onMouseEnter={() => setHover(i)} />)}
      </svg>
      {day && svg.current && hover !== null && (
        <AnchorTooltip anchor={pointAt(x(hover), y(day[1]), svg.current)} placement="top" arrow title={`${day[0]}: ${day[1]}k riders`} />
      )}
    </>
  )
}

const TABLE = [
  { row: 'Row A', values: [1204, 1187, 1320] },
  { row: 'Row B', values: [987, 1012, 954] },
  { row: 'Row C', values: [1530, 1498, 1611] },
]

interface Person { id: string, name: string, office: string, since: number, color: string }
const PEOPLE: Person[] = [
  { id: 'okafor', name: 'Ada Okafor', office: 'Council Member, Ward 3', since: 2019, color: '#4d92fb' },
  { id: 'reyes', name: 'Luis Reyes', office: 'Mayor', since: 2022, color: '#d93a30' },
  { id: 'chen', name: 'Mei Chen', office: 'State Senator, District 31', since: 2016, color: '#65c100' },
]

/** A photo stand-in: initials on a disc. */
function avatar({ name, color }: Person): string {
  const initials = name.split(' ').map(w => w[0]).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="${color}"/>`
    + `<text x="24" y="30" text-anchor="middle" font-family="sans-serif" font-size="17" fill="white">${initials}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/** A fetch that takes 350 ms, once per key: a stand-in for a query. */
const fetched = new Map<string, Promise<Person>>()
function fetchPerson(key: string, id: string): Promise<Person> {
  let person = fetched.get(key)
  if (!person) {
    person = new Promise(resolve => setTimeout(() => resolve(PEOPLE.find(p => p.id === id)!), 350))
    fetched.set(key, person)
  }
  return person
}

function PersonCard({ fetchKey, id }: { fetchKey: string, id: string }) {
  const [person, setPerson] = useState<Person>()
  useEffect(() => {
    let live = true
    void fetchPerson(fetchKey, id).then(p => { if (live) setPerson(p) })
    return () => { live = false }
  }, [fetchKey, id])
  if (!person) return <span className="loading">Loading…</span>
  return (
    <div className="person">
      <img src={avatar(person)} alt="" width={48} height={48} />
      <div>
        <b>{person.name}</b>
        <span>{person.office}, since {person.since}</span>
        <a href={`#${person.id}`}>Full profile</a>
      </div>
    </div>
  )
}

/** The people as links with cards. `intent`: fetch as the pointer lands, rather than when the card opens. */
function People({ intent }: { intent: boolean }) {
  const row = intent ? 'intent' : 'open'
  return (
    <TooltipGroup>
      {PEOPLE.map(({ id, name }, i) => (
        <span key={id}>
          {i ? ', ' : ''}
          <HoverCard
            content={() => <PersonCard fetchKey={`${row}:${id}`} id={id} />}
            {...intent ? { onIntent: () => void fetchPerson(`${row}:${id}`, id) } : {}}
          >
            <a href={`#${id}`}>{name}</a>
          </HoverCard>
        </span>
      ))}
    </TooltipGroup>
  )
}

function Tooltips() {
  return (
    <>
      <section>
        <h2>Hover or keyboard focus</h2>
        <p>Opens after 80 ms of hover (<code>delay</code>), or at once on focus from the keyboard (not a click's). Escape closes it.</p>
        <div className="row">
          <Tooltip content="A tip on a button"><button>Plain</button></Tooltip>
          <Tooltip content="With an arrow" arrow><button>Arrow</button></Tooltip>
          <Tooltip content="A long tip wraps at the width cap (--tk-tip-max-width), or at the room left in the viewport, whichever is less." placement="bottom"><button>Long</button></Tooltip>
          <Tooltip content="This one is at most 12em wide (maxWidth), so it wraps sooner than the others." maxWidth="12em" placement="bottom"><button>Narrow</button></Tooltip>
          <span>Text in a <Tooltip content="Text is wrapped in a span">wrapped span</Tooltip>.</span>
        </div>
      </section>
      <section>
        <h2>Neighbors swap at once</h2>
        <p>In a <code>TooltipGroup</code>, once one tip is open, moving onto the next opens it without waiting. Below that, the same buttons without the group.</p>
        <div className="row"><TooltipGroup><Icons /></TooltipGroup> <span>Grouped</span></div>
        <div className="row"><Icons /> <span>Each waits out its delay</span></div>
      </section>
      <section>
        <h2>Into the tip, or pinned open</h2>
        <p><code>interactive</code>: the pointer can move into the tip. <code>pinnable</code>: a click pins it open; Escape or a click elsewhere lets go.</p>
        <div className="row">
          <Tooltip content={<>A <a href="#tk-tooltip">link</a> the pointer can reach</>} interactive><button>Interactive</button></Tooltip>
          <Tooltip content={<>Pinned, its text can be selected and its <a href="#tk-tooltip">links</a> clicked</>} pinnable><span className="pin">Pinnable text</span></Tooltip>
          <Tooltip content="Stays 300 ms after the pointer leaves (closeDelay)" closeDelay={300}><button>Lingers</button></Tooltip>
        </div>
      </section>
      <section>
        <h2>Cards over links</h2>
        <p><code>HoverCard</code> opens after 400 ms of hover or keyboard focus, and stays 200 ms after the pointer leaves, so it can move in. Tab from an open card's link goes into the card. A click (or a tap, which opens no card) goes where the link goes. Each card's content is a function, built when it opens. In a <code>TooltipGroup</code>, the next name's card opens at once.</p>
        <div className="row"><span><People intent /></span> <span>Fetched as the pointer lands (<code>onIntent</code>): opens full</span></div>
        <div className="row"><span><People intent={false} /></span> <span>Fetched when it opens: “Loading…” first, the first time</span></div>
      </section>
      <section>
        <h2>Table cells</h2>
        <p><code>cell</code>: the whole cell is the target, so a column of tips has no gaps, and the tip goes to the right, off the next row. Grouped, so they swap as the pointer moves.</p>
        <TooltipGroup>
          <table className="cells">
            <thead><tr><th /><th>1</th><th>2</th><th>3</th></tr></thead>
            <tbody>
              {TABLE.map(({ row, values }) => (
                <tr key={row}>
                  <th>{row}</th>
                  {values.map((v, i) => <td key={i}><Tooltip cell content={`${row}, column ${i + 1}: ${v.toLocaleString()}`}>{v.toLocaleString()}</Tooltip></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </TooltipGroup>
      </section>
      <section>
        <h2>A renderer for use-kbd's <code>SpeedDial</code></h2>
        <p><code>AnchorTooltip</code> points at the element it's given, and follows it from one render to the next.</p>
        <Dial />
      </section>
      <section>
        <h2>At a point</h2>
        <p><code>AnchorTooltip</code> with <code>pointAt(x, y, svg)</code>: a point in the SVG's own units, mapped through its <code>viewBox</code>. Resize the window: the tips still land on the points.</p>
        <Chart />
      </section>
    </>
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
      <p className="row">
        Theme:
        {(['light dark', 'light', 'dark'] as const).map(s => (
          <label key={s}><input type="radio" name="scheme" checked={scheme === s} onChange={() => setScheme(s)} /> {s === 'light dark' ? 'system' : s}</label>
        ))}
        <a href="#tk-tooltip"><code>tk-tooltip</code></a>
        <a href="#tk-toggle"><code>tk-toggle</code></a>
        <a href="#tk-catalog"><code>tk-catalog</code></a>
        <a href="#tk-multi-select"><code>tk-multi-select</code></a>
        <a href="#tk-replay"><code>tk-replay</code></a>
        <a href="#tk-gradient"><code>tk-gradient</code></a>
        <a href="#tk-keyframes"><code>tk-keyframes</code></a>
      </p>
      <h1 id="tk-tooltip"><code>tk-tooltip</code></h1>
      <Tooltips />
      <h1 id="tk-toggle"><code>tk-toggle</code></h1>
      <Toggles />
      <h1 id="tk-catalog"><code>tk-catalog</code></h1>
      <Catalogs />
      <h1 id="tk-multi-select"><code>tk-multi-select</code></h1>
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
        Tip={Tooltip}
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
      <section>
        <h2>In place</h2>
        <p><code>inline</code>: the same rows, rules and "only" buttons, in a <code>&lt;fieldset&gt;</code>, with no button or portal.</p>
        <InlinePair />
      </section>
      <Demo<string>
        title="Counts, a bar, and search"
        note={<>
          <code>detail</code> puts each make's count at its row's end; <code>renderItem</code> adds a bar for its share,
          keeping the stock row. <code>searchable={'{10}'}</code>: a box, since there are more than 10 makes. Type, then the
          "All" row acts on the matches.
        </>}
        label="Makes"
        items={MAKES}
        searchable={10}
        renderItem={({ item, defaultNode }) => <>{defaultNode}<span className="share"><span style={{ width: `${SHARE[item.value]! * 100}%` }} /></span></>}
      />
      <MapDemo />
      <Demo<Sector> title="Disabled" note="Doesn't open." label="Sectors" items={SECTORS} disabled />
      <Demo<Victim>
        title="Disabled, with a reason"
        note={<><code>disabled="…"</code>: its tip says why, and it still takes focus, so keyboard users reach the tip.</>}
        label="Victims"
        items={VICTIMS}
        disabled="Stacked by make: the victim type is fixed"
        Tip={Tooltip}
      />
      <div className="spacer" />
      <Demo<Station>
        title="At the foot of the page"
        note="Opens upward when there's no room below."
        label="Stations"
        items={STATIONS}
        groupSections={[{ heading: 'Lines', groups: LINES }]}
      />
      <h1 id="tk-replay"><code>tk-replay</code></h1>
      <Replay />
      <h1 id="tk-gradient"><code>tk-gradient</code></h1>
      <Gradients scheme={scheme} />
      <h1 id="tk-keyframes"><code>tk-keyframes</code></h1>
      <Keyframes />
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
