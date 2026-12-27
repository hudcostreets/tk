/**
 * Recording a video in the browser: each frame is sought, drawn onto a canvas of the video's size, and encoded with
 * WebCodecs into an MP4 (or WebM, where the browser can't encode H.264). No server.
 *
 * A separate entry point (`tk-movie/record`), so that pages which don't record don't load mediabunny.
 */
import { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, Quality, WebMOutputFormat } from 'mediabunny';
const { floor } = Math;
/** WebCodecs is there, and can encode some codec this records in at this size */
export async function canRecord(width, height) {
    return typeof VideoEncoder !== 'undefined' && (await pick(even(width), even(height))) !== null;
}
const even = (n) => 2 * floor(n / 2);
/** H.264 in MP4 where the browser encodes it (most do, and everything plays it); VP9 or AV1 in WebM otherwise */
async function pick(width, height) {
    const mp4 = await getFirstEncodableVideoCodec(['avc'], { width, height });
    if (mp4)
        return { codec: mp4, format: new Mp4OutputFormat({ fastStart: 'in-memory' }) };
    const webm = await getFirstEncodableVideoCodec(['vp9', 'av1', 'vp8'], { width, height });
    if (webm)
        return { codec: webm, format: new WebMOutputFormat() };
    return null;
}
/** Records `times`, one frame each, into a video. Rejects if `signal` aborts, or a seek or the encoder fails */
export async function recordMovie({ times, seek, draw, width: w, height: h, fps, quality = 'high', onProgress, signal }) {
    const [width, height] = [even(w), even(h)];
    if (!times.length)
        throw new Error('Nothing to record');
    if (typeof VideoEncoder === 'undefined')
        throw new Error('This browser can\'t encode video (no WebCodecs)');
    const choice = await pick(width, height);
    if (!choice)
        throw new Error(`This browser can't encode ${width}×${height} video`);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const target = new BufferTarget();
    const output = new Output({ format: choice.format, target });
    const source = new CanvasSource(canvas, { codec: choice.codec, quality: new Quality(quality) });
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();
    try {
        for (const [i, t] of times.entries()) {
            signal?.throwIfAborted();
            await seek(t);
            signal?.throwIfAborted();
            ctx.clearRect(0, 0, width, height);
            draw(ctx, t, i);
            await source.add(i / fps, 1 / fps);
            onProgress?.(i + 1, times.length);
        }
        await output.finalize();
    }
    catch (e) {
        await output.cancel();
        throw e;
    }
    return {
        blob: new Blob([target.buffer], { type: choice.format.mimeType }),
        extension: choice.format.fileExtension,
        codec: choice.codec,
        width,
        height,
        frames: times.length,
    };
}
/**
 * Records a page in movie mode, frame by frame, through its `draw`: e.g. `iframe.contentWindow.__movie`, for a page
 * loaded at the video's size (over `px`, its canvases' pixel ratio) and shown scaled down. Keep the iframe visible: a
 * hidden one's animation frames may be throttled, and every seek stall.
 */
export function recordPage(page, options) {
    const { draw } = page;
    if (!draw)
        throw new Error('This page can\'t be recorded in the browser: its movie mode has no `draw`');
    return recordMovie({
        ...options,
        times: Array.from({ length: page.frames }, (_, i) => i),
        seek: i => page.seek(i),
        draw: ctx => draw(ctx),
        fps: page.fps,
    });
}
/** Offers a recorded movie as a download, named `name` plus its extension */
export function saveMovie({ blob, extension }, name) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: `${name}${extension}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
//# sourceMappingURL=record.js.map