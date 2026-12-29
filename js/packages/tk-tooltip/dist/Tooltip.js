import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { FloatingArrow, FloatingPortal, NextFloatingDelayGroup, arrow as arrowTo, autoUpdate, flip, offset, safePolygon, shift, size, useDismiss, useFloating, useFocus, useHover, useInteractions, useMergeRefs, useNextDelayGroup, useRole, } from '@floating-ui/react';
import { cloneElement, isValidElement, useCallback, useEffect, useLayoutEffect, useRef, useState, version, } from 'react';
import { DEV } from './dev.js';
/** A point for `AnchorTooltip` to point at, e.g. the pointer, or a value in a chart. Without `within`, `x` and `y` are
 *  viewport pixels (`clientX`, `clientY`). With it, they're from `within`'s top left corner: in its own units for an SVG
 *  element (so a `viewBox` scales them), or pixels for any other. The point follows `within` as the page scrolls. */
export function pointAt(x, y, within) {
    return {
        ...within ? { contextElement: within } : {},
        getBoundingClientRect() {
            let left = x, top = y;
            if (within) {
                const svg = typeof SVGGraphicsElement !== 'undefined' && within instanceof SVGGraphicsElement;
                const m = svg ? within.getScreenCTM() : null;
                if (m) {
                    left = m.a * x + m.c * y + m.e;
                    top = m.b * x + m.d * y + m.f;
                }
                else {
                    const box = within.getBoundingClientRect();
                    left = box.left + x;
                    top = box.top + y;
                }
            }
            return { x: left, y: top, left, top, right: left, bottom: top, width: 0, height: 0 };
        },
    };
}
/** The delay before a tip opens, when none is given. */
const DELAY = 80;
export function cls(...names) {
    return names.filter(Boolean).join(' ');
}
/** The ref an element was given. React 19 keeps it in `props`; React 18 on the element, where 19 warns on reading it. */
export function refOf(element) {
    return Number(version.split('.')[0]) >= 19
        ? element.props.ref
        : element.ref;
}
export function middleware(arrowRef) {
    return [
        offset(arrowRef ? 8 : 6),
        flip({ padding: 8 }),
        shift({ padding: 8 }),
        // After `shift`, which would otherwise leave the full width available
        size({
            padding: 8,
            apply({ availableWidth, elements: { floating } }) {
                floating.style.setProperty('--tk-tip-room-width', `${Math.max(0, availableWidth)}px`);
            },
        }),
        ...arrowRef ? [arrowTo({ element: arrowRef })] : [],
    ];
}
/** A length for a custom property: pixels, or any CSS length. */
export function length(name, value) {
    return value === undefined ? {} : { [name]: typeof value === 'number' ? `${value}px` : value };
}
/** `content`, called if it's a function: here, so its hooks are its own, and run only while it's open. */
export function Content({ content }) {
    return _jsx(_Fragment, { children: typeof content === 'function' ? content() : content });
}
/** The tip or card itself, in a portal so no ancestor's `overflow` clips it. */
export function Box({ kind, setFloating, floatingStyles, context, arrowRef, arrow, vars, props, tipProps = {}, around, children }) {
    const { className, style, ...rest } = tipProps;
    const box = (_jsxs("div", { ref: setFloating, ...rest, ...props, className: cls(`tk-${kind}`, className), style: { ...style, ...vars, ...floatingStyles }, children: [children, arrow && _jsx(FloatingArrow, { ref: arrowRef, context: context, className: `tk-${kind}-arrow`, strokeWidth: 1 })] }));
    return _jsx(FloatingPortal, { children: around ? around(box) : box });
}
/** A tip on hover or keyboard focus (not on a click's focus), closed by Escape. */
export function Tooltip({ content, children, placement, delay = DELAY, closeDelay = 0, interactive = false, pinnable = false, cell = false, mouseOnly = false, arrow = false, maxWidth, tipProps, }) {
    const [hovered, setHovered] = useState(false);
    const [pinned, setPinned] = useState(false);
    const open = hovered || pinned;
    const arrowRef = useRef(null);
    const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
        open,
        onOpenChange(next, _event, reason) {
            if (!next && (reason === 'escape-key' || reason === 'outside-press'))
                setPinned(false);
            setHovered(next);
        },
        placement: placement ?? (cell ? 'right' : 'top'),
        middleware: middleware(arrow ? arrowRef : null),
        whileElementsMounted: autoUpdate,
    });
    const { delayRef, hasProvider } = useNextDelayGroup(context);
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
    ]);
    const child = isValidElement(children) ? children : null;
    const target = useRef(null);
    // `cell`: position against, and listen for the pointer on, the enclosing cell
    const setTarget = useCallback((el) => {
        target.current = el;
        setReference(cell && el ? el.closest('td, th') ?? el : el);
    }, [cell, setReference]);
    const ref = useMergeRefs([setTarget, child ? refOf(child) : undefined]);
    const none = content === undefined || content === null || content === false || content === '';
    useDroppedRefWarning(none ? null : child, target);
    if (none)
        return _jsx(_Fragment, { children: children });
    const own = child?.props.onClick;
    const onClick = pinnable
        ? (event) => {
            own?.(event);
            setPinned(p => !p);
        }
        : own;
    return (_jsxs(_Fragment, { children: [child
                ? cloneElement(child, { ...getReferenceProps({ ...child.props, ...onClick ? { onClick } : {} }), ref })
                : (_jsx("span", { className: "tk-tip-ref", ref: ref, ...cell || pinnable ? { tabIndex: 0 } : {}, ...pinnable ? { 'data-pinnable': '' } : {}, ...getReferenceProps(onClick ? { onClick } : {}), children: children })), open && (_jsx(Box, { kind: "tip", setFloating: setFloating, floatingStyles: floatingStyles, context: context, arrowRef: arrowRef, arrow: arrow, vars: length('--tk-tip-max-width', maxWidth), props: {
                    ...getFloatingProps(),
                    ...interactive || pinned ? { 'data-interactive': '' } : {},
                    ...pinnable ? { 'data-pinnable': '' } : {},
                    ...pinned ? { 'data-pinned': '' } : {},
                }, tipProps: tipProps, children: _jsx(Content, { content: content }) }))] }));
}
function withClose(delay, close) {
    if (!close)
        return delay;
    return { open: typeof delay === 'number' ? delay : delay?.open ?? 0, close };
}
/** In development, say so when a child element never passes the tip's ref on to a DOM element, which leaves the tip
 *  with nothing to open on: e.g. a component that takes only its own props. Once per tip. */
