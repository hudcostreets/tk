import {
  FloatingFocusManager, autoUpdate, safePolygon, useDismiss, useFloating, useFocus, useHover, useInteractions, useMergeRefs, useNextDelayGroup,
  useRole, type Placement,
} from '@floating-ui/react'
import {
  cloneElement, isValidElement, useCallback, useEffect, useRef, useState,
  type KeyboardEvent, type PointerEvent, type ReactElement, type ReactNode,
} from 'react'

import {
  Box, Content, length, middleware, refOf, useDroppedRefWarning, type TipContent, type TipElementProps,
} from './Tooltip.js'

export interface HoverCardProps {
  /** What the card shows: links, a photo, a small map. A function is called only while the card is open, as a component
   *  of its own, so it may use hooks: e.g. a query for what it shows, run when the pointer lands rather than for every
   *  link on the page. Without content (`null`, `undefined`, `false` or `''`), `children` render alone. */
  content: TipContent
  /** What the card is about: usually a link, which still goes where it goes on a click or tap. One element gets the
   *  card's ref and handlers, keeping its own, as with `Tooltip`. Anything else is wrapped in a focusable `<span>`. */
  children: ReactNode
  /** `'top-start'`: above the target, aligned with its start, or below it where there's no room above. */
  placement?: Placement
  /** Milliseconds the pointer must rest, or keyboard focus stay, before the card opens, so a pointer crossing a list
   *  of links doesn't flash cards. In a `TooltipGroup`, while another of its tips or cards is open, it opens at once. */
  delay?: number
  /** Milliseconds the card stays after the pointer leaves, so the pointer can travel into it. */
  closeDelay?: number
  /** Called as the pointer enters the target, or keyboard focus lands on it, before the delay ends: to start fetching
   *  what the card shows, so it opens full. */
  onIntent?: () => void
  /** Draw an arrow from the card to its target. */
  arrow?: boolean
  /** The card's width: pixels, or any CSS length. Sets `--tk-card-width` on it (default `20em`). It narrows where the
   *  viewport has less room. */
  width?: number | string
  /** Attributes for the card's element: a class, a style, an `aria-label`, or a `data-*` attribute. */
  cardProps?: TipElementProps
}

const CARD_DELAY = 400
const CARD_CLOSE_DELAY = 200

/** Whether a `TooltipGroup`'s delay says one of its tips or cards is open now (or was a moment ago). */
function atOnce(delay: number | Partial<{ open: number | undefined }>): boolean {
  return (typeof delay === 'number' ? delay : delay.open ?? 0) === 0
}

/** A card over a link, opened by the pointer resting on it or keyboard focus, after a delay. The pointer can move into
 *  it, and Tab from the target moves into it, so its links are reachable; Escape closes it. A finger's tap goes where
 *  the link goes, opening no card, so a card shouldn't hold the only copy of what it says. */
export function HoverCard({
  content, children, placement = 'top-start', delay = CARD_DELAY, closeDelay = CARD_CLOSE_DELAY, onIntent, arrow = false,
  width, cardProps,
}: HoverCardProps): ReactElement {
  const [open, setOpen] = useState(false)
  // Keyboard focus opens the card after the delay, as the pointer does: `useFocus` would open it at once
  const focusing = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(focusing.current), [])
  const arrowRef = useRef<SVGSVGElement>(null)
  const target = useRef<Element | null>(null)
  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange(next, _event, reason) {
      const hover = reason === 'hover' || reason === 'safe-polygon'
      if (next || !hover) clearTimeout(focusing.current)
      if (next && reason === 'focus') {
        onIntent?.()
        focusing.current = setTimeout(() => setOpen(true), delay)
        return
      }
      const inside = !next && !!refs.floating.current?.contains(document.activeElement)
      // The pointer leaving doesn't close a card the keyboard is in
      if (inside && hover) return
      setOpen(next)
      // Escape from inside the card goes back to its target. (`useFocus` then doesn't reopen it.)
      if (inside && reason === 'escape-key' && target.current instanceof HTMLElement) target.current.focus()
    },
    placement,
    middleware: middleware(arrow ? arrowRef : null),
    whileElementsMounted: autoUpdate,
  })
  const { delayRef, hasProvider } = useNextDelayGroup(context)
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useHover(context, {
      move: false,
      // A tap goes where the link goes
      mouseOnly: true,
      delay: () => ({ open: hasProvider && atOnce(delayRef.current) ? 0 : delay, close: closeDelay }),
      handleClose: safePolygon(),
    }),
    // Not on a click's focus, which is about to navigate
    useFocus(context, { visibleOnly: true }),
    useDismiss(context),
    useRole(context, { role: 'dialog' }),
  ])
  const child = isValidElement(children) ? children as ReactElement<Record<string, unknown>> : null
  const setTarget = useCallback((el: Element | null) => {
    target.current = el
    refs.setReference(el)
  }, [refs])
  const ref = useMergeRefs([setTarget, child ? refOf(child) : undefined])
  const none = content === undefined || content === null || content === false || content === ''
  useDroppedRefWarning(none ? null : child, target)

  if (none) return <>{children}</>

  const own = (child?.props ?? {}) as { onPointerEnter?: (event: PointerEvent) => void, onKeyDown?: (event: KeyboardEvent) => void }
  const handlers = {
    onPointerEnter(event: PointerEvent) {
      own.onPointerEnter?.(event)
      if (event.pointerType !== 'touch') onIntent?.()
    },
    onKeyDown(event: KeyboardEvent) {
      own.onKeyDown?.(event)
      // Before the card opens, when `useDismiss` isn't listening yet
      if (event.key === 'Escape') clearTimeout(focusing.current)
    },
  }
  return (
    <>
      {child
        ? cloneElement(child, { ...getReferenceProps({ ...child.props, ...handlers }), ref })
        : <span className="tk-card-ref" ref={ref} tabIndex={0} {...getReferenceProps(handlers)}>{children}</span>}
      {open && (
        <Box
          kind="card"
          setFloating={refs.setFloating}
          floatingStyles={floatingStyles}
          context={context}
          arrowRef={arrowRef}
          arrow={arrow}
          vars={length('--tk-card-width', width)}
          // Focusable, so a click on its text keeps it open when keyboard focus opened it
          props={{ ...getFloatingProps(), tabIndex: -1 }}
          tipProps={cardProps}
          // Tab from the target goes into the card, and out of it to what follows the target. Focus goes back to the
          // target only after Escape (above): the manager's would on any close, a hover's too, when nothing has focus
          around={box => <FloatingFocusManager context={context} modal={false} initialFocus={-1} returnFocus={false}>{box}</FloatingFocusManager>}
        >
          <Content content={content} />
        </Box>
      )}
    </>
  )
}
