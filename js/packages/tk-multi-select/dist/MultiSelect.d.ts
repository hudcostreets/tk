import { type Placement } from '@floating-ui/react';
import { type ComponentType, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { type Empty } from './selection.js';
export interface Item<T extends string> {
    value: T;
    /** Default: `value`. */
    label?: string;
    /** A swatch before the label, which solos the item when clicked. */
    color?: string;
    /** A page about the item, linked at the row's end (`renderLink`). */
    href?: string;
    /** Shown by `Tip`, around the row's label. */
    tip?: ReactNode;
}
/** Values checked and unchecked as one row, with a tri-state checkbox. Groups may overlap. */
export interface Group<T extends string> {
    label: string;
    values: readonly T[];
    /** A swatch, and the row's accent while the whole group is selected. */
    color?: string;
}
/** Groups listed above the items. */
export interface GroupSection<T extends string> {
    /** "Lines", "Regions". Leave out for a single section that needs no heading. */
    heading?: string;
    groups: readonly Group<T>[];
}
export interface TipProps {
    content: ReactNode;
    children: ReactElement;
}
/** Attributes for the list's element, including `data-*` ones. */
export type PanelProps = HTMLAttributes<HTMLDivElement> & {
    [data: `data-${string}`]: string | number | boolean | undefined;
};
export interface MultiSelectProps<T extends string> {
    items: readonly Item<T>[];
    /** An empty array shows as all of them: as `defaults` under `empty="default"`, as none under `'allow'`. */
    selected: readonly T[];
    /** Called with the new selection, in `items`' order. */
    onChange: (next: T[]) => void;
    /** Plural noun: "All Stations", "3 Stations", and the item list's heading under headed group sections. */
    label: string;
    /** What unchecking the last checked item does: `'all'` (default) selects them all again, `'default'` selects
     *  `defaults`, `'lock'` won't uncheck it, `'allow'` leaves none. */
    empty?: Empty;
    /** The app's default selection (default: all). The button looks filtered only when the selection differs from it. */
    defaults?: readonly T[];
    groupSections?: readonly GroupSection<T>[];
    /** Groups shown among the items: each one's row where its first member would be, its members indented under it
     *  (Weekend over Saturday and Sunday). For groups that don't overlap; overlapping ones go in `groupSections`. */
    nestedGroups?: readonly Group<T>[];
    /** The button's text, where it returns one: else "All …", "No …", the one item's label, or a count. */
    summary?: (selected: readonly T[]) => ReactNode | undefined;
    disabled?: boolean;
    /** An item's link (to use the app's router); default `<a>`. */
    renderLink?: (item: Item<T>) => ReactNode;
    /** Renders items' `tip`s. */
    Tip?: ComponentType<TipProps>;
    /** Default `'bottom-start'`; the list flips when there's no room. */
    placement?: Placement;
    /** On the button. The list is `.tk-ms-panel`, in a portal. */
    className?: string;
    /** On the list, in its portal: e.g. a `data-*` attribute that an app's outside-click handler looks for. `className`
     *  adds to `tk-ms-panel`; `style` yields to the list's position. */
    panelProps?: PanelProps;
}
/** A dropdown of checkboxes: items, and groups of them, each with an "only" button that selects just it. */
export declare function MultiSelect<T extends string>({ items, selected: given, onChange, label, empty, defaults, groupSections, nestedGroups, summary, disabled, renderLink, Tip, placement, className, panelProps: { className: panelClass, style: panelStyle, ...panelRest }, }: MultiSelectProps<T>): import("react").JSX.Element;
//# sourceMappingURL=MultiSelect.d.ts.map