import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState, } from 'react';
import { PRESETS, SCALES, SPACES, colorAt, contrast, cssGradient, normalHex, position, presetOf, resolve, reversed, sameRamp, sorted, valueAt, } from './core.js';
const { floor, log10, max, min, round } = Math;
const pct = (p) => `${+(p * 100).toFixed(3)}%`;
/** Digits after the point in `step`. */
function decimals(step) {
    const s = String(step);
    const e = s.match(/e-(\d+)$/);
    if (e)
        return +e[1];
    return s.includes('.') ? s.split('.')[1].length : 0;
}
/** A contrast ratio to two places, rounded down, so a warning never shows one at its floor (2.47, not 2.5). */
const ratio = (r) => (floor(r * 100) / 100).toFixed(2);
/** A stop's warning: the color its color is closest to, if under that color's floor. */
function lowContrast(color, floors) {
    let worst;
    for (const f of floors) {
        const ratio = contrast(color, f.color);
        if (ratio < f.ratio && (!worst || ratio / f.ratio < worst.ratio / worst.floor.ratio))
            worst = { floor: f, ratio };
    }
    return worst;
}
/** A number input that can be cleared and retyped: it shows what's typed while focused, and the value otherwise. One
 *  element for whichever stop is selected (selecting another moves focus, which drops what was typed), so typing a
 *  value past a neighbor, which moves the stop to another index, keeps focus. */
function NumberField({ value, onValue, step, domain: [lo, hi], label }) {
    const [text, setText] = useState(null);
    const shown = text ?? String(+value.toFixed(decimals(step)));
    return (_jsx("input", { type: "number", className: "tk-gr-control", "aria-label": label, value: shown, step: step, min: lo, max: hi, onFocus: () => setText(shown), onBlur: () => setText(null), onChange: e => {
            setText(e.target.value);
            const v = e.target.valueAsNumber;
            if (Number.isFinite(v))
                onValue(min(max(v, lo), hi));
        } }));
}
/**
 * A control for a color ramp: the bar, its stops as handles, and the selected stop's color and value. Handles drag by
 * mouse or touch, and move by arrow keys; a click or tap on the bar adds a stop in the color already there. The site
 * turns on a select of presets, a reverse button, a select of spaces, a select of scales, and a reset.
 */
