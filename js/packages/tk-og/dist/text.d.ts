/** The weights tk-og has widths for: Inter Regular and SemiBold. */
export type Weight = 400 | 600;
/** A character's advance width, in em. One Inter lacks takes `.notdef`'s: resvg draws it as a box. */
export declare function charWidth(ch: string, weight?: Weight): number;
/** `s`'s width in px at `size` px Inter: the glyphs' advance widths, without kerning, which resvg applies (it usually
 *  narrows a line by a percent or two). */
export declare function textWidth(s: string, size: number, weight?: Weight): number;
/** `s`, or as much of it as fits in `px` with an ellipsis after it (trailing spaces dropped before the ellipsis). */
export declare function clip(s: string, px: number, size: number, weight?: Weight): string;
/** For SVG text and attributes: `&`, `<`, `>`, `"` and `'` escaped. */
export declare function esc(s: string): string;
/** A coordinate rounded to a tenth of a pixel, which keeps SVGs short. */
export declare const r1: (n: number) => number;
//# sourceMappingURL=text.d.ts.map