import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { host } from './catalog.js';
/** Another origin's links open in a new tab; this site's own don't */
function external(href) {
    const here = typeof location === 'undefined' ? undefined : location.href;
    let other;
    try {
        other = here ? new URL(href, here).origin !== new URL(here).origin : /^https?:/.test(href);
    }
    catch {
        other = false;
    }
    return other ? { target: '_blank', rel: 'noreferrer' } : {};
}
const A = ({ href, label, className }) => (_jsx("a", { className: className, href: href, ...external(href), children: label }));
function CatalogRow({ id, what, covers, source, holder, links, site, own, where }) {
    return (_jsxs("tr", { id: own ? id : undefined, className: own ? undefined : 'tk-cat-peer', "data-site": site.id, "data-holder": holder, children: [_jsx("td", { className: "tk-cat-what", children: what }), _jsx("td", { className: "tk-cat-covers", children: covers }), _jsx("td", { className: "tk-cat-source", children: source }), _jsxs("td", { className: "tk-cat-where", children: [_jsx(A, { className: "tk-cat-holder", href: where.url, label: where.name }), _jsx("span", { className: "tk-cat-links", children: links.map((link, i) => _jsx(A, { ...link }, i)) })] })] }));
}
/**
 * One mode's datasets: what each is, what it covers, where it comes from, and who holds it, with its links. The
 * site's own rows have their dataset's `id` as their element `id`, so a peer can link to them. Below 640 px of width,
 * each row is a card.
 */
export function CatalogTable({ rows, className }) {
    return (_jsx("div", { className: className ? `tk-cat ${className}` : 'tk-cat', children: _jsxs("table", { className: "tk-cat-table", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Data" }), _jsx("th", { children: "Covers" }), _jsx("th", { children: "From" }), _jsx("th", { children: "Where" })] }) }), _jsx("tbody", { children: rows.map(row => _jsx(CatalogRow, { ...row }, `${row.site.id}#${row.id}`)) })] }) }));
}
/** A peer whose catalog didn't load: one line, linking to its Data page */
export function PeerFailed({ peer: { data } }) {
    return (_jsxs("p", { className: "tk-cat-failed", children: ["The list from ", host(data), " didn\u2019t load: see ", _jsx(A, { href: data, label: "its data page" }), "."] }));
}
//# sourceMappingURL=CatalogTable.js.map