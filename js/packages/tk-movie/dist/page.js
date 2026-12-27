/** Puts `page` on `window` for exporters, until the returned function takes it off */
export function exposeMovie(page) {
    window.__movie = page;
    return () => {
        if (window.__movie === page)
            delete window.__movie;
    };
}
//# sourceMappingURL=page.js.map