import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { FloatingFocusManager, autoUpdate, safePolygon, useDismiss, useFloating, useFocus, useHover, useInteractions, useMergeRefs, useNextDelayGroup, useRole, } from '@floating-ui/react';
import { cloneElement, isValidElement, useCallback, useEffect, useRef, useState, } from 'react';
import { Box, Content, length, middleware, refOf, useDroppedRefWarning, } from './Tooltip.js';
const CARD_DELAY = 400;
const CARD_CLOSE_DELAY = 200;
/** Whether a `TooltipGroup`'s delay says one of its tips or cards is open now (or was a moment ago). */
function atOnce(delay) {
    return (typeof delay === 'number' ? delay : delay.open ?? 0) === 0;
}
/** A card over a link, opened by the pointer resting on it or keyboard focus, after a delay. The pointer can move into
 *  it, and Tab from the target moves into it, so its links are reachable; Escape closes it. A finger's tap goes where
 *  the link goes, opening no card, so a card shouldn't hold the only copy of what it says. */
export function HoverCard({ content, children, placement = 'top-start', delay = CARD_DELAY, closeDelay = CARD_CLOSE_DELAY, onIntent, arrow = false, width, cardProps, }) {
    const [open, setOpen] = useState(false);
    // Keyboard focus opens the card after the delay, as the pointer does: `useFocus` would open it at once
    const focusing = useRef(undefined);
    useEffect(() => () => clearTimeout(focusing.current), []);
    const arrowRef = useRef(null);
    const target = useRef(null);
    const { refs, floatingStyles, context } = useFloating({
        open,
        onOpenChange(next, _event, reason) {
            const hover = reason === 'hover' || reason === 'safe-polygon';
            if (next || !hover)
                clearTimeout(focusing.current);
            if (next && reason === 'focus') {
                onIntent?.();
                focusing.current = setTimeout(() => setOpen(true), delay);
                return;
            }
            const inside = !next && !!refs.floating.current?.contains(document.activeElement);
            // The pointer leaving doesn't close a card the keyboard is in
            if (inside && hover)
                return;
            setOpen(next);
            // Escape from inside the card goes back to its target. (`useFocus` then doesn't reopen it.)
            if (inside && reason === 'escape-key' && target.current instanceof HTMLElement)
                target.current.focus();
        },
        placement,
        middleware: middleware(arrow ? arrowRef : null),
        whileElementsMounted: autoUpdate,
    });
    const { delayRef, hasProvider } = useNextDelayGroup(context);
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
    ]);
    const child = isValidElement(children) ? children : null;
    const setTarget = useCallback((el) => {
        target.current = el;
        refs.setReference(el);
    }, [refs]);
    const ref = useMergeRefs([setTarget, child ? refOf(child) : undefined]);
    const none = content === undefined || content === null || content === false || content === '';
    useDroppedRefWarning(none ? null : child, target);
    if (none)
        return _jsx(_Fragment, { children: children });
    const own = (child?.props ?? {});
    const handlers = {
        onPointerEnter(event) {
            own.onPointerEnter?.(event);
            if (event.pointerType !== 'touch')
                onIntent?.();
        },
        onKeyDown(event) {
            own.onKeyDown?.(event);
            // Before the card opens, when `useDismiss` isn't listening yet
            if (event.key === 'Escape')
                clearTimeout(focusing.current);
        },
    };
    return (_jsxs(_Fragment, { children: [child
                ? cloneElement(child, { ...getReferenceProps({ ...child.props, ...handlers }), ref })
                : _jsx("span", { className: "tk-card-ref", ref: ref, tabIndex: 0, ...getReferenceProps(handlers), children: children }), open && (_jsx(Box, { kind: "card", setFloating: refs.setFloating, floatingStyles: floatingStyles, context: context, arrowRef: arrowRef, arrow: arrow, vars: length('--tk-card-width', width), 
                // Focusable, so a click on its text keeps it open when keyboard focus opened it
                props: { ...getFloatingProps(), tabIndex: -1 }, tipProps: cardProps, 
                // Tab from the target goes into the card, and out of it to what follows the target. Focus goes back to the
                // target only after Escape (above): the manager's would on any close, a hover's too, when nothing has focus
                around: box => _jsx(FloatingFocusManager, { context: context, modal: false, initialFocus: -1, returnFocus: false, children: box }), children: _jsx(Content, { content: content }) }))] }));
}
//# sourceMappingURL=HoverCard.js.map