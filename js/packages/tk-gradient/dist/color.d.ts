/**
 * Hex colors and OKLab: the conversions `tk-gradient`'s core and its color picker share. `core` re-exports the public
 * ones.
 */
export type RGB = [number, number, number];
/** `#rgb` or `#rrggbb` (the `#` optional, any case) as 0–255 channels. */
export declare function parseHex(hex: string): RGB;
/** Whether `s` is `#rgb` or `#rrggbb` (the `#` optional, any case), as `parseHex` takes. */
export declare const isHex: (s: string) => boolean;
/** 0–255 channels as `#rrggbb`, rounded and clipped. */
export declare function toHex([r, g, b]: readonly number[]): string;
/** `hex` as `#rrggbb`, lowercase. */
export declare const normalHex: (hex: string) => string;
export declare const toLinear: (c: number) => number;
/** sRGB (0–255) to OKLab, by Björn Ottosson's matrices. */
export declare function oklab(rgb: RGB): RGB;
/** OKLab to linear sRGB (0–1), unclipped: a channel outside 0–1 is outside sRGB's gamut. */
export declare function linearFromOklab([L, a, b]: RGB): RGB;
/** OKLab to sRGB (0–255), each channel clipped to its gamut. */
export declare function fromOklab(lab: RGB): RGB;
/** Below this chroma a color has no hue to speak of (a gray), and takes the other end's, as CSS does. */
export declare const GRAY = 0.0001;
//# sourceMappingURL=color.d.ts.map