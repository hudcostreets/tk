/**
 * The `/catalog.json` format: a site's data, by mode and level of detail, and who holds it. Reading a peer's, and
 * merging it with the site's own. DOM-free.
 */
/** The modes Data pages group rows by, in their order. Add to it as sites join: a new mode is a new version of this
 *  package, not of the format. */
export declare const MODES: readonly [{
    readonly id: "bus";
    readonly title: "Bus";
}, {
    readonly id: "commuter-rail";
    readonly title: "Commuter rail";
}, {
    readonly id: "light-rail";
    readonly title: "Light rail";
}, {
    readonly id: "path";
    readonly title: "PATH";
}, {
    readonly id: "ferry";
    readonly title: "Ferry";
}, {
    readonly id: "bike";
    readonly title: "Bike";
}, {
    readonly id: "bridges-tunnels";
    readonly title: "Bridges and tunnels";
}, {
    readonly id: "airports";
    readonly title: "Airports";
}, {
    readonly id: "crashes";
    readonly title: "Crashes";
}];
export type Mode = typeof MODES[number]['id'];
export interface ModeInfo {
    id: Mode;
    title: string;
}
export interface Link {
    label: string;
    href: string;
}
/** Somewhere a dataset lives, other than the site listing it */
export interface Holder {
    name: string;
    url: string;
}
export interface Site {
    /** Short and stable, e.g. `njt` */
    id: string;
    name: string;
    /** Its root: relative links resolve against it */
    url: string;
    /** Its Data page */
    data: string;
}
export interface Dataset {
    /** Stable, and unique within its site: a peer links to `<site.data>#<id>` */
    id: string;
    mode: Mode;
    what: string;
    /** Years, and where */
    covers: string;
    /** Where the numbers come from */
    source: string;
    /** `'here'` (the site listing it), or a key of its catalog's `holders` */
    holder: string;
    /** The first opens or previews it */
    links: Link[];
}
export declare const VERSION = 1;
export interface Catalog {
    version: typeof VERSION;
    site: Site;
    holders: Record<string, Holder>;
    datasets: Dataset[];
}
/** A catalog that can't be used. `path` is where in it, e.g. `datasets[2].links[0].href`. */
export declare class CatalogError extends Error {
    readonly path: string;
    constructor(path: string, message: string);
}
/**
 * A peer's catalog, checked field by field, with its relative links resolved against its `site.url`. Throws a
 * `CatalogError` for anything it can't use, except a dataset whose mode this version doesn't know: that one is
 * skipped, with a warning, so that a peer can start a mode before every site has the version that names it. Fields it
 * doesn't know are dropped.
 */
export declare function parseCatalog(json: unknown): Catalog;
/** `fetch` and `parseCatalog`. Throws for an HTTP error, or JSON that isn't a catalog. */
export declare function fetchCatalog(href: string, init?: RequestInit): Promise<Catalog>;
/** A peer, as a site lists it */
export interface Peer {
    /** Its `/catalog.json` */
    catalog: string;
    /** Its Data page, linked from `PeerFailed` */
    data: string;
}
/** A dataset, as a Data page shows it */
export interface Row extends Dataset {
    /** The site that lists it */
    site: Site;
    /** Listed by this site, rather than a peer */
    own: boolean;
    /** Who holds it, for the Where column. A peer's own data is named by its host, and links to its row on its Data
     *  page */
    where: Holder;
}
export interface Group {
    mode: ModeInfo;
    rows: Row[];
}
export interface MergeOptions {
    /** The peers' modes to show (default all). The site's own rows all show. */
    peerModes?: readonly Mode[];
    /** The Where column for the site's own data (default `This site`, linking to `/`) */
    here?: Holder;
}
export declare const host: (href: string) => string;
/**
 * Datasets that more than one site lists, by their first link. Each dataset should have one home, so each of these
 * is a row to delete from all but one catalog.
 */
export declare function duplicateLinks(catalogs: readonly Catalog[]): {
    href: string;
    datasets: string[];
}[];
/**
 * The site's own datasets and its peers', grouped by mode in `MODES` order: in each, the site's own first, then each
 * peer's in the order given. Modes with no rows are left out. Warns about datasets more than one site lists.
 */
export declare function mergeCatalogs(own: Catalog, peers: readonly Catalog[], { peerModes, here }?: MergeOptions): Group[];
//# sourceMappingURL=catalog.d.ts.map