export function useDroppedRefWarning(child, target) {
    const warned = useRef(false);
    useEffect(() => {
        if (!DEV || !child || target.current || warned.current)
            return;
        warned.current = true;
        const type = child.type;
        const name = typeof type === 'string' ? type : type.displayName ?? type.name ?? 'component';
        console.warn(`tk-tooltip: <${name}> didn't pass the tip's ref on to a DOM element, so its tip can't open. `
            + 'Pass the ref and props it gets on to a DOM element (React 19: `ref` is a prop), or wrap it in a <span>.');
    });
}
/** A tip for something whose hover the page tracks itself, mounted while it should show:
 *  - use-kbd's `SpeedDial` (its `TooltipRenderer`), which keeps one mounted as the pointer moves between its buttons,
 *    so the tip follows `anchor` from one render to the next;
 *  - a point in a chart, or the pointer (`pointAt`);
 *  - one tip for a grid of cells, moved to the hovered one. Escape and `aria-describedby` are then the page's to add. */
export function AnchorTooltip({ title, anchor, placement = 'left', arrow = false, maxWidth, tipProps }) {
    const arrowRef = useRef(null);
    const { refs: { setReference, setPositionReference, setFloating }, floatingStyles, context } = useFloating({
        open: true,
        placement,
        middleware: middleware(arrow ? arrowRef : null),
        whileElementsMounted: autoUpdate,
    });
    // Not `useFloating`'s `elements.reference` option, which keeps the first element it's given
    useLayoutEffect(() => {
        if (anchor instanceof Element)
            setReference(anchor);
        else
            setPositionReference(anchor);
    }, [setReference, setPositionReference, anchor]);
    return (_jsx(Box, { kind: "tip", setFloating: setFloating, floatingStyles: floatingStyles, context: context, arrowRef: arrowRef, arrow: arrow, vars: length('--tk-tip-max-width', maxWidth), props: { role: 'tooltip' }, tipProps: tipProps, children: title }));
}
/** `Tooltip` taking `title` for `content`: use-kbd's `TooltipComponent` (in `ShortcutsModal`), and MUI's shape. */
export function TitleTooltip({ title, ...props }) {
    return _jsx(Tooltip, { content: title, ...props });
}
/** Around the page (or any part of it): once one tip is open, moving onto another opens it at once, so scanning a
 *  row of buttons or a column of cells doesn't wait out the delay at each. */
export function TooltipGroup({ delay = DELAY, children }) {
    return _jsx(NextFloatingDelayGroup, { delay: { open: delay, close: 0 }, timeoutMs: 300, children: children });
}
//# sourceMappingURL=Tooltip.js.map