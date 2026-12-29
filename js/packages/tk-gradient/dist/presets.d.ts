/**
 * Perceptual ramps, dark to light: matplotlib's viridis, inferno, magma (Nathaniel Smith and Stéfan van der Walt, CC0)
 * and cividis (Nuñez et al.). Each is 11 evenly spaced samples of d3-scale-chromatic's tables, which mixed in OKLab come
 * within 14/255 of the table anywhere (viridis; inferno 13, magma 4, cividis 5): about as near as Plotly's own 10-stop
 * scales, with few enough handles to edit. `greys` runs black to white, even in OKLab. Stops are fractions of the bar,
 * as presets' are.
 */
export declare const PRESETS: {
    readonly viridis: {
        readonly stops: readonly [readonly [0, "#440154"], readonly [0.1, "#482475"], readonly [0.2, "#414487"], readonly [0.3, "#355f8d"], readonly [0.4, "#2a788e"], readonly [0.5, "#21918c"], readonly [0.6, "#22a884"], readonly [0.7, "#44bf70"], readonly [0.8, "#7ad151"], readonly [0.9, "#bddf26"], readonly [1, "#fde725"]];
    };
    readonly inferno: {
        readonly stops: readonly [readonly [0, "#000004"], readonly [0.1, "#160b39"], readonly [0.2, "#420a68"], readonly [0.3, "#6a176e"], readonly [0.4, "#932667"], readonly [0.5, "#bc3754"], readonly [0.6, "#dd513a"], readonly [0.7, "#f37819"], readonly [0.8, "#fca50a"], readonly [0.9, "#f6d746"], readonly [1, "#fcffa4"]];
    };
    readonly magma: {
        readonly stops: readonly [readonly [0, "#000004"], readonly [0.1, "#140e36"], readonly [0.2, "#3b0f70"], readonly [0.3, "#641a80"], readonly [0.4, "#8c2981"], readonly [0.5, "#b73779"], readonly [0.6, "#de4968"], readonly [0.7, "#f7705c"], readonly [0.8, "#fe9f6d"], readonly [0.9, "#fecf92"], readonly [1, "#fcfdbf"]];
    };
    readonly cividis: {
        readonly stops: readonly [readonly [0, "#002051"], readonly [0.1, "#0a326a"], readonly [0.2, "#2b446e"], readonly [0.3, "#4d566d"], readonly [0.4, "#696970"], readonly [0.5, "#7f7c75"], readonly [0.6, "#948f78"], readonly [0.7, "#ada476"], readonly [0.8, "#caba6a"], readonly [0.9, "#ead156"], readonly [1, "#fdea45"]];
    };
    readonly greys: {
        readonly stops: readonly [readonly [0, "#000000"], readonly [1, "#ffffff"]];
    };
};
//# sourceMappingURL=presets.d.ts.map