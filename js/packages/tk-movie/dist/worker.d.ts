/**
 * The hosted job API, for a site's Worker: signed-in visitors queue movies of the site's pages, within quotas, and
 * download them privately once rendered. The renderer is the shared HCCS movie service (an AWS Batch queue behind a
 * signed gateway), or anything else with `MovieRenderer`'s shape. From ctbk's hosted export.
 */
import { type MovieCapabilities, type MovieJob, type MovieRequest } from './jobs.js';
export type { MovieCapabilities, MovieJob, MovieRequest };
export interface MovieIdentity {
    email: string;
    admin: boolean;
}
export type StoredMovie = MovieJob & {
    owner: string;
    rendererId?: string | undefined;
};
export interface MovieLimits {
    /** Queued or rendering, per visitor */
    activePerUser: number;
    /** Submitted per visitor per UTC day */
    dailyPerUser: number;
    /** Queued or rendering, for the whole site */
    activeTotal: number;
}
export declare const MOVIE_LIMITS: MovieLimits;
/** How long a job may wait for the renderer to confirm it before it counts as lost */
export declare const SUBMISSION_TTL_MS = 120000;
export declare class MovieRendererMissing extends Error {
}
export declare class MovieSubmissionRejected extends Error {
}
export interface MovieStore {
    /** Inserts the job if the quotas allow, checking and inserting at once */
    reserve(job: StoredMovie, limits: MovieLimits): Promise<boolean>;
    get(id: string): Promise<StoredMovie | null>;
    active(): Promise<StoredMovie[]>;
    /** Updates a job, unless it has already ended in another state */
    update(job: StoredMovie): Promise<void>;
}
type Progress = Pick<MovieJob, 'state' | 'frame' | 'error'>;
export interface MovieRenderer {
    /** Returns the renderer's id for the job, which must be `job.id` */
    submit(job: MovieJob): Promise<string>;
    status(rendererId: string): Promise<Progress>;
    cancel(rendererId: string): Promise<Progress>;
    /** The movie: a redirect to a short-lived signed URL, or the bytes; never a permanent public object */
    file(rendererId: string, request: Request): Promise<Response>;
}
export interface MovieAudit {
    kind: 'movie.queued' | 'movie.cancelled' | 'movie.failed' | 'movie.download';
    email: string;
    job: string;
}
/** What the site's `validate` returns: its allowed movie, from what the page posted */
export type ValidMovie = Omit<MovieRequest, 'frames' | 'scale'> & {
    frames?: number | undefined;
    scale?: number | undefined;
};
export interface MovieJobsOptions {
    /** The signed-in visitor, or null */
    identify(request: Request): Promise<MovieIdentity | null>;
    /**
     * The movie the page asked for, from its posted JSON, checked against the settings the site allows. Throw a message
     * fit to show for anything else: an unknown param, a size or length out of bounds
     */
    validate(input: unknown): ValidMovie;
    store: MovieStore;
    renderer: MovieRenderer;
    audit?: ((event: MovieAudit) => Promise<void>) | undefined;
    /** Where to send a visitor to sign in */
    signInUrl: string;
    limits?: MovieLimits | undefined;
    /** The download's name. Default `movie-<id>.mp4` */
    filename?: ((job: MovieJob) => string) | undefined;
    /** Default `/__movies` */
    base?: string | undefined;
    now?: (() => number) | undefined;
    id?: (() => string) | undefined;
}
/**
 * The routes under `base`: `capabilities`, `POST jobs`, and `GET` or `DELETE jobs/<id>` and `GET jobs/<id>/file`.
 * Returns null for any other path. Visitors are identified before any job is looked up, see only their own jobs (an
 * admin sees all), and change them only from the same origin.
 */
export declare function movieJobs(o: MovieJobsOptions): (request: Request) => Promise<Response | null>;
/** The narrow part of D1 used, so the store also runs against SQLite in tests */
interface Statement {
    bind(...values: unknown[]): Statement;
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{
        results: T[];
    }>;
    run(): Promise<{
        meta: {
            changes?: number;
        };
    }>;
}
export interface MovieDatabase {
    prepare(sql: string): Statement;
}
/** The table `d1MovieStore` uses: run it as a migration */
export declare const MOVIE_SCHEMA = "CREATE TABLE IF NOT EXISTS movie_jobs (\n  id TEXT PRIMARY KEY,\n  owner TEXT NOT NULL,\n  state TEXT NOT NULL CHECK (state IN ('queued', 'rendering', 'complete', 'failed', 'cancelled')),\n  created_at TEXT NOT NULL,\n  job TEXT NOT NULL\n);\nCREATE INDEX IF NOT EXISTS movie_jobs_owner_created ON movie_jobs (owner, created_at);\nCREATE INDEX IF NOT EXISTS movie_jobs_state ON movie_jobs (state);\n";
/** Jobs in D1 (`MOVIE_SCHEMA`), with the quotas checked in the same statement as the insert */
export declare function d1MovieStore(db: MovieDatabase): MovieStore;
/** The gateway's signature: hex HMAC-SHA256, under the site's secret, of `site\ntimestamp\nMETHOD\npath\nbody` */
export declare function signGateway(secret: string, site: string, timestamp: string, method: string, path: string, body: string): Promise<string>;
export interface GatewayOptions {
    /** The shared movie service's gateway (HTTPS); configuration, never from the browser */
    endpoint: string;
    /** This site's name at the gateway, which picks its secret, origin and allowed paths */
    site: string;
    secret: string;
    fetcher?: typeof fetch | undefined;
    now?: (() => number) | undefined;
}
/** The shared HCCS movie service, through its signed gateway */
export declare function gatewayRenderer({ endpoint, site, secret, fetcher, now }: GatewayOptions): MovieRenderer;
//# sourceMappingURL=worker.d.ts.map