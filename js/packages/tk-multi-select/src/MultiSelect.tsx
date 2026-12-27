import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  shift,
  size,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
  type Placement,
} from '@floating-ui/react'
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { check, locked, ordered, same, shown, solo, toggle, type Check, type Empty } from './selection.js'

export interface Item<T extends string> {
  value: T
  /** Default: `value`. */
  label?: string
  /** A swatch before the label, which solos the item when clicked. */
  color?: string
  /** A page about the item, linked at the row's end (`renderLink`). */
  href?: string
  /** Shown by `Tip`, around the row's label. */
  tip?: ReactNode
  /** Secondary text at the row's end, muted: e.g. a count. */
  detail?: ReactNode
}

/** What `renderItem` gets for each item's row. */
export interface ItemRender<T extends string> {
  item: Item<T>
  checked: boolean
  /** The stock label part: the label, then `detail`. Return it to keep the stock row. */
  defaultNode: ReactNode
}

/** Values checked and unchecked as one row, with a tri-state checkbox. Groups may overlap. */
export interface Group<T extends string> {
  label: string
  values: readonly T[]
  /** A swatch, and the row's accent while the whole group is selected. */
  color?: string
  /** Shown by `Tip`, around the row's label: e.g. the group's members. */
  tip?: ReactNode
}

/** Groups listed above the items. */
export interface GroupSection<T extends string> {
  /** "Lines", "Regions". Leave out for a single section that needs no heading. */
  heading?: string
  groups: readonly Group<T>[]
}

export interface TipProps {
  content: ReactNode
  children: ReactElement
}

/** Attributes for the list's element, including `data-*` ones. */
export type PanelProps = HTMLAttributes<HTMLDivElement> & { [data: `data-${string}`]: string | number | boolean | undefined }

export interface MultiSelectProps<T extends string> {
  items: readonly Item<T>[]
  /** An empty array shows as all of them: as `defaults` under `empty="default"`, as none under `'allow'`. */
  selected: readonly T[]
  /** Called with the new selection, in `items`' order. */
  onChange: (next: T[]) => void
  /** Plural noun: "All Stations", "3 Stations", and the item list's heading under headed group sections. */
  label: string
  /** What unchecking the last checked item does: `'all'` (default) selects them all again, `'default'` selects
   *  `defaults`, `'lock'` won't uncheck it, `'allow'` leaves none. */
  empty?: Empty
  /** The app's default selection (default: all). The button looks filtered only when the selection differs from it. */
  defaults?: readonly T[]
  groupSections?: readonly GroupSection<T>[]
  /** Groups shown among the items: each one's row where its first member would be, its members indented under it
   *  (Weekend over Saturday and Sunday). For groups that don't overlap; overlapping ones go in `groupSections`. */
  nestedGroups?: readonly Group<T>[]
  /** The button's text, where it returns one: else "All …", "No …", the one item's label, or a count. */
  summary?: (selected: readonly T[]) => ReactNode | undefined
  /** `true`, or why it's disabled: a string is its tip (through `Tip`, else `title`), and describes it to screen
   *  readers. With a reason, the button still takes focus, so keyboard users reach it. */
  disabled?: boolean | string
  /** The list in place, in a `<fieldset>`: no button, no portal. */
  inline?: boolean
  /** The inline list's `<legend>`. Default: `label`. */
  legend?: ReactNode
  /** Draws an item row's label part; the checkbox, "only" and the row's hit area stay. */
  renderItem?: (row: ItemRender<T>) => ReactNode
  /** A box that filters the rows by label: `true`, or only when there are more than this many items. */
  searchable?: boolean | number
  /** Inside the list, above the rows (and the search box): e.g. a map that selects by brushing. */
  header?: ReactNode
  /** Inside the list, below the rows. */
  footer?: ReactNode
  /** An item's link (to use the app's router); default `<a>`. */
  renderLink?: (item: Item<T>) => ReactNode
  /** Renders items' `tip`s. */
  Tip?: ComponentType<TipProps>
  /** Called when the dropdown opens or closes: e.g. to load what its rows show on first open. */
  onOpenChange?: (open: boolean) => void
  /** Default `'bottom-start'`; the list flips when there's no room. */
  placement?: Placement
  /** On the button, or on the inline list's `<fieldset>`. The dropdown's list is `.tk-ms-panel`, in a portal. */
  className?: string
  /** On the list, in its portal: e.g. a `data-*` attribute that an app's outside-click handler looks for. `className`
   *  adds to `tk-ms-panel`; `style` yields to the list's position. */
  panelProps?: PanelProps
}

const cls = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')

function Checkbox({ state, disabled, onChange }: { state: Check, disabled?: boolean, onChange: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'some'
  }, [state])
  return <input ref={ref} type="checkbox" checked={state === 'on'} disabled={disabled} onChange={onChange} />
}

