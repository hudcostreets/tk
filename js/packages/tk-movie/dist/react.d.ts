import type { MovieClient } from './client.js';
import { type MovieJob } from './jobs.js';
import { type MoviePage } from './page.js';
/**
 * `window.__movie` while `page` isn't null, e.g. `useMoviePage(movie ? { frames, fps, seek, draw } : null)`. What's put
 * there stays the same object, reading `page` as of the latest render, so an exporter can hold on to it, and `page` can
 * be a new object each render. Pass null until `frames` and `fps` are final: exporters read them once, before recording.
 */
export declare function useMoviePage(page: MoviePage | null): void;
/**
 * A hosted job's latest state, polled every `intervalMs` while it's queued or rendering. Null until the first answer;
 * `error` if asking failed.
 */
export declare function useMovieJob(client: MovieClient, id: string | null, intervalMs?: number): {
    job: MovieJob | null;
    error: Error | null;
};
//# sourceMappingURL=react.d.ts.map