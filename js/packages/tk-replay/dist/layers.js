import { TripsLayer } from '@deck.gl/geo-layers';
import { ScatterplotLayer } from '@deck.gl/layers';
/** deck.gl's binary `TripsLayer` data for a `Paths` and its colors, made once per pair */
const tripsData = new WeakMap();
function trips(paths, colors) {
    let byColors = tripsData.get(paths);
    if (!byColors)
        tripsData.set(paths, byColors = new WeakMap());
    let data = byColors.get(colors);
    if (!data) {
        data = {
            length: paths.offsets.length - 1,
            startIndices: paths.offsets,
            attributes: {
                getPath: { value: paths.positions, size: 2 },
                getTimestamps: { value: paths.times, size: 1 },
                getColor: { value: colors, size: 4, normalized: true },
            },
        };
        byColors.set(colors, data);
    }
    return data;
}
/**
 * The trails (a `TripsLayer`) and the heads (a `ScatterplotLayer`) at `t`, from typed arrays, for a `MapboxOverlay` or a
 * `Deck`. Spread them into the overlay's `layers`, with any of the site's own after them.
 */
export function replayLayers(o) {
    const { paths, heads, t, trail, pathColors, headColors, width, radius, outline, pickable = false, ids = {}, trailsProps, headsProps } = o;
    return [
        new TripsLayer({
            id: ids.trails ?? 'trails',
            data: trips(paths, pathColors),
            _pathType: 'open',
            positionFormat: 'XY',
            currentTime: t - paths.from,
            trailLength: trail,
            fadeTrail: true,
            widthUnits: 'pixels',
            getWidth: width,
            capRounded: true,
            jointRounded: true,
            ...trailsProps,
        }),
        new ScatterplotLayer({
            id: ids.heads ?? 'heads',
            data: {
                length: heads.count,
                attributes: {
                    // A copy: `heads`' arrays are rewritten by the next `headsAt`, perhaps before deck draws this frame
                    getPosition: { value: heads.positions.slice(0, 2 * heads.count), size: 2 },
                    getFillColor: { value: headColors.subarray(0, 4 * heads.count), size: 4, normalized: true },
                },
            },
            positionFormat: 'XY',
            radiusUnits: 'pixels',
            getRadius: radius,
            ...outline
                ? { stroked: true, lineWidthUnits: 'pixels', getLineWidth: outline.width, getLineColor: outline.color, updateTriggers: { getLineColor: [outline.color.join()] } }
                : {},
            pickable,
            ...headsProps,
        }),
    ];
}
//# sourceMappingURL=layers.js.map