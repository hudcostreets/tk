/**
 * Perceptual ramps, dark to light: matplotlib's viridis, inferno, magma (Nathaniel Smith and Stéfan van der Walt, CC0)
 * and cividis (Nuñez et al.). Each is 11 evenly spaced samples of d3-scale-chromatic's tables, which mixed in OKLab come
 * within 14/255 of the table anywhere (viridis; inferno 13, magma 4, cividis 5): about as near as Plotly's own 10-stop
 * scales, with few enough handles to edit. `greys` runs black to white, even in OKLab. Stops are fractions of the bar,
 * as presets' are.
 */
export const PRESETS = {
    viridis: { stops: [
            [0, '#440154'],
            [0.1, '#482475'],
            [0.2, '#414487'],
            [0.3, '#355f8d'],
            [0.4, '#2a788e'],
            [0.5, '#21918c'],
            [0.6, '#22a884'],
            [0.7, '#44bf70'],
            [0.8, '#7ad151'],
            [0.9, '#bddf26'],
            [1, '#fde725'],
        ] },
    inferno: { stops: [
            [0, '#000004'],
            [0.1, '#160b39'],
            [0.2, '#420a68'],
            [0.3, '#6a176e'],
            [0.4, '#932667'],
            [0.5, '#bc3754'],
            [0.6, '#dd513a'],
            [0.7, '#f37819'],
            [0.8, '#fca50a'],
            [0.9, '#f6d746'],
            [1, '#fcffa4'],
        ] },
    magma: { stops: [
            [0, '#000004'],
            [0.1, '#140e36'],
            [0.2, '#3b0f70'],
            [0.3, '#641a80'],
            [0.4, '#8c2981'],
            [0.5, '#b73779'],
            [0.6, '#de4968'],
            [0.7, '#f7705c'],
            [0.8, '#fe9f6d'],
            [0.9, '#fecf92'],
            [1, '#fcfdbf'],
        ] },
    cividis: { stops: [
            [0, '#002051'],
            [0.1, '#0a326a'],
            [0.2, '#2b446e'],
            [0.3, '#4d566d'],
            [0.4, '#696970'],
            [0.5, '#7f7c75'],
            [0.6, '#948f78'],
            [0.7, '#ada476'],
            [0.8, '#caba6a'],
            [0.9, '#ead156'],
            [1, '#fdea45'],
        ] },
    greys: { stops: [[0, '#000000'], [1, '#ffffff']] },
};
//# sourceMappingURL=presets.js.map