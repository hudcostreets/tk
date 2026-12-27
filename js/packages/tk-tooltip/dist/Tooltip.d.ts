import { type Placement, type VirtualElement } from '@floating-ui/react';
import { type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
/** Attributes for the tip's element, including `data-*` ones. */
export type TipElementProps = HTMLAttributes<HTMLDivElement> & {
    [data: `data-${string}`]: string | number | boolean | undefined;
};
/** How a tip looks and where it goes: shared by `Tooltip` and `AnchorTooltip`. */
export interface TipLook {
    placement?: Placement;
    /** Draw an arrow from the tip to its target. */
    arrow?: boolean;
    /** The widest this tip may be: pixels, or any CSS length. Sets `--tk-tip-max-width` on it (default `24em`). */
    maxWidth?: number | string;
    /** Attributes for the tip's element: a class, a style, or a `data-*` attribute other code looks for. */
    tipProps?: TipElementProps;
}
export interface TooltipProps extends TipLook {
    /** What the tip says. Without it (`null`, `undefined`, `false` or `''`), `children` render alone. */
    content: ReactNode;
    /** What the tip is about. One element gets the tip's ref and handlers, keeping its own: it has to pass the ref on to
     *  a DOM element. Anything else (text, several elements) is wrapped in a `<span>`. */
    children: ReactNode;
    /** Milliseconds the pointer must rest before the tip opens. A `TooltipGroup` replaces it with its own. */
    delay?: number;
    /** Milliseconds the tip stays after the pointer leaves: `0`. A little keeps a list of flush targets from flickering
     *  as the pointer scans down it. */
    closeDelay?: number;
    /** The pointer may move into the tip, to select or click what's in it. */
    interactive?: boolean;
    /** A click on the target pins the tip open, and makes it interactive; another click, Escape or a click elsewhere
     *  lets go. */
    pinnable?: boolean;
    /** Use the enclosing table cell (`<td>` or `<th>`) as the target, so a column of tips leaves no gaps between them,
     *  and place the tip to the right by default, where it doesn't cover the next row. */
    cell?: boolean;
    /** Open on a mouse's hover only, not when a finger touches the target. */
    mouseOnly?: boolean;
}
export interface AnchorTooltipProps extends TipLook {
    title: ReactNode;
    /** What the tip points at: an element, or a point (`pointAt`). It may change between renders. */
    anchor: Element | VirtualElement;
}
/** A point for `AnchorTooltip` to point at, e.g. the pointer, or a value in a chart. Without `within`, `x` and `y` are
 *  viewport pixels (`clientX`, `clientY`). With it, they're from `within`'s top left corner: in its own units for an SVG
 *  element (so a `viewBox` scales them), or pixels for any other. The point follows `within` as the page scrolls. */
export declare function pointAt(x: number, y: number, within?: Element): VirtualElement;
/** A tip on hover or keyboard focus (not on a click's focus), closed by Escape. */
export declare function Tooltip({ content, children, placement, delay, closeDelay, interactive, pinnable, cell, mouseOnly, arrow, maxWidth, tipProps, }: TooltipProps): ReactElement;
/** A tip for something whose hover the page tracks itself, mounted while it should show:
 *  - use-kbd's `SpeedDial` (its `TooltipRenderer`), which keeps one mounted as the pointer moves between its buttons,
 *    so the tip follows `anchor` from one render to the next;
 *  - a point in a chart, or the pointer (`pointAt`);
 *  - one tip for a grid of cells, moved to the hovered one. Escape and `aria-describedby` are then the page's to add. */
export declare function AnchorTooltip({ title, anchor, placement, arrow, maxWidth, tipProps }: AnchorTooltipProps): import("react").JSX.Element;
/** `Tooltip` taking `title` for `content`: use-kbd's `TooltipComponent` (in `ShortcutsModal`), and MUI's shape. */
export declare function TitleTooltip({ title, ...props }: Omit<TooltipProps, 'content'> & {
    title: ReactNode;
}): import("react").JSX.Element;
/** Around the page (or any part of it): once one tip is open, moving onto another opens it at once, so scanning a
 *  row of buttons or a column of cells doesn't wait out the delay at each. */
export declare function TooltipGroup({ delay, children }: {
    delay?: number;
    children: ReactNode;
}): import("react").JSX.Element;
//# sourceMappingURL=Tooltip.d.ts.map