export function GradientEditor({ value, onChange, presets: sitePresets, dark = true, domain = [0, 1], scale = 'linear', onScale, spaces = false, reverse = false, initial, marks, format, step: given, floor: floors = [], Tip, label = 'Color ramp', className, }) {
    const along = { domain, scale };
    const [lo, hi] = domain;
    const step = given ?? 10 ** floor(log10((hi - lo) / 1000 || 1));
    const fmt = format ?? ((v) => String(+v.toFixed(decimals(step))));
    const presets = sitePresets ?? PRESETS;
    const g = resolve(value, presets, { dark, ...along });
    const stops = sorted(g);
    const named = typeof value === 'string' ? presetOf(value, presets) : undefined;
    const [selected, setSelected] = useState(null);
    const bar = useRef(null);
    const handles = useRef([]);
    const dragging = useRef(null);
    // The stops as of the last edit: pointer moves can come faster than renders, and the next must see the last's result
    const latest = useRef(stops);
    latest.current = stops;
    // After a stop moves past a neighbor, or one is added or removed, focus goes to its handle
    const refocus = useRef(null);
    useEffect(() => {
        if (refocus.current === null)
            return;
        handles.current[refocus.current]?.focus();
        refocus.current = null;
    });
    const current = selected !== null && selected < stops.length ? selected : null;
    const snap = (v) => +(lo + round((min(max(v, lo), hi) - lo) / step) * step).toFixed(decimals(step));
    const valueAtX = (x) => {
        const box = bar.current.getBoundingClientRect();
        return snap(valueAt(box.width ? (x - box.left) / box.width : 0, along));
    };
    /** Replace or add (`i` = `null`) a stop, and select it where it lands. */
    function put(i, stop) {
        const base = latest.current;
        const next = i === null ? [...base, stop] : base.map((s, j) => j === i ? stop : s);
        const ordered = sorted({ stops: next });
        latest.current = ordered;
        const at = ordered.indexOf(stop);
        onChange({ stops: ordered, ...g.space ? { space: g.space } : {} });
        setSelected(at);
        return at;
    }
    /** Remove a stop, and select and focus its neighbor (the one before it, at the end). */
    function remove(i) {
        if (stops.length <= 2)
            return;
        onChange({ ...g, stops: stops.filter((_, j) => j !== i) });
        const next = min(i, stops.length - 2);
        setSelected(next);
        refocus.current = next;
    }
    /** Add a stop in the widest gap along the bar, in the color already there. */
    function add() {
        const at = stops.map(([v]) => position(v, along));
        const ends = [0, ...at, 1];
        let gap = 0;
        for (let k = 1; k < ends.length; k++)
            if (ends[k] - ends[k - 1] > ends[gap + 1] - ends[gap])
                gap = k - 1;
        const v = snap(valueAt((ends[gap] + ends[gap + 1]) / 2, along));
        refocus.current = put(null, [v, colorAt(g, v, along)]);
    }
    /** `child` with a tip, if the site gave a `Tip` (the child has a `title` otherwise). `key`: in a list */
    const tip = (content, child, key) => Tip ? _jsx(Tip, { content: content, children: child }, key) : child;
    function onBarClick(e) {
        if (e.target !== e.currentTarget)
            return;
        const v = valueAtX(e.clientX);
        refocus.current = put(null, [v, colorAt(g, v, along)]);
    }
    function onHandleDown(i, e) {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragging.current = i;
        setSelected(i);
    }
    function onHandleMove(e) {
        const i = dragging.current;
        if (i === null)
            return;
        const v = valueAtX(e.clientX);
        const [was, c] = latest.current[i];
        if (v === was)
            return;
        const at = put(i, [v, c]);
        // Past a neighbor, the stop has another handle: focus follows it, as the keys' does (the capture stays put)
        if (at !== i)
            refocus.current = at;
        dragging.current = at;
    }
    function onHandleUp() {
        dragging.current = null;
    }
    /** A slider's keys are its own: they don't reach the page's shortcuts (jc-taxes pans its map by arrows) */
    function onHandleKey(i, e) {
        const [v, c] = stops[i];
        const by = e.shiftKey ? 0.1 : 0.01;
        const p = position(v, along);
        const to = {
            ArrowLeft: p - by, ArrowDown: p - by, ArrowRight: p + by, ArrowUp: p + by, Home: 0, End: 1,
        }[e.key];
        if (to !== undefined) {
            e.preventDefault();
            e.stopPropagation();
            // At least a step, where a share of the bar is less (15 years at whole years: 1% is 0.15)
            let next = snap(valueAt(to, along));
            if (next === v && to !== p)
                next = snap(v + (to > p ? step : -step));
            refocus.current = put(i, [next, c]);
        }
        else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            e.stopPropagation();
            remove(i);
        }
    }
    /** A mark at an end of the bar: its label sits inside the bar's width, rather than centered on the end */
    const end = (v) => {
        const p = position(v, along);
        return p <= 0 ? 'start' : p >= 1 ? 'end' : undefined;
    };
    // Warnings: on the marks, or without them on the stops. Neighbors under the same floor share one ⚠, so dense marks
    // (a year each) don't crowd the labels
    const checked = [...marks ?? stops.map(([v]) => ({ value: v }))].sort((a, b) => a.value - b.value).map(m => {
        const color = colorAt(g, m.value, along);
        return { ...m, color, low: lowContrast(color, floors) };
    });
    const runs = [];
    checked.forEach((m, k) => {
        if (!m.low)
            return;
        if (checked[k - 1]?.low?.floor === m.low.floor)
            runs.at(-1).push(m);
        else
            runs.push([m]);
    });
    const against = (f) => `${f.name} (${normalHex(f.color)})`;
    function warning(run) {
        const worst = run.reduce((a, b) => b.low.ratio < a.low.ratio ? b : a);
        const { floor: f, ratio: r } = worst.low;
        return run.length === 1
            ? `${fmt(worst.value)} (${worst.color}) is ${ratio(r)}:1 against ${against(f)}, under ${f.ratio}:1`
            : `${fmt(run[0].value)}–${fmt(run.at(-1).value)} are under ${f.ratio}:1 against ${against(f)}: ${ratio(r)}:1 at worst, ${fmt(worst.value)} (${worst.color})`;
    }
    const showPresets = Object.keys(sitePresets ?? {}).length > 0;
    const reset = initial !== undefined && !sameRamp(value, initial);
    const stop = current === null ? undefined : stops[current];
    return (_jsxs("div", { className: ['tk-gr', className].filter(Boolean).join(' '), children: [_jsxs("div", { className: "tk-gr-controls", children: [showPresets && (_jsxs("label", { children: [_jsx("span", { children: "Preset" }), _jsxs("select", { className: "tk-gr-control", value: named?.name ?? '', onChange: e => { setSelected(null); onChange(e.target.value); }, children: [!named && _jsx("option", { value: "", disabled: true, children: "Custom" }), Object.keys(presets).map(name => _jsx("option", { value: name, children: name }, name))] })] })), reverse && tip('Reverse the ramp', (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Reverse", ...Tip ? {} : { title: 'Reverse the ramp' }, onClick: () => {
                            setSelected(s => s === null ? null : stops.length - 1 - s);
                            onChange(named ? (named.reversed ? named.name : `${named.name}_r`) : reversed(g, along));
                        }, children: "\u21C4" }))), spaces && (_jsxs("label", { children: [_jsx("span", { children: "Mix in" }), _jsx("select", { className: "tk-gr-control", value: g.space ?? 'oklab', onChange: e => onChange({ stops, space: e.target.value }), children: SPACES.map(s => _jsx("option", { value: s, children: s === 'rgb' ? 'sRGB' : s === 'oklab' ? 'OKLab' : 'OKLCH' }, s)) })] })), onScale && (_jsxs("label", { children: [_jsx("span", { children: "Scale" }), _jsx("select", { className: "tk-gr-control", value: scale, onChange: e => onScale(e.target.value), children: SCALES.map(s => _jsx("option", { value: s, children: s }, s)) })] })), tip('Add a stop', _jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Add a stop", ...Tip ? {} : { title: 'Add a stop' }, onClick: add, children: "+" })), reset && tip('Back to the default', (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Reset", ...Tip ? {} : { title: 'Back to the default' }, onClick: () => onChange(initial), children: "\u21BA" })))] }), _jsx("div", { ref: bar, className: "tk-gr-bar", role: "group", "aria-label": label, style: { background: cssGradient(g, along) }, onClick: onBarClick, children: stops.map(([v, c], i) => tip(fmt(v), (_jsx("span", { ref: el => { handles.current[i] = el; }, className: "tk-gr-handle", role: "slider", tabIndex: 0, "aria-label": `Stop ${i + 1} of ${stops.length}, ${normalHex(c)}`, "aria-valuemin": lo, "aria-valuemax": hi, "aria-valuenow": v, "aria-valuetext": fmt(v), ...Tip ? {} : { title: fmt(v) }, ...i === current ? { 'data-selected': '' } : {}, style: { left: pct(position(v, along)), background: normalHex(c) }, onPointerDown: e => onHandleDown(i, e), onPointerMove: onHandleMove, onPointerUp: onHandleUp, onPointerCancel: onHandleUp, onClick: e => e.stopPropagation(), onFocus: () => setSelected(i), onKeyDown: e => onHandleKey(i, e) }, i)), i)) }), marks?.length ? (_jsx("div", { className: "tk-gr-marks", children: checked.map((m, k) => (_jsx("span", { className: "tk-gr-mark", ...m.low ? { 'data-low-contrast': '' } : {}, ...end(m.value) ? { 'data-end': end(m.value) } : {}, style: { left: pct(position(m.value, along)) }, children: 'label' in m ? m.label : null }, k))) })) : null, floors.length > 0 && (_jsx("div", { className: "tk-gr-warnings", children: runs.map((run, k) => {
                    const [p0, p1] = [position(run[0].value, along), position(run.at(-1).value, along)];
                    const text = warning(run);
                    const at = p1 <= 0 ? 'start' : p0 >= 1 ? 'end' : undefined;
                    return (_jsx("span", { className: "tk-gr-warn-run", ...at ? { 'data-end': at } : {}, style: { left: pct(p0), width: pct(p1 - p0) }, children: tip(text, _jsx("span", { className: "tk-gr-warn", role: "img", "aria-label": text, ...Tip ? {} : { title: text }, children: "\u26A0" })) }, k));
                }) })), !marks?.length && (_jsxs("div", { className: "tk-gr-ends", children: [_jsx("span", { children: fmt(lo) }), _jsx("span", { children: fmt(hi) })] })), stop && current !== null && (_jsxs("div", { className: "tk-gr-stop", children: [_jsx("input", { type: "color", "aria-label": "Stop color", value: normalHex(stop[1]), onChange: e => put(current, [stop[0], e.target.value]) }), _jsx(NumberField, { label: "Stop value", value: stop[0], onValue: v => put(current, [snap(v), stop[1]]), step: step, domain: domain }), format && format(stop[0]) !== String(stop[0]) && _jsx("span", { className: "tk-gr-stop-value", children: format(stop[0]) }), tip('Remove this stop', (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Remove this stop", ...Tip ? {} : { title: 'Remove this stop' }, disabled: stops.length <= 2, onClick: () => remove(current), children: "\u00D7" })))] }))] }));
}
//# sourceMappingURL=GradientEditor.js.map