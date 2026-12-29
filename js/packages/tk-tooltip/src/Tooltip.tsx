import {
  FloatingArrow, FloatingPortal, NextFloatingDelayGroup, arrow as arrowTo, autoUpdate, flip, offset, safePolygon, shift, size,
  useDismiss, useFloating, useFocus, useHover, useInteractions, useMergeRefs, useNextDelayGroup, useRole,
  type FloatingContext, type Middleware, type Placement, type VirtualElement,
} from '@floating-ui/react'
import {
  cloneElement, isValidElement, useCallback, useEffect, useLayoutEffect, useRef, useState, version,
  type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactElement, type ReactNode, type Ref, type RefObject,
} from 'react'

import { DEV } from './dev.js'

/** Attributes for the tip's element, including `data-*` ones. */
export type TipElementProps = HTMLAttributes<HTMLDivElement> & { [data: `data-${string}`]: string | number | boolean | undefined }

/** What a tip or card shows. A function is called only while it's open, as a component of its own, so it may use
 *  hooks: e.g. a query for what it shows, run when it opens rather than for every target on the page. */
export type TipContent = ReactNode | (() => ReactNode)

/** How a tip looks and where it goes: shared by `Tooltip` and `AnchorTooltip`. */
export interface TipLook {
  placement?: Placement
  /** Draw an arrow from the tip to its target. */
  arrow?: boolean
  /** The widest this tip may be: pixels, or any CSS length. Sets `--tk-tip-max-width` on it (default `24em`). */
  maxWidth?: number | string
  /** Attributes for the tip's element: a class, a style, or a `data-*` attribute other code looks for. */
  tipProps?: TipElementProps
}

export interface TooltipProps extends TipLook {
  /** What the tip says, or a function that returns it, called only while the tip is open. Without it (`null`,
   *  `undefined`, `false` or `''`), `children` render alone. */
  content: TipContent
  /** What the tip is about. One element gets the tip's ref and handlers, keeping its own: it has to pass the ref on to
   *  a DOM element. Anything else (text, several elements) is wrapped in a `<span>`. */
  children: ReactNode
  /** Milliseconds the pointer must rest before the tip opens. A `TooltipGroup` replaces it with its own. */
  delay?: number
  /** Milliseconds the tip stays after the pointer leaves: `0`. A little keeps a list of flush targets from flickering
   *  as the pointer scans down it. */
  closeDelay?: number
  /** The pointer may move into the tip, to select or click what's in it. */
  interactive?: boolean
  /** A click on the target pins the tip open, and makes it interactive; another click, Escape or a click elsewhere
   *  lets go. */
  pinnable?: boolean
  /** Use the enclosing table cell (`<td>` or `<th>`) as the target, so a column of tips leaves no gaps between them,
   *  and place the tip to the right by default, where it doesn't cover the next row. */
  cell?: boolean
  /** Open on a mouse's hover only, not when a finger touches the target. */
  mouseOnly?: boolean
}

export interface AnchorTooltipProps extends TipLook {
  title: ReactNode
  /** What the tip points at: an element, or a point (`pointAt`). It may change between renders. */
  anchor: Element | VirtualElement
}

/** A point for `AnchorTooltip` to point at, e.g. the pointer, or a value in a chart. Without `within`, `x` and `y` are
 *  viewport pixels (`clientX`, `clientY`). With it, they're from `within`'s top left corner: in its own units for an SVG
 *  element (so a `viewBox` scales them), or pixels for any other. The point follows `within` as the page scrolls. */
export function pointAt(x: number, y: number, within?: Element): VirtualElement {
  return {
    ...within ? { contextElement: within } : {},
    getBoundingClientRect() {
      let left = x, top = y
      if (within) {
        const svg = typeof SVGGraphicsElement !== 'undefined' && within instanceof SVGGraphicsElement
        const m = svg ? within.getScreenCTM() : null
        if (m) {
          left = m.a * x + m.c * y + m.e
          top = m.b * x + m.d * y + m.f
        } else {
          const box = within.getBoundingClientRect()
          left = box.left + x
          top = box.top + y
        }
      }
      return { x: left, y: top, left, top, right: left, bottom: top, width: 0, height: 0 }
    },
  }
}

/** The delay before a tip opens, when none is given. */
const DELAY = 80