interface RowProps {
  /** Its name: the "only" button's label. */
  text: string
  /** What its label shows. Default: `text`. */
  content?: ReactNode
  /** An item's value, as `data-value`, for styling rows by item. */
  value?: string
  state: Check
  locked: boolean
  color?: string | undefined
  /** A group, fully selected. */
  active?: boolean
  nested?: boolean
  link?: ReactNode
  tip?: ReactNode
  Tip?: ComponentType<TipProps> | undefined
  onToggle: () => void
  onSolo: () => void
}

function Row({ text, content, value, state, locked, color, active, nested, link, tip, Tip, onToggle, onSolo }: RowProps) {
  const soloSwatch = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onSolo()
  }
  const label = (
    <label>
      <Checkbox state={state} disabled={locked} onChange={onToggle} />
      {color && <span className="tk-ms-swatch" style={{ background: color }} aria-hidden onClick={soloSwatch} />}
      {content ?? <span className="tk-ms-text">{text}</span>}
    </label>
  )
  return (
    <div
      className="tk-ms-row"
      data-value={value}
      data-active={active || undefined}
      data-nested={nested || undefined}
      style={active && color ? { '--tk-ms-accent': color } as CSSProperties : undefined}
    >
      {tip && Tip ? <Tip content={tip}>{label}</Tip> : label}
      <button type="button" className="tk-ms-only" aria-label={`Only ${text}`} onClick={onSolo}>only</button>
      {link}
    </div>
  )
}

/** ArrowDown in the search box goes to the first checkbox that can take focus (a locked one can't). */
function firstRow(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'ArrowDown') return
  const box = event.currentTarget.closest('.tk-ms-panel, .tk-ms-list')?.querySelector<HTMLInputElement>('input[type="checkbox"]:not(:disabled)')
  if (!box) return
  event.preventDefault()
  box.focus()
}

/** Checkboxes, for items and groups of them, each with an "only" button that selects just it: in a dropdown, or in
 *  place (`inline`). */
