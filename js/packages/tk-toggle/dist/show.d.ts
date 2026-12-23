/** What toggles show: each option's icon (where it has one), or its text. */
export type Show = 'icons' | 'text';
export interface ShowSetting {
    get(): Show;
    set(show: Show): void;
    /** Icons to text, or back. */
    toggle(): void;
    subscribe(listener: () => void): () => void;
    /** The setting, in a component: it re-renders when the setting changes. */
    useShow(): Show;
}
/**
 * A site-wide "icons or text" setting for toggles, kept in `localStorage` under `key`. Make one per site, at module
 * level, and pass `useShow()` to each toggle's `show`.
 *
 * A change reaches every tab, and every copy of this package on the page: it's announced as a `storage` event in this
 * tab too, which also keeps it working in this tab where `localStorage` can't be written.
 */
export declare function showSetting(key: string, fallback?: Show): ShowSetting;
//# sourceMappingURL=show.d.ts.map