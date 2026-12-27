import type { ReactElement } from 'react';
import { type Peer, type Row } from './catalog.js';
export interface CatalogTableProps {
    /** One mode's rows, from `mergeCatalogs` */
    rows: readonly Row[];
    className?: string;
}
/**
 * One mode's datasets: what each is, what it covers, where it comes from, and who holds it, with its links. The
 * site's own rows have their dataset's `id` as their element `id`, so a peer can link to them. Below 640 px of width,
 * each row is a card.
 */
export declare function CatalogTable({ rows, className }: CatalogTableProps): ReactElement;
/** A peer whose catalog didn't load: one line, linking to its Data page */
export declare function PeerFailed({ peer: { data } }: {
    peer: Peer;
}): ReactElement;
//# sourceMappingURL=CatalogTable.d.ts.map