export function MultiSelect<T extends string>({
  items,
  selected: given,
  onChange,
  label,
  empty = 'all',
  defaults,
  groupSections,
  nestedGroups,
  summary,
  disabled = false,
  inline = false,
  legend,
  renderItem,
  searchable = false,
  header,
  footer,
  renderLink = item => <a className="tk-ms-link" href={item.href} aria-label={`Open ${item.label ?? item.value}`}>↗</a>,
  Tip,
  onOpenChange,
  placement = 'bottom-start',
  className,
  panelProps: { className: panelClass, style: panelStyle, ...panelRest } = {},
}: MultiSelectProps<T>) {
  const off = Boolean(disabled)
  const reason = typeof disabled === 'string' && disabled ? disabled : undefined
  const reasonId = useId()
  const [isOpen, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const open = isOpen && !off
  const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
    open,
    onOpenChange(next) {
      setOpen(next)
      if (!next) setQuery('')
      onOpenChange?.(next)
    },
    placement,
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      // The room the list has, under the `--tk-ms-max-*` caps: unlike `100vw`, it leaves out the scrollbar.
      size({
        padding: 8,
        apply({ availableWidth, availableHeight, elements: { floating } }) {
          floating.style.setProperty('--tk-ms-room-width', `${Math.max(0, availableWidth)}px`)
          floating.style.setProperty('--tk-ms-room-height', `${Math.max(0, availableHeight)}px`)
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  })
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context, { enabled: !off }),
    useDismiss(context),
    useRole(context, { role: 'dialog' }),
  ])

  const all = items.map(i => i.value)
  const base = defaults === undefined ? all : ordered(all, defaults)
  const selected = shown(all, given, empty, base)
  const textOf = (v: T) => items.find(i => i.value === v)?.label ?? v
  const n = selected.length
  const text = n === all.length ? `All ${label}` : n === 0 ? `No ${label}` : n === 1 ? textOf(selected[0]!) : `${n} ${label}`

  const hasSearch = searchable === true || (typeof searchable === 'number' && items.length > searchable)
  const q = hasSearch ? query.trim().toLowerCase() : ''
  const matches = (name: string) => !q || name.toLowerCase().includes(q)

  const row = (key: string, text: string, values: readonly T[], extra: Partial<RowProps> = {}) => {
    const state = check(selected, values)
    return (
      <Row
        key={key}
        text={text}
        state={state}
        locked={locked(all, selected, values, empty, base)}
        Tip={Tip}
        onToggle={() => onChange(toggle(all, selected, values, empty, base))}
        onSolo={() => onChange(solo(all, values))}
        {...extra}
      />
    )
  }
  const groupRow = (g: Group<T>) => row(`group:${g.label}`, g.label, g.values, {
    color: g.color,
    active: check(selected, g.values) === 'on',
    tip: g.tip,
  })
  const itemRow = (item: Item<T>, nested = false) => {
    const name = item.label ?? item.value
    const defaultNode = (
      <>
        <span className="tk-ms-text">{name}</span>
        {item.detail !== undefined && item.detail !== null && <span className="tk-ms-detail">{item.detail}</span>}
      </>
    )
    return row(item.value, name, [item.value], {
      content: renderItem ? renderItem({ item, checked: selected.includes(item.value), defaultNode }) : defaultNode,
      value: item.value,
      color: item.color,
      nested,
      link: item.href === undefined ? undefined : renderLink(item),
      tip: item.tip,
    })
  }

  const sections = (groupSections ?? [])
    .map(s => ({ ...s, groups: s.groups.filter(g => matches(g.label)) }))
    .filter(s => s.groups.length)
  // The items shown, with nested groups' rows among them. A nested group whose label matches shows all its members.
  const visible: T[] = []
  const itemRows = items.flatMap(item => {
    const group = nestedGroups?.find(g => g.values.includes(item.value))
    if (!group) {
      if (!matches(item.label ?? item.value)) return []
      visible.push(item.value)
      return [itemRow(item)]
    }
    const members = items.filter(i => group.values.includes(i.value))
    if (members[0] !== item) return []
    const whole = matches(group.label)
    const shownMembers = members.filter(m => whole || matches(m.label ?? m.value))
    if (!shownMembers.length) return []
    visible.push(...shownMembers.map(m => m.value))
    return [groupRow(group), ...shownMembers.map(m => itemRow(m, true))]
  })
  const allValues = q ? visible : all
  const allState = check(selected, allValues)

  const body = (
    <>
      {header !== undefined && header !== null && <div className="tk-ms-header">{header}</div>}
      {hasSearch && (
        <input
          ref={search}
          type="search"
          className="tk-ms-search"
          placeholder="Search"
          aria-label={`Search ${label}`}
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={firstRow}
        />
      )}
      {q && !visible.length && !sections.length
        ? <div className="tk-ms-none">No matches</div>
        : (
          <div className="tk-ms-row tk-ms-all">
            <label>
              <Checkbox
                state={allState}
                disabled={locked(all, selected, allValues, empty, base)}
                onChange={() => onChange(toggle(all, selected, allValues, empty, base))}
              />
              {q ? 'All matching' : `All ${label}`}
            </label>
            {q && visible.length > 0 && (
              <button type="button" className="tk-ms-only" aria-label={`Only the ${label} matching`} onClick={() => onChange(solo(all, visible))}>only</button>
            )}
          </div>
        )}
      {sections.map((s, i) => (
        <div key={s.heading ?? i} className="tk-ms-section" role="group" aria-label={s.heading}>
          {s.heading && <div className="tk-ms-heading" aria-hidden>{s.heading}</div>}
          {s.groups.map(groupRow)}
        </div>
      ))}
      {itemRows.length > 0 && (
        // A group of its own only beside group sections: otherwise it's the whole list, already named `label`
        <div className="tk-ms-section" {...(groupSections ?? []).some(s => s.groups.length) ? { role: 'group', 'aria-label': label } : {}}>
          {sections.some(s => s.heading) && <div className="tk-ms-heading" aria-hidden>{label}</div>}
          {itemRows}
        </div>
      )}
      {footer !== undefined && footer !== null && <div className="tk-ms-footer">{footer}</div>}
    </>
  )
  const why = reason && <span id={reasonId} className="tk-ms-sr">{reason}</span>
  const tipped = (el: ReactElement) => (reason && Tip ? <Tip content={reason}>{el}</Tip> : el)

  if (inline) {
    return (
      <>
        {tipped(
          <fieldset
            className={cls('tk-ms-list', className)}
            disabled={off}
            title={reason && !Tip ? reason : undefined}
            aria-describedby={reason ? reasonId : undefined}
          >
            <legend className="tk-ms-legend">{legend ?? label}</legend>
            {body}
          </fieldset>,
        )}
        {why}
      </>
    )
  }

  return (
    <>
      {tipped(
        <button
          type="button"
          ref={setReference}
          className={cls('tk-ms-button', className)}
          disabled={off && !reason}
          aria-disabled={reason ? true : undefined}
          aria-describedby={reason ? reasonId : undefined}
          title={reason && !Tip ? reason : undefined}
          data-filtered={!same(selected, base) || undefined}
          {...getReferenceProps()}
        >
          <span className="tk-ms-sr">{label}: </span>
          {summary?.(selected) ?? text}
          <span className="tk-ms-caret" aria-hidden>▾</span>
        </button>,
      )}
      {why}
      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} {...hasSearch ? { initialFocus: search } : {}}>
            <div
              ref={setFloating}
              {...getFloatingProps({
                ...panelRest,
                className: cls('tk-ms-panel', panelClass),
                style: { ...panelStyle, ...floatingStyles },
                'aria-label': label,
              })}
            >
              {body}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  )
}
