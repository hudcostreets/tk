import { useCallback, useEffect, useMemo, useRef } from 'react';
/**
 * `run`, bounded: rejects after `timeoutMs` with `label` and `diagnostic()`'s state, and aborts `run`'s signal. For a
 * recorder's step that may hang, so the error says which one did and why.
 */
export async function stage(label, run, diagnostic, timeoutMs = 120_000) {
    const controller = new AbortController();
    let timer;
    try {
        return await Promise.race([
            run(controller.signal),
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    reject(new Error(`${label} timed out after ${timeoutMs}ms: ${JSON.stringify(diagnostic())}`));
                    controller.abort();
                }, timeoutMs);
            }),
        ]);
    }
    finally {
        clearTimeout(timer);
    }
}
/**
 * Movie mode, for a recorder that steps through moments and screenshots each: put `seek` on `window` for it (e.g.
 * `window.__replay = { start, seek }`), and call `onFrame` after each draw.
 */
export function useMovieSeek({ on, setT, ready, map, timeoutMs }) {
    const latest = useRef({ setT, ready, map });
    latest.current = { setT, ready, map };
    const drawn = useRef(null);
    const waiters = useRef(new Set());
    const notify = useCallback(() => { for (const w of [...waiters.current])
        w(); }, []);
    useEffect(notify);
    const onFrame = useCallback((t) => {
        drawn.current = t;
        notify();
    }, [notify]);
    const chain = useRef(Promise.resolve());
    const seek = useCallback((t) => {
        const waitFor = (pred, signal) => new Promise((resolve, reject) => {
            if (pred())
                return resolve();
            const cleanup = () => { waiters.current.delete(w); signal.removeEventListener('abort', abort); };
            const abort = () => { cleanup(); reject(new Error('Seek aborted')); };
            const w = () => { if (pred()) {
                cleanup();
                resolve();
            } };
            waiters.current.add(w);
            signal.addEventListener('abort', abort, { once: true });
        });
        const run = async () => {
            if (!on)
                throw new Error('Movie mode is off');
            const diagnostic = () => {
                const m = latest.current.map?.();
                return { t, ready: latest.current.ready(t), drawn: drawn.current, mapLoaded: m?.loaded() ?? null, tilesLoaded: m?.areTilesLoaded() ?? null };
            };
            const step = (label, run) => stage(`Seek to ${t}: ${label}`, run, diagnostic, timeoutMs);
            latest.current.setT(t);
            await step('data', signal => waitFor(() => latest.current.ready(t), signal));
            await step('deck draw', signal => waitFor(() => drawn.current === t, signal));
            const { map } = latest.current;
            if (!map)
                return;
            await step('map', signal => waitFor(() => !!map(), signal));
            const m = map();
            await step('map tiles', signal => new Promise((resolve, reject) => {
                const cleanup = () => { m.off('idle', check); signal.removeEventListener('abort', abort); };
                const abort = () => { cleanup(); reject(new Error('Seek aborted')); };
                const check = () => { if (m.loaded() && m.areTilesLoaded()) {
                    cleanup();
                    resolve();
                } };
                // Listening before checking, so as not to miss the map going idle
                m.on('idle', check);
                signal.addEventListener('abort', abort, { once: true });
                check();
            }));
        };
        const p = chain.current.then(run);
        chain.current = p.catch(() => { });
        return p;
    }, [on, timeoutMs]);
    return useMemo(() => ({ seek, onFrame }), [seek, onFrame]);
}
//# sourceMappingURL=movie.js.map