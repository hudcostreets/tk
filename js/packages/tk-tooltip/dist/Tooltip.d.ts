import { type Placement } from '@floating-ui/react';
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
    /** The element the tip points at. It may change between renders. */
    anchor: Element;
}
/** A tip on hover or keyboard focus (not on a click's focus), closed by Escape. */
export declare function Tooltip({ content, children, placement, delay, interactive, pinnable, cell, mouseOnly, arrow, tipProps, }: TooltipProps): string | number | bigint | boolean | Iterable<ReactNode> | Promise<string | number | bigint | boolean | import("react").ReactPortal | ReactElement<unknown, string | import("react").JSXElementConstructor<any>> | Iterable<ReactNode> | null | undefined> | import("react").JSX.Element | null | undefined;
/** A tip for an element whose hover something else tracks, and which mounts this while it's hovered: use-kbd's
 *  `SpeedDial` (its `TooltipRenderer`). The tip follows `anchor` from one render to the next, since `SpeedDial` keeps
 *  one mounted as the pointer moves between its buttons. */
export declare function AnchorTooltip({ title, anchor, placement, arrow, tipProps }: AnchorTooltipProps): import("react").JSX.Element;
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