export function cls(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

/** The ref an element was given. React 19 keeps it in `props`; React 18 on the element, where 19 warns on reading it. */
export function refOf(element: ReactElement): Ref<Element> | undefined {
  return Number(version.split('.')[0]) >= 19
    ? (element.props as { ref?: Ref<Element> }).ref
    : (element as unknown as { ref?: Ref<Element> }).ref
}

export function middleware(arrowRef: RefObject<SVGSVGElement | null> | null): Middleware[] {
  return [
    offset(arrowRef ? 8 : 6),
    flip({ padding: 8 }),
    shift({ padding: 8 }),
    // After `shift`, which would otherwise leave the full width available
    size({
      padding: 8,
      apply({ availableWidth, elements: { floating } }) {
        floating.style.setProperty('--tk-tip-room-width', `${Math.max(0, availableWidth)}px`)
      },
    }),
    ...arrowRef ? [arrowTo({ element: arrowRef })] : [],
  ]
}

/** A length for a custom property: pixels, or any CSS length. */
export function length(name: string, value: number | string | undefined): Record<string, string> {
  return value === undefined ? {} : { [name]: typeof value === 'number' ? `${value}px` : value }
}

/** `content`, called if it's a function: here, so its hooks are its own, and run only while it's open. */
export function Content({ content }: { content: TipContent }) {
  return <>{typeof content === 'function' ? content() : content}</>
}

interface BoxProps {
  /** `tip` or `card`: the element's class (`tk-tip`, `tk-card`), and its arrow's */
  kind: 'tip' | 'card'
  setFloating: (el: HTMLElement | null) => void
  floatingStyles: CSSProperties
  context: FloatingContext
  arrowRef: RefObject<SVGSVGElement | null>
  arrow: boolean
  /** Custom properties for the element, e.g. its width */
  vars: Record<string, string>
  /** The tip element's props: from `getFloatingProps`, or given. */
  props: Record<string, unknown>
  tipProps: TipElementProps | undefined
  /** Around the element, inside the portal: `HoverCard`'s focus manager. (Here, it would be in every tip's bundle.) */
  around?: ((box: ReactElement) => ReactElement) | undefined
  children: ReactNode
}

/** The tip or card itself, in a portal so no ancestor's `overflow` clips it. */
export function Box({ kind, setFloating, floatingStyles, context, arrowRef, arrow, vars, props, tipProps = {}, around, children }: BoxProps) {
  const { className, style, ...rest } = tipProps
  const box = (
    <div ref={setFloating} {...rest} {...props} className={cls(`tk-${kind}`, className)} style={{ ...style, ...vars, ...floatingStyles }}>
      {children}
      {arrow && <FloatingArrow ref={arrowRef} context={context} className={`tk-${kind}-arrow`} strokeWidth={1} />}
    </div>
  )
  return <FloatingPortal>{around ? around(box) : box}</FloatingPortal>
}

/** A tip on hover or keyboard focus (not on a click's focus), closed by Escape. */
export function Tooltip({
  content, children, placement, delay = DELAY, closeDelay = 0, interactive = false, pinnable = false, cell = false, mouseOnly = false,
  arrow = false, maxWidth, tipProps,
}: TooltipProps): ReactElement {
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const open = hovered || pinned
  const arrowRef = useRef<SVGSVGElement>(null)
  const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
    open,
    onOpenChange(next, _event, reason) {
      if (!next && (reason === 'escape-key' || reason === 'outside-press')) setPinned(false)
      setHovered(next)
    },
    placement: placement ?? (cell ? 'right' : 'top'),
    middleware: middleware(arrow ? arrowRef : null),
    whileElementsMounted: autoUpdate,
  })
  const { delayRef, hasProvider } = useNextDelayGroup(context)
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useHover(context, {
      move: false,
      mouseOnly,
      delay: hasProvider ? () => withClose(delayRef.current, closeDelay) : { open: delay, close: closeDelay },
      ...interactive ? { handleClose: safePolygon() } : {},
    }),
    // Not on a click's focus: a button keeps focus after it's clicked, which would hold its tip open
    useFocus(context, { visibleOnly: true }),
    useDismiss(context),
    useRole(context, { role: 'tooltip' }),
  ])
  const child = isValidElement(children) ? children as ReactElement<Record<string, unknown>> : null
  const target = useRef<Element | null>(null)
  // `cell`: position against, and listen for the pointer on, the enclosing cell
  const setTarget = useCallback((el: Element | null) => {
    target.current = el
    setReference(cell && el ? el.closest('td, th') ?? el : el)
  }, [cell, setReference])
  const ref = useMergeRefs([setTarget, child ? refOf(child) : undefined])
  const none = content === undefined || content === null || content === false || content === ''
  useDroppedRefWarning(none ? null : child, target)

  if (none) return <>{children}</>

  const own = child?.props.onClick as ((event: MouseEvent) => void) | undefined
  const onClick = pinnable
    ? (event: MouseEvent) => {
      own?.(event)
      setPinned(p => !p)
    }
    : own
  return (
    <>
      {child
        ? cloneElement(child, { ...getReferenceProps({ ...child.props, ...onClick ? { onClick } : {} }), ref })
        : (
          <span
            className="tk-tip-ref"
            ref={ref}
            {...cell || pinnable ? { tabIndex: 0 } : {}}
            {...pinnable ? { 'data-pinnable': '' } : {}}
            {...getReferenceProps(onClick ? { onClick } : {})}
          >
            {children}
          </span>
        )}
      {open && (
        <Box
          kind="tip"
          setFloating={setFloating}
          floatingStyles={floatingStyles}
          context={context}
          arrowRef={arrowRef}
          arrow={arrow}
          vars={length('--tk-tip-max-width', maxWidth)}
          props={{
            ...getFloatingProps(),
            ...interactive || pinned ? { 'data-interactive': '' } : {},
            ...pinnable ? { 'data-pinnable': '' } : {},
            ...pinned ? { 'data-pinned': '' } : {},
          }}
          tipProps={tipProps}
        >
          <Content content={content} />
        </Box>
      )}
    </>
  )
}

