import type { MovieCapabilities, MovieJob } from './jobs.js';
/** The job API (`movieJobs` in `tk-movie/worker`), from the page */
export interface MovieClient {
    capabilities(): Promise<MovieCapabilities>;
    /** Queues a movie. `body` is what the site's `validate` takes, e.g. `{ query }` */
    submit(body: unknown): Promise<MovieJob>;
    status(id: string): Promise<MovieJob>;
    cancel(id: string): Promise<MovieJob>;
    /** The finished movie, inline or as a download, named `<name>.mp4` (the site's default name without one) */
    fileUrl(id: string, download?: boolean, name?: string): string;
}
export declare function movieClient(base?: string, fetcher?: typeof fetch): MovieClient;
//# sourceMappingURL=client.d.ts.map