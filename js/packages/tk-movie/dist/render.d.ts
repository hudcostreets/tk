export interface RenderOptions {
    url: string;
    /** An `.mp4`, or a directory for one PNG per frame (`0000.png`, …), to compare two builds byte for byte */
    output: string;
    /** Video pixels */
    width: number;
    height: number;
    /** Device pixels per CSS pixel: the page is laid out at `width / scale` by `height / scale` */
    scale: number;
    /** The frames the page should have: it's an error if it says otherwise */
    frames?: number | undefined;
    /** The machine's GL, rather than SwiftShader's (CPU, the same everywhere, and all a container without a GPU has) */
    gpu: boolean;
    /** A browser channel, e.g. `chrome`, rather than Playwright's Chromium */
    channel?: string | undefined;
    /** For the page to load, and for each seek. Default 2 minutes */
    timeoutMs: number;
    /** Each frame done; by default, `frame i/n` on stderr, which the Batch runner reads for progress */
    onFrame?: ((done: number, total: number) => void) | undefined;
}
export interface RenderedMovie {
    url: string;
    output: string;
    width: number;
    height: number;
    scale: number;
    frames: number;
    fps: number;
    seconds: number;
}
/** The page's layout size: whole CSS pixels, so that screenshots come out at exactly the video's size */
export declare function viewport(width: number, height: number, scale: number): {
    width: number;
    height: number;
};
export declare function parseRenderArgs(argv: string[]): RenderOptions;
export declare function renderMovie(o: RenderOptions): Promise<RenderedMovie>;
//# sourceMappingURL=render.d.ts.map