import { useSyncExternalStore } from 'react';
/**
 * A site-wide "icons or text" setting for toggles, kept in `localStorage` under `key`. Make one per site, at module
 * level, and pass `useShow()` to each toggle's `show`.
 *
 * A change reaches every tab, and every copy of this package on the page: it's announced as a `storage` event in this
 * tab too, which also keeps it working in this tab where `localStorage` can't be written.
 */
export function showSetting(key, fallback = 'icons') {
    const parse = (value) => value === 'icons' || value === 'text' ? value : fallback;
    const read = () => {
        try {
            return parse(window.localStorage.getItem(key));
        }
        catch {
            return fallback;
        }
    };
    const browser = typeof window !== 'undefined';
    let show = browser ? read() : fallback;
    const listeners = new Set();
    if (browser) {
        window.addEventListener('storage', e => {
            // A `null` key: `localStorage` was cleared
            if (e.key !== key && e.key !== null)
                return;
            const next = e.key === null ? read() : parse(e.newValue);
            if (next === show)
                return;
            show = next;
            listeners.forEach(f => f());
        });
    }
    const get = () => show;
    const set = (next) => {
        try {
            window.localStorage.setItem(key, next);
        }
        catch {
            // Private browsing, or storage refused: this tab only
        }
        if (browser)
            window.dispatchEvent(new window.StorageEvent('storage', { key, newValue: next }));
    };
    const subscribe = (listener) => {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    };
    return {
        get,
        set,
        toggle: () => set(show === 'icons' ? 'text' : 'icons'),
        subscribe,
        useShow: () => useSyncExternalStore(subscribe, get, () => fallback),
    };
}
//# sourceMappingURL=show.js.map