/** With a `TooltipGroup`, its open delay, and the tip's own close delay. */
type Delay = number | Partial<{ open: number | undefined, close: number | undefined }>
function withClose(delay: Delay, close: number): Delay {
  if (!close) return delay
  return { open: typeof delay === 'number' ? delay : delay?.open ?? 0, close }
}

/** In development, say so when a child element never passes the tip's ref on to a DOM element, which leaves the tip
 *  with nothing to open on: e.g. a component that takes only its own props. Once per tip. */
export function useDroppedRefWarning(child: ReactElement | null, target: RefObject<Element | null>) {
  const warned = useRef(false)
  useEffect(() => {
    if (!DEV || !child || target.current || warned.current) return
    warned.current = true
    const type = child.type as string | { displayName?: string, name?: string }
    const name = typeof type === 'string' ? type : type.displayName ?? type.name ?? 'component'
    console.warn(
      `tk-tooltip: <${name}> didn't pass the tip's ref on to a DOM element, so its tip can't open. `
      + 'Pass the ref and props it gets on to a DOM element (React 19: `ref` is a prop), or wrap it in a <span>.',
    )
  })
}

/** A tip for something whose hover the page tracks itself, mounted while it should show:
 *  - use-kbd's `SpeedDial` (its `TooltipRenderer`), which keeps one mounted as the pointer moves between its buttons,
 *    so the tip follows `anchor` from one render to the next;
 *  - a point in a chart, or the pointer (`pointAt`);
 *  - one tip for a grid of cells, moved to the hovered one. Escape and `aria-describedby` are then the page's to add. */
export function AnchorTooltip({ title, anchor, placement = 'left', arrow = false, maxWidth, tipProps }: AnchorTooltipProps) {
  const arrowRef = useRef<SVGSVGElement>(null)
  const { refs: { setReference, setPositionReference, setFloating }, floatingStyles, context } = useFloating({
    open: true,
    placement,
    middleware: middleware(arrow ? arrowRef : null),
    whileElementsMounted: autoUpdate,
  })
  // Not `useFloating`'s `elements.reference` option, which keeps the first element it's given
  useLayoutEffect(() => {
    if (anchor instanceof Element) setReference(anchor)
    else setPositionReference(anchor)
  }, [setReference, setPositionReference, anchor])
  return (
    <Box
      kind="tip"
      setFloating={setFloating}
      floatingStyles={floatingStyles}
      context={context}
      arrowRef={arrowRef}
      arrow={arrow}
      vars={length('--tk-tip-max-width', maxWidth)}
      props={{ role: 'tooltip' }}
      tipProps={tipProps}
    >
      {title}
    </Box>
  )
}

/** `Tooltip` taking `title` for `content`: use-kbd's `TooltipComponent` (in `ShortcutsModal`), and MUI's shape. */
export function TitleTooltip({ title, ...props }: Omit<TooltipProps, 'content'> & { title: ReactNode }) {
  return <Tooltip content={title} {...props} />
}

/** Around the page (or any part of it): once one tip is open, moving onto another opens it at once, so scanning a
 *  row of buttons or a column of cells doesn't wait out the delay at each. */
export function TooltipGroup({ delay = DELAY, children }: { delay?: number, children: ReactNode }) {
  return <NextFloatingDelayGroup delay={{ open: delay, close: 0 }} timeoutMs={300}>{children}</NextFloatingDelayGroup>
}
