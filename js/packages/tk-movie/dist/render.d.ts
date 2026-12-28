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
/** `tk-movie-render --help` */
export declare const RENDER_HELP = "Usage: tk-movie-render [-w WIDTH] [-h HEIGHT] [-s SCALE] [-f FRAMES] [-g] [-c CHANNEL] [-t TIMEOUT_MS] URL OUTPUT.mp4|FRAMES_DIR\n\nRenders a page in movie mode (`window.__movie`) to an MP4, or to one PNG per frame in a directory. It prints\n`frame i/n` to stderr, then the movie's plan as JSON, which it also writes beside the output (`OUTPUT.mp4.json`, or\n`FRAMES_DIR/movie.json`).\n\n  -w WIDTH       video pixels wide (default 1080)\n  -h HEIGHT      video pixels high (default 1080)\n  -s SCALE       device pixels per CSS pixel: the page is laid out at WIDTH/SCALE \u00D7 HEIGHT/SCALE (default 1)\n  -f FRAMES      the frames the page should have; anything else is an error\n  -g             the machine's GL, rather than SwiftShader (WebGL on the CPU, as in a container)\n  -c CHANNEL     a browser channel, e.g. chrome, rather than Playwright's Chromium\n  -t TIMEOUT_MS  for the page to load, and for each seek (default 120000)\n      --help     this\n\nNeeds playwright-core, and ffmpeg on PATH for an MP4.";
/** The page's layout size: whole CSS pixels, so that screenshots come out at exactly the video's size */
export declare function viewport(width: number, height: number, scale: number): {
    width: number;
    height: number;
};
export declare function parseRenderArgs(argv: string[]): RenderOptions;
/**
 * Pipes images into `ffmpeg …args`, and fails as soon as it exits. Node destroys a child's stdin when it exits, and a
 * write after that neither errors nor drains: so wait on the exit as well as the pipe, or a render waits forever
 */
export declare function encode(images: AsyncIterable<Uint8Array>, args: string[], command?: string): Promise<void>;
export declare function renderMovie(o: RenderOptions): Promise<RenderedMovie>;
//# sourceMappingURL=render.d.ts.map