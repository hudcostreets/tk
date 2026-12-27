/** Font units per em. */
export declare const UPM = 2048;
/** The characters Inter maps, as `[first code point, count]` runs, flattened. */
export declare const RUNS: number[];
/** Each character's advance width in font units, in `RUNS`' order, at weight 400 and 600. */
export declare const W400: number[];
export declare const W600: number[];
/** `.notdef`'s width: what a character Inter lacks takes, drawn as a box. */
export declare const NOTDEF: {
    readonly 400: 1344;
    readonly 600: 1344;
};
//# sourceMappingURL=widths.d.ts.map