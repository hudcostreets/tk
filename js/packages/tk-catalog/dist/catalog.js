/**
 * The `/catalog.json` format: a site's data, by mode and level of detail, and who holds it. Reading a peer's, and
 * merging it with the site's own. DOM-free.
 */
/** The modes Data pages group rows by, in their order. Add to it as sites join: a new mode is a new version of this
 *  package, not of the format. */
export const MODES = [
    { id: 'bus', title: 'Bus' },
    { id: 'commuter-rail', title: 'Commuter rail' },
    { id: 'light-rail', title: 'Light rail' },
    { id: 'path', title: 'PATH' },
    { id: 'ferry', title: 'Ferry' },
    { id: 'bike', title: 'Bike' },
    { id: 'bridges-tunnels', title: 'Bridges and tunnels' },
    { id: 'airports', title: 'Airports' },
    { id: 'crashes', title: 'Crashes' },
];
const MODE_IDS = new Set(MODES.map(({ id }) => id));
export const VERSION = 1;
/** A catalog that can't be used. `path` is where in it, e.g. `datasets[2].links[0].href`. */
export class CatalogError extends Error {
    path;
    constructor(path, message) {
        super(`${path}: ${message}`);
        this.name = 'CatalogError';
        this.path = path;
    }
}
function obj(v, path) {
    if (typeof v !== 'object' || v === null || Array.isArray(v))
        throw new CatalogError(path, v === undefined ? 'missing' : 'not an object');
    return v;
}
function arr(v, path) {
    if (!Array.isArray(v))
        throw new CatalogError(path, v === undefined ? 'missing' : 'not a list');
    return v;
}
function str(o, key, path) {
    const v = o[key];
    if (typeof v !== 'string' || v === '')
        throw new CatalogError(`${path}.${key}`, v === undefined ? 'missing' : 'not a string, or empty');
    return v;
}
/** Resolved against `base`, and http(s) only: a peer's `javascript:` link mustn't reach an `href` */
function url(href, base, path) {
    let u;
    try {
        u = new URL(href, base);
    }
    catch {
        throw new CatalogError(path, `not a URL: ${JSON.stringify(href)}`);
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:')
        throw new CatalogError(path, `not http(s): ${JSON.stringify(href)}`);
    return u.href;
}
/**
 * A peer's catalog, checked field by field, with its relative links resolved against its `site.url`. Throws a
 * `CatalogError` for anything it can't use, except a dataset whose mode this version doesn't know: that one is
 * skipped, with a warning, so that a peer can start a mode before every site has the version that names it. Fields it
 * doesn't know are dropped.
 */
export function parseCatalog(json) {
    const root = obj(json, 'catalog');
    if (root.version !== VERSION)
        throw new CatalogError('version', `${JSON.stringify(root.version)}, not ${VERSION}`);
    const s = obj(root.site, 'site');
    const base = url(str(s, 'url', 'site'), undefined, 'site.url');
    const site = {
        id: str(s, 'id', 'site'),
        name: str(s, 'name', 'site'),
        url: base,
        data: url(str(s, 'data', 'site'), base, 'site.data'),
    };
    const holders = {};
    for (const [key, v] of Object.entries(obj(root.holders ?? {}, 'holders'))) {
        const path = `holders.${key}`;
        if (key === 'here')
            throw new CatalogError(path, '"here" means the site itself');
        const h = obj(v, path);
        holders[key] = { name: str(h, 'name', path), url: url(str(h, 'url', path), base, `${path}.url`) };
    }
    const ids = new Set();
    const datasets = [];
    arr(root.datasets, 'datasets').forEach((v, i) => {
        const path = `datasets[${i}]`;
        const d = obj(v, path);
        const id = str(d, 'id', path);
        if (ids.has(id))
            throw new CatalogError(`${path}.id`, `${JSON.stringify(id)} is listed twice`);
        ids.add(id);
        const mode = str(d, 'mode', path);
        const holder = str(d, 'holder', path);
        if (holder !== 'here' && !Object.hasOwn(holders, holder))
            throw new CatalogError(`${path}.holder`, `${JSON.stringify(holder)} isn't in holders`);
        const links = arr(d.links, `${path}.links`).map((l, j) => {
            const lp = `${path}.links[${j}]`;
            const o = obj(l, lp);
            return { label: str(o, 'label', lp), href: url(str(o, 'href', lp), base, `${lp}.href`) };
        });
        const dataset = { id, what: str(d, 'what', path), covers: str(d, 'covers', path), source: str(d, 'source', path), holder, links };
        if (MODE_IDS.has(mode)) {
            datasets.push({ ...dataset, mode: mode });
        }
        else {
            console.warn(`tk-catalog: skipping ${site.id}'s ${JSON.stringify(id)}: mode ${JSON.stringify(mode)} is newer than this version of tk-catalog`);
        }
    });
    return { version: VERSION, site, holders, datasets };
}
/** `fetch` and `parseCatalog`. Throws for an HTTP error, or JSON that isn't a catalog. */
export async function fetchCatalog(href, init) {
    const res = await fetch(href, init);
    if (!res.ok)
        throw new Error(`${href}: ${res.status} ${res.statusText}`.trimEnd());
    return parseCatalog(await res.json());
}
export const host = (href) => new URL(href).host;
/** A link's absolute URL, for comparing catalogs: a site's own catalog can have relative links */
const absolute = (href, site) => new URL(href, site.url).href;
/**
 * Datasets that more than one site lists, by their first link. Each dataset should have one home, so each of these
 * is a row to delete from all but one catalog.
 */
export function duplicateLinks(catalogs) {
    const by = new Map();
    for (const { site, datasets } of catalogs) {
        for (const { id, links: [first] } of datasets) {
            if (!first)
                continue;
            const href = absolute(first.href, site);
            const entry = by.get(href) ?? { sites: new Set(), datasets: [] };
            entry.sites.add(site.id);
            entry.datasets.push(`${site.id}#${id}`);
            by.set(href, entry);
        }
    }
    return [...by].filter(([, { sites }]) => sites.size > 1).map(([href, { datasets }]) => ({ href, datasets }));
}
/**
 * The site's own datasets and its peers', grouped by mode in `MODES` order: in each, the site's own first, then each
 * peer's in the order given. Modes with no rows are left out. Warns about datasets more than one site lists.
 */
export function mergeCatalogs(own, peers, { peerModes, here = { name: 'This site', url: '/' } } = {}) {
    for (const { href, datasets } of duplicateLinks([own, ...peers])) {
        console.warn(`tk-catalog: ${datasets.join(' and ')} have the same first link, ${href}: each dataset should have one home`);
    }
    const rows = (catalog, isOwn) => catalog.datasets
        .filter(({ mode }) => isOwn || !peerModes || peerModes.includes(mode))
        .map(dataset => {
        const where = dataset.holder !== 'here'
            ? catalog.holders[dataset.holder]
            : isOwn ? here : { name: host(catalog.site.url), url: `${catalog.site.data}#${encodeURIComponent(dataset.id)}` };
        if (!where)
            throw new CatalogError(`${catalog.site.id}#${dataset.id}.holder`, `${JSON.stringify(dataset.holder)} isn't in holders`);
        return { ...dataset, site: catalog.site, own: isOwn, where };
    });
    const all = [own, ...peers].flatMap((catalog, i) => rows(catalog, i === 0));
    return MODES
        .map(mode => ({ mode, rows: all.filter(row => row.mode === mode.id) }))
        .filter(({ rows }) => rows.length > 0);
}
//# sourceMappingURL=catalog.js.map