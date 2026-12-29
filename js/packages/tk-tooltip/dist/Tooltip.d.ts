import { type FloatingContext, type Middleware, type Placement, type VirtualElement } from '@floating-ui/react';
import { type CSSProperties, type HTMLAttributes, type ReactElement, type ReactNode, type Ref, type RefObject } from 'react';
/** Attributes for the tip's element, including `data-*` ones. */
export type TipElementProps = HTMLAttributes<HTMLDivElement> & {
    [data: `data-${string}`]: string | number | boolean | undefined;
};
/** What a tip or card shows. A function is called only while it's open, as a component of its own, so it may use
 *  hooks: e.g. a query for what it shows, run when it opens rather than for every target on the page. */
export type TipContent = ReactNode | (() => ReactNode);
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
    /** What the tip says, or a function that returns it, called only while the tip is open. Without it (`null`,
     *  `undefined`, `false` or `''`), `children` render alone. */
    content: TipContent;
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
export declare function cls(...names: (string | false | undefined)[]): string;
/** The ref an element was given. React 19 keeps it in `props`; React 18 on the element, where 19 warns on reading it. */
export declare function refOf(element: ReactElement): Ref<Element> | undefined;
export declare function middleware(arrowRef: RefObject<SVGSVGElement | null> | null): Middleware[];
/** A length for a custom property: pixels, or any CSS length. */
export declare function length(name: string, value: number | string | undefined): Record<string, string>;
/** `content`, called if it's a function: here, so its hooks are its own, and run only while it's open. */
export declare function Content({ content }: {
    content: TipContent;
}): import("react").JSX.Element;
interface BoxProps {
    /** `tip` or `card`: the element's class (`tk-tip`, `tk-card`), and its arrow's */
    kind: 'tip' | 'card';
    setFloating: (el: HTMLElement | null) => void;
    floatingStyles: CSSProperties;
    context: FloatingContext;
    arrowRef: RefObject<SVGSVGElement | null>;
    arrow: boolean;
    /** Custom properties for the element, e.g. its width */
    vars: Record<string, string>;
    /** The tip element's props: from `getFloatingProps`, or given. */
    props: Record<string, unknown>;
    tipProps: TipElementProps | undefined;
    /** Around the element, inside the portal: `HoverCard`'s focus manager. (Here, it would be in every tip's bundle.) */
    around?: ((box: ReactElement) => ReactElement) | undefined;
    children: ReactNode;
}
/** The tip or card itself, in a portal so no ancestor's `overflow` clips it. */
export declare function Box({ kind, setFloating, floatingStyles, context, arrowRef, arrow, vars, props, tipProps, around, children }: BoxProps): import("react").JSX.Element;
/** A tip on hover or keyboard focus (not on a click's focus), closed by Escape. */
export declare function Tooltip({ content, children, placement, delay, closeDelay, interactive, pinnable, cell, mouseOnly, arrow, maxWidth, tipProps, }: TooltipProps): ReactElement;
/** In development, say so when a child element never passes the tip's ref on to a DOM element, which leaves the tip
 *  with nothing to open on: e.g. a component that takes only its own props. Once per tip. */
export declare function useDroppedRefWarning(child: ReactElement | null, target: RefObject<Element | null>): void;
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
export {};
//# sourceMappingURL=Tooltip.d.ts.map