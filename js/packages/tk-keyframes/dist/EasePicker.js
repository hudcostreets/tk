import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { Toggle } from 'tk-toggle';
import { usePlayhead } from './clock.js';
import { EASES, formatTime, segmentAt, setEase } from './core.js';
/** Each ease's name and tip. */
export const EASE_LABELS = {
    linear: { label: 'Linear', tip: 'Constant speed' },
    smooth: { label: 'Smooth', tip: 'S-curve: eases out of one keyframe and into the next' },
    in: { label: 'In', tip: 'Starts slow, ends fast' },
    out: { label: 'Out', tip: 'Starts fast, ends slow' },
    hold: { label: 'Hold', tip: 'No motion: holds this keyframe, then cuts to the next' },
};
/**
 * One button per ease, for the segment the playhead is in (at a keyframe, the one leaving it), and with three or more
 * keyframes, that segment's times. Nothing with fewer than two. It re-renders every frame the playhead moves.
 */
export function EasePicker({ clock, keys, onChange, eases = EASES, format = formatTime, Tip, label = 'Ease', className, }) {
    const i = segmentAt(keys.map(k => k.t), usePlayhead(clock, keys.length > 1));
    if (i < 0)
        return null;
    const ease = keys[i].ease;
    const options = eases.map(e => ({ value: e, ...EASE_LABELS[e] }));
    const spanTip = 'The ease of this segment, between two keyframes (tinted on the timeline). Move the playhead to set another\'s.';
    const span = (_jsxs("span", { className: "tk-kf-span", ...Tip ? {} : { title: spanTip }, children: [format(keys[i].t), "\u2013", format(keys[i + 1].t)] }));
    return (_jsxs("div", { className: ['tk-kf-ease', className].filter(Boolean).join(' '), children: [_jsx(Toggle, { options: options, value: typeof ease === 'string' ? ease : null, onChange: e => onChange(setEase(keys, i, e)), "aria-label": label, ...Tip ? { Tip } : {} }), keys.length > 2 && (Tip ? _jsx(Tip, { content: spanTip, children: span }) : span)] }));
}
//# sourceMappingURL=EasePicker.js.map