import {
  FloatingArrow, FloatingPortal, NextFloatingDelayGroup, arrow as arrowTo, autoUpdate, flip, offset, safePolygon, shift, size,
  useDismiss, useFloating, useFocus, useHover, useInteractions, useMergeRefs, useNextDelayGroup, useRole,
  type FloatingContext, type Middleware, type Placement,
} from '@floating-ui/react'
import {
  cloneElement, isValidElement, useCallback, useLayoutEffect, useRef, useState, version,
  type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactElement, type ReactNode, type Ref, type RefObject,
} from 'react'

/** Attributes for the tip's element, including `data-*` ones. */
export type TipElementProps = HTMLAttributes<HTMLDivElement> & { [data: `data-${string}`]: string | number | boolean | undefined }

/** How a tip looks and where it goes: shared by `Tooltip` and `AnchorTooltip`. */
export interface TipLook {
  placement?: Placement
  /** Draw an arrow from the tip to its target. */
  arrow?: boolean
  /** Attributes for the tip's element: a class, a style, or a `data-*` attribute other code looks for. */
  tipProps?: TipElementProps
}

export interface TooltipProps extends TipLook {
  /** What the tip says. Without it (`null`, `undefined`, `false` or `''`), `children` render alone. */
  content: ReactNode
  /** What the tip is about. One element gets the tip's ref and handlers, keeping its own: it has to pass the ref on to
   *  a DOM element. Anything else (text, several elements) is wrapped in a `<span>`. */
  children: ReactNode
  /** Milliseconds the pointer must rest before the tip opens. A `TooltipGroup` replaces it with its own. */
  delay?: number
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
  /** The element the tip points at. It may change between renders. */
  anchor: Element
}

/** The delay before a tip opens, when none is given. */
const DELAY = 80

function cls(...names: (string | false | undefined)[]): string {
  return names.filter(Boolean).join(' ')
}

/** The ref an element was given. React 19 keeps it in `props`; React 18 on the element, where 19 warns on reading it. */
function refOf(element: ReactElement): Ref<Element> | undefined {
  return Number(version.split('.')[0]) >= 19
    ? (element.props as { ref?: Ref<Element> }).ref
    : (element as unknown as { ref?: Ref<Element> }).ref
}

function middleware(arrowRef: RefObject<SVGSVGElement | null> | null): Middleware[] {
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

interface BoxProps {
  setFloating: (el: HTMLElement | null) => void
  floatingStyles: CSSProperties
  context: FloatingContext
  arrowRef: RefObject<SVGSVGElement | null>
  arrow: boolean
  /** The tip element's props: from `getFloatingProps`, or given. */
  props: Record<string, unknown>
  tipProps: TipElementProps | undefined
  children: ReactNode
}

/** The tip itself, in a portal so no ancestor's `overflow` clips it. */
function Box({ setFloating, floatingStyles, context, arrowRef, arrow, props, tipProps = {}, children }: BoxProps) {
  const { className, style, ...rest } = tipProps
  return (
    <FloatingPortal>
      <div ref={setFloating} {...rest} {...props} className={cls('tk-tip', className)} style={{ ...style, ...floatingStyles }}>
        {children}
        {arrow && <FloatingArrow ref={arrowRef} context={context} className="tk-tip-arrow" strokeWidth={1} />}
      </div>
    </FloatingPortal>
  )
}

/** A tip on hover or keyboard focus (not on a click's focus), closed by Escape. */
export function Tooltip({
  content, children, placement, delay = DELAY, interactive = false, pinnable = false, cell = false, mouseOnly = false, arrow = false, tipProps,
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
      delay: hasProvider ? () => delayRef.current : { open: delay, close: 0 },
      ...interactive ? { handleClose: safePolygon() } : {},
    }),
    // Not on a click's focus: a button keeps focus after it's clicked, which would hold its tip open
    useFocus(context, { visibleOnly: true }),
    useDismiss(context),
    useRole(context, { role: 'tooltip' }),
  ])
  const child = isValidElement(children) ? children as ReactElement<Record<string, unknown>> : null
  // `cell`: position against, and listen for the pointer on, the enclosing cell
  const setTarget = useCallback((el: Element | null) => {
    setReference(cell && el ? el.closest('td, th') ?? el : el)
  }, [cell, setReference])
  const ref = useMergeRefs([setTarget, child ? refOf(child) : undefined])

  if (content === undefined || content === null || content === false || content === '') return <>{children}</>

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
          setFloating={setFloating}
          floatingStyles={floatingStyles}
          context={context}
          arrowRef={arrowRef}
          arrow={arrow}
          props={{
            ...getFloatingProps(),
            ...interactive || pinned ? { 'data-interactive': '' } : {},
            ...pinnable ? { 'data-pinnable': '' } : {},
            ...pinned ? { 'data-pinned': '' } : {},
          }}
          tipProps={tipProps}
        >
          {content}
        </Box>
      )}
    </>
  )
}

/** A tip for an element whose hover something else tracks, and which mounts this while it's hovered: use-kbd's
 *  `SpeedDial` (its `TooltipRenderer`). The tip follows `anchor` from one render to the next, since `SpeedDial` keeps
 *  one mounted as the pointer moves between its buttons. */
export function AnchorTooltip({ title, anchor, placement = 'left', arrow = false, tipProps }: AnchorTooltipProps) {
  const arrowRef = useRef<SVGSVGElement>(null)
  const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
    open: true,
    placement,
    middleware: middleware(arrow ? arrowRef : null),
    whileElementsMounted: autoUpdate,
  })
  // Not `useFloating`'s `elements.reference` option, which keeps the first element it's given
  useLayoutEffect(() => { setReference(anchor) }, [setReference, anchor])
  return (
    <Box
      setFloating={setFloating}
      floatingStyles={floatingStyles}
      context={context}
      arrowRef={arrowRef}
      arrow={arrow}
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
