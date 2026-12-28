import { useEffect, useRef, useState } from 'react';
import { activeMovie } from './jobs.js';
import { exposeMovie } from './page.js';
/**
 * `window.__movie` while `page` isn't null, e.g. `useMoviePage(movie ? { frames, fps, seek, draw } : null)`. What's put
 * there stays the same object, reading `page` as of the latest render, so an exporter can hold on to it, and `page` can
 * be a new object each render. Pass null until `frames` and `fps` are final: exporters read them once, before recording.
 */
export function useMoviePage(page) {
    const latest = useRef(page);
    latest.current = page;
    const on = page !== null;
    useEffect(() => {
        if (!on)
            return;
        const now = () => {
            if (!latest.current)
                throw new Error('Movie mode is off');
            return latest.current;
        };
        return exposeMovie({
            get frames() { return now().frames; },
            get fps() { return now().fps; },
            seek: i => now().seek(i),
            get draw() {
                const { draw } = now();
                return draw && ((ctx) => draw(ctx));
            },
        });
    }, [on]);
}
/**
 * A hosted job's latest state, polled every `intervalMs` while it's queued or rendering. Null until the first answer;
 * `error` if asking failed.
 */
export function useMovieJob(client, id, intervalMs = 1500) {
    const [state, setState] = useState({ id, job: null, error: null });
    useEffect(() => {
        if (!id)
            return;
        let timer;
        let live = true;
        const poll = async () => {
            try {
                const job = await client.status(id);
                if (!live)
                    return;
                setState({ id, job, error: null });
                if (activeMovie(job))
                    timer = setTimeout(() => void poll(), intervalMs);
            }
            catch (e) {
                if (live)
                    setState(s => ({ id, job: s.id === id ? s.job : null, error: e instanceof Error ? e : new Error(String(e)) }));
            }
        };
        void poll();
        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [client, id, intervalMs]);
    return state.id === id ? { job: state.job, error: state.error } : { job: null, error: null };
}
//# sourceMappingURL=react.js.map