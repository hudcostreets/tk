import { type Placement } from '@floating-ui/react';
import { type ReactElement, type ReactNode } from 'react';
import { type TipContent, type TipElementProps } from './Tooltip.js';
export interface HoverCardProps {
    /** What the card shows: links, a photo, a small map. A function is called only while the card is open, as a component
     *  of its own, so it may use hooks: e.g. a query for what it shows, run when the pointer lands rather than for every
     *  link on the page. Without content (`null`, `undefined`, `false` or `''`), `children` render alone. */
    content: TipContent;
    /** What the card is about: usually a link, which still goes where it goes on a click or tap. One element gets the
     *  card's ref and handlers, keeping its own, as with `Tooltip`. Anything else is wrapped in a focusable `<span>`. */
    children: ReactNode;
    /** `'top-start'`: above the target, aligned with its start, or below it where there's no room above. */
    placement?: Placement;
    /** Milliseconds the pointer must rest, or keyboard focus stay, before the card opens, so a pointer crossing a list
     *  of links doesn't flash cards. In a `TooltipGroup`, while another of its tips or cards is open, it opens at once. */
    delay?: number;
    /** Milliseconds the card stays after the pointer leaves, so the pointer can travel into it. */
    closeDelay?: number;
    /** Called as the pointer enters the target, or keyboard focus lands on it, before the delay ends: to start fetching
     *  what the card shows, so it opens full. */
    onIntent?: () => void;
    /** Draw an arrow from the card to its target. */
    arrow?: boolean;
    /** The card's width: pixels, or any CSS length. Sets `--tk-card-width` on it (default `20em`). It narrows where the
     *  viewport has less room. */
    width?: number | string;
    /** Attributes for the card's element: a class, a style, an `aria-label`, or a `data-*` attribute. */
    cardProps?: TipElementProps;
}
/** A card over a link, opened by the pointer resting on it or keyboard focus, after a delay. The pointer can move into
 *  it, and Tab from the target moves into it, so its links are reachable; Escape closes it. A finger's tap goes where
 *  the link goes, opening no card, so a card shouldn't hold the only copy of what it says. */
export declare function HoverCard({ content, children, placement, delay, closeDelay, onIntent, arrow, width, cardProps, }: HoverCardProps): ReactElement;
//# sourceMappingURL=HoverCard.d.ts.map