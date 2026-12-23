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
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type HTMLAttributes,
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
}

/** Values checked and unchecked as one row, with a tri-state checkbox. Groups may overlap. */
export interface Group<T extends string> {
  label: string
  values: readonly T[]
  /** A swatch, and the row's accent while the whole group is selected. */
  color?: string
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
  disabled?: boolean
  /** An item's link (to use the app's router); default `<a>`. */
  renderLink?: (item: Item<T>) => ReactNode
  /** Renders items' `tip`s. */
  Tip?: ComponentType<TipProps>
  /** Default `'bottom-start'`; the list flips when there's no room. */
  placement?: Placement
  /** On the button. The list is `.tk-ms-panel`, in a portal. */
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
  text: string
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

function Row({ text, state, locked, color, active, nested, link, tip, Tip, onToggle, onSolo }: RowProps) {
  const soloSwatch = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onSolo()
  }
  const label = (
    <label>
      <Checkbox state={state} disabled={locked} onChange={onToggle} />
      {color && <span className="tk-ms-swatch" style={{ background: color }} aria-hidden onClick={soloSwatch} />}
      {text}
    </label>
  )
  return (
    <div
      className="tk-ms-row"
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

/** A dropdown of checkboxes: items, and groups of them, each with an "only" button that selects just it. */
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
  renderLink = item => <a className="tk-ms-link" href={item.href} aria-label={`Open ${item.label ?? item.value}`}>↗</a>,
  Tip,
  placement = 'bottom-start',
  className,
  panelProps: { className: panelClass, style: panelStyle, ...panelRest } = {},
}: MultiSelectProps<T>) {
  const [isOpen, setOpen] = useState(false)
  const open = isOpen && !disabled
  const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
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
    useClick(context),
    useDismiss(context),
    useRole(context, { role: 'dialog' }),
  ])

  const all = items.map(i => i.value)
  const base = defaults === undefined ? all : ordered(all, defaults)
  const selected = shown(all, given, empty, base)
  const textOf = (v: T) => items.find(i => i.value === v)?.label ?? v
  const n = selected.length
  const text = n === all.length ? `All ${label}` : n === 0 ? `No ${label}` : n === 1 ? textOf(selected[0]!) : `${n} ${label}`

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
  })
  const itemRow = (item: Item<T>, nested = false) => row(item.value, item.label ?? item.value, [item.value], {
    color: item.color,
    nested,
    link: item.href === undefined ? undefined : renderLink(item),
    tip: item.tip,
  })

  const sections = groupSections?.filter(s => s.groups.length) ?? []
  const allState = check(selected, all)

  return (
    <>
      <button
        type="button"
        ref={setReference}
        className={cls('tk-ms-button', className)}
        disabled={disabled}
        data-filtered={!same(selected, base) || undefined}
        {...getReferenceProps()}
      >
        <span className="tk-ms-sr">{label}: </span>
        {summary?.(selected) ?? text}
        <span className="tk-ms-caret" aria-hidden>▾</span>
      </button>
      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false}>
            <div
              ref={setFloating}
              {...getFloatingProps({
                ...panelRest,
                className: cls('tk-ms-panel', panelClass),
                style: { ...panelStyle, ...floatingStyles },
                'aria-label': label,
              })}
            >
              <label className="tk-ms-all">
                <Checkbox
                  state={allState}
                  disabled={locked(all, selected, all, empty, base)}
                  onChange={() => onChange(toggle(all, selected, all, empty, base))}
                />
                All {label}
              </label>
              {sections.map((s, i) => (
                <div key={s.heading ?? i} className="tk-ms-section" role="group" aria-label={s.heading}>
                  {s.heading && <div className="tk-ms-heading" aria-hidden>{s.heading}</div>}
                  {s.groups.map(groupRow)}
                </div>
              ))}
              <div className="tk-ms-section" role="group" aria-label={label}>
                {sections.some(s => s.heading) && <div className="tk-ms-heading" aria-hidden>{label}</div>}
                {items.flatMap(item => {
                  const group = nestedGroups?.find(g => g.values.includes(item.value))
                  if (!group) return [itemRow(item)]
                  const members = items.filter(i => group.values.includes(i.value))
                  return members[0] === item ? [groupRow(group), ...members.map(m => itemRow(m, true))] : []
                })}
              </div>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  )
}
