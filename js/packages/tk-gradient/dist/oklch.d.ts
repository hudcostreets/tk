/**
 * OKLCH, and sRGB's gamut in it: what the color picker needs and the editor doesn't, in a module of its own so a
 * bundler puts it in the picker's chunk. `core` re-exports it.
 */
/** OKLCH: lightness 0–1, chroma (0 for a gray, about 0.32 at most in sRGB), and hue in degrees, [0, 360). */
export type LCH = [number, number, number];
/** `hex` in OKLCH. A gray (chroma under 1e-4) has chroma 0 and hue 0. */
export declare function oklch(hex: string): LCH;
/** The most chroma sRGB has at lightness `L` and hue `H` (degrees): the edge of its gamut, to within 1e-5. 0 for
 *  black and white. */
export declare function maxChroma(L: number, H: number): number;
/**
 * An OKLCH color as hex. One outside sRGB's gamut comes in by reducing its chroma, at the same lightness and hue, so a
 * picker's hue holds (`mix` clips each channel instead, which shifts the hue).
 */
export declare function fromOklch([L, C, H]: readonly [number, number, number]): string;
//# sourceMappingURL=oklch.d.ts.map