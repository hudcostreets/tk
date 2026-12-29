/**
 * `tk-gradient`'s core: color ramps, their colors at any value, presets, contrast, and a URL codec. No DOM and no
 * React, so a Worker can draw a card in the same colors as the page.
 */
export { PRESETS } from './presets.js';
/** A stop: a value, in the domain's units (`[0, 1]` unless a site passes a domain), and a hex color. A Plotly
 *  colorscale is a list of these, so pltly's `INFERNO` is `{ stops: INFERNO }`. */
export type Stop = readonly [number, string];
/** What colors between stops are mixed in:
 *  - `'oklab'` (the default): even steps, with no gray in the middle of two hues;
 *  - `'oklch'`: around the hue wheel, the shorter way, for a sequence of hues;
 *  - `'rgb'`: sRGB, as CSS gradients and most charts mix (red to green passes through brown). */
export type Space = 'oklab' | 'oklch' | 'rgb';
export declare const SPACES: readonly Space[];
export interface Gradient {
    stops: readonly Stop[];
    space?: Space | undefined;
}
/** How values map along the bar, between the domain's ends. `log` is `log1p` of the distance from the low end, as
 *  jc-taxes' maps have it, so the low end itself is fine. */
export type Scale = 'linear' | 'sqrt' | 'log';
export declare const SCALES: readonly Scale[];
export type Domain = readonly [number, number];
/** Where values sit along the bar: the domain (`[0, 1]` by default) and the scale (`'linear'`). */
export interface Along {
    domain?: Domain | undefined;
    scale?: Scale | undefined;
}
/** Where `v` sits along the bar, from 0 to 1. */
export declare function position(v: number, along?: Along): number;
/** The value at `p` along the bar (0 to 1): `position`'s inverse. The ends are the domain's own, without float noise. */
export declare function valueAt(p: number, { domain: [lo, hi], scale }?: Along): number;
export type RGB = [number, number, number];
/** `#rgb` or `#rrggbb` (the `#` optional, any case) as 0–255 channels. */
export declare function parseHex(hex: string): RGB;
/** 0–255 channels as `#rrggbb`, rounded and clipped. */
export declare function toHex([r, g, b]: readonly number[]): string;
/** `hex` as `#rrggbb`, lowercase. */
export declare const normalHex: (hex: string) => string;
/** The color `t` of the way from `a` to `b`, mixed in `space`. */
export declare function mix(a: string, b: string, t: number, space?: Space): string;
/** The stops in order of value. */
export declare function sorted(g: Gradient): Stop[];
/** The color at `v`: the first stop's below it, the last's above. Between two stops, it's mixed in the gradient's
 *  space, by how far `v` is between them along the bar (so a scale changes where colors fall, not which values the
 *  stops are at). */
export declare function colorAt(g: Gradient, v: number, along?: Along): string;
/** `n` colors, evenly spaced along the bar, from end to end (one: the middle's). */
export declare function sample(g: Gradient, n: number, along?: Along): string[];
/** A fast `v → [r, g, b]`, for coloring many things on every frame (a map's parcels). It finds `v`'s two stops as
 *  `colorAt` does, then mixes them: in sRGB exactly as `colorAt` does, and in OKLab or OKLCH between the nearest two of
 *  `n` + 1 colors sampled once per segment. So it matches `colorAt` in sRGB, and comes within 1/255 per channel in the
 *  others, on any scale, however close the stops; about 20 times faster than `colorAt`, which returns hex. Each call
 *  returns a new array. */
export declare function lookup(g: Gradient, along?: Along, n?: number): (v: number) => RGB;
/** A CSS `linear-gradient(…)` of the gradient along the bar, matching `colorAt`. In sRGB, the stops are enough: CSS mixes
 *  there too, linearly in position, as `colorAt` does. In the other spaces, it samples between them. */
export declare function cssGradient(g: Gradient, along?: Along, direction?: string): string;
/** The gradient end to end the other way along the bar, its stops' colors kept. */
export declare function reversed(g: Gradient, along?: Along): Gradient;
/** The part of `g` from `from` to `to` (in its stops' units), stretched over 0 to 1, as a preset's stops are: e.g.
 *  inferno without its darkest third is `crop(PRESETS.inferno, [0.37, 1])`. The ends are stops in the colors `colorAt`
 *  gives there; mixing is linear in each space, so between them it's `g`'s colors, to within a hex digit's rounding. */
export declare function crop(g: Gradient, [from, to]: Domain): Gradient;
/** Whether two gradients color every value alike: the same stops, in the same space. */
export declare function same(a: Gradient, b: Gradient): boolean;
/** A value for both themes, or one each. */
export type Themed<T> = T | {
    dark: T;
    light: T;
};
export declare function forTheme<T>(t: Themed<T>, dark: boolean): T;
/** Named gradients whose stops are fractions of the bar, 0 to 1, spread along it whatever the domain and scale. */
export type Presets = Readonly<Record<string, Themed<Gradient>>>;
/** A gradient, or a preset's name: `'inferno'`, or `'inferno_r'` for it reversed. A name keeps following a themed
 *  preset when the theme changes; stops don't. */
export type Ramp = string | Gradient;
/** A preset's name, and whether the ramp reverses it, or `undefined` for a name no preset has. */
export declare function presetOf(name: string, presets: Presets): {
    name: string;
    reversed: boolean;
} | undefined;
export interface Resolve extends Along {
    /** Which of a themed preset's gradients: dark's by default */
    dark?: boolean | undefined;
}
/** The gradient a ramp stands for: a preset's spread along the bar (and reversed for `_r`), or the ramp itself. */
export declare function resolve(ramp: Ramp, presets: Presets, { dark, ...along }?: Resolve): Gradient;
/** Whether two ramps are the same: the same name, or gradients that are `same`. */
export declare function sameRamp(a: Ramp, b: Ramp): boolean;
/** WCAG's relative luminance. */
export declare function luminance(hex: string): number;
/** WCAG's contrast ratio, 1 to 21. */
export declare function contrast(a: string, b: string): number;
/** The lowest ratio of any of `n` samples along the bar against any of `against`. */
export declare function minContrast(g: Gradient, against: readonly string[], n: number, along?: Along): number;
/** use-prms' param shape (without depending on it): `undefined` is a param absent from the URL. */
export interface Codec<T> {
    encode: (value: T) => string | undefined;
    decode: (encoded: string | undefined) => T;
    accepts: (encoded: string) => boolean;
    encodeExplicit: (value: T) => string;
}
export interface CodecOptions {
    /** The ramp when the URL has none, which then encodes as none */
    init: Ramp;
    /** Preset names the URL may carry */
    presets?: Presets | undefined;
    /** The space of stops whose value names none: `'oklab'`, or `'rgb'` for links from before spaces (jc-taxes'). */
    space?: Space | undefined;
}
/** A ramp in a URL, readable without `%` escapes (spaces are `+`): a preset's name (`inferno`, `inferno_r`), or the
 *  stops as `value hex value hex …`, after the space if it isn't the codec's (`oklch 0 5b63b0 1 8189d6`). It also
 *  reads jc-taxes' older `value:hex value:hex …`. */
export declare function rampCodec({ init, presets, space: implied }: CodecOptions): Codec<Ramp>;
//# sourceMappingURL=core.d.ts.map