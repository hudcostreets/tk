export type MovieState = 'queued' | 'rendering' | 'complete' | 'failed' | 'cancelled';
/** A movie to render on a server: a page of the site, and the video's size. The site's `validate` makes one */
export interface MovieRequest {
    /** The page, e.g. `/timelapse`: the renderer's gateway accepts only a site's own allowed paths */
    path: string;
    /** Its query: the movie's whole plan (range, length, fps, view), which the page reads */
    query: string;
    /** Video pixels */
    width: number;
    height: number;
    /** Device pixels per CSS pixel: the page is laid out at `width / scale` by `height / scale` */
    scale: number;
    fps: number;
    seconds: number;
    frames: number;
}
export interface MovieJob extends MovieRequest {
    id: string;
    state: MovieState;
    /** Frames rendered so far */
    frame: number;
    createdAt: string;
    error?: string | undefined;
}
/** What the job API offers the visitor asking */
export interface MovieCapabilities {
    available: boolean;
    mode?: 'local' | 'hosted' | undefined;
    authenticationRequired?: boolean | undefined;
    signInUrl?: string | undefined;
    email?: string | undefined;
}
export declare const activeMovie: (job: Pick<MovieJob, "state">) => boolean;
//# sourceMappingURL=jobs.d.ts.map