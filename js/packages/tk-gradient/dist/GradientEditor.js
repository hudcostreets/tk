import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Suspense, lazy, useEffect, useId, useRef, useState, } from 'react';
import { PRESETS, SCALES, SPACES, colorAt, contrast, cssGradient, normalHex, position, presetOf, resolve, reversed, sameRamp, sorted, valueAt, } from './core.js';
const { floor, log10, max, min, round } = Math;
// The color picker loads when it's first wanted (a pointer over its button, or focus on it), so a page that only shows a
// ramp doesn't fetch it
const loadPicker = () => import('./ColorPicker.js');
const ColorPicker = lazy(() => loadPicker().then(m => ({ default: m.ColorPicker })));
const prefetch = () => { void loadPicker(); };
const MOVES = new Set(['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End']);
const mac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform);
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
function NumberField({ value, onValue, step, domain: [lo, hi], label, onStart, onEnd }) {
    const [text, setText] = useState(null);
    const shown = text ?? String(+value.toFixed(decimals(step)));
    return (_jsx("input", { type: "number", className: "tk-gr-control", "aria-label": label, value: shown, step: step, min: lo, max: hi, onFocus: () => { setText(shown); onStart(); }, onBlur: () => { setText(null); onEnd(); }, onKeyDown: e => { if (e.key === 'Enter')
            onEnd(); }, onChange: e => {
            onStart();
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
export function GradientEditor({ value, onChange, presets: sitePresets, dark = true, domain = [0, 1], scale = 'linear', onScale, spaces = false, reverse = false, initial, marks, format, step: given, floor: floors = [], swatches = [], Tip, label = 'Color ramp', onGesture, undo, className, }) {
    const along = { domain, scale };
    const [lo, hi] = domain;
    const step = given ?? 10 ** floor(log10((hi - lo) / 1000 || 1));
    const fmt = format ?? ((v) => String(+v.toFixed(decimals(step))));
    const presets = sitePresets ?? PRESETS;
    const g = resolve(value, presets, { dark, ...along });
    const stops = sorted(g);
    const named = typeof value === 'string' ? presetOf(value, presets) : undefined;
    const [selected, setSelected] = useState(null);
    const root = useRef(null);
    const bar = useRef(null);
    const handles = useRef([]);
    const swatch = useRef(null);
    const [picker, setPicker] = useState(false);
    const pickerId = useId();
    const dragging = useRef(null);
    // The stops as of the last edit, and whether they're still a preset's: pointer moves can come faster than renders,
    // and the next must see the last's result
    const latest = useRef({ stops, preset: named !== undefined });
    latest.current = { stops, preset: named !== undefined };
    // After a stop moves past a neighbor, or one is added or removed, focus goes to its handle
    const refocus = useRef(null);
    useEffect(() => {
        if (refocus.current === null)
            return;
        handles.current[refocus.current]?.focus();
        refocus.current = null;
    });
    const current = selected !== null && selected < stops.length ? selected : null;
    // The picker edits whichever stop is selected; with none (a preset chosen), it closes rather than reopening with the
    // next
    if (current === null && picker)
        setPicker(false);
    // Gestures: at most one is open, and its `'start'` and `'end'` always pair, even through an unmount
    const gesture = useRef(null);
    const report = useRef(onGesture);
    report.current = onGesture;
    function begin(kind) {
        if (gesture.current === kind)
            return;
        finish();
        gesture.current = kind;
        report.current?.('start');
    }
    /** End the open gesture: any, or only one of `kind` */
    function finish(kind) {
        if (gesture.current === null || (kind !== undefined && gesture.current !== kind))
            return;
        gesture.current = null;
        report.current?.('end');
    }
    /** Every change comes between a `'start'` and an `'end'`: a gesture's many, or an edit's one, so a history can draw
     *  each step's edges exactly. A history that commits a gesture a moment after its end (undo-redo-versions waits 50 ms,
     *  for the gesture's last change to render) would otherwise fold an edit made just after it into the same step: a
     *  color picked, then "+" clicked as the picker closes. */
    function change(next) {
        if (gesture.current !== null)
            return onChange(next);
        report.current?.('start');
        onChange(next);
        report.current?.('end');
    }
    const heldKey = useRef(null);
    const stopDrag = useRef(null);
    useEffect(() => () => {
        stopDrag.current?.();
        if (gesture.current !== null) {
            gesture.current = null;
            report.current?.('end');
        }
    }, []);
    // After an undo or redo: the selected stop stays selected if its index is still there, and focus stays in the editor
    const restore = useRef(false);
    useEffect(() => {
        if (!restore.current)
            return;
        restore.current = false;
        const kept = selected !== null && selected < stops.length ? selected : null;
        if (kept === null && selected !== null)
            setSelected(null);
        const active = document.activeElement;
        if (active && active !== document.body && root.current?.contains(active) && !active.disabled)
            return;
        (kept !== null ? handles.current[kept] : bar.current)?.focus();
    });
    function history(which) {
        finish();
        if (!undo || !(which === 'undo' ? undo.canUndo : undo.canRedo))
            return;
        restore.current = true;
        undo[which]();
    }
    function onRootKey(e) {
        if (!undo || e.altKey || !(e.metaKey || e.ctrlKey))
            return;
        // A text field keeps its own undo
        const t = e.target;
        if (t.tagName === 'INPUT')
            return;
        const k = e.key.toLowerCase();
        const redo = (k === 'z' && e.shiftKey) || (k === 'y' && e.ctrlKey && !e.shiftKey);
        if (k !== 'z' && !redo)
            return;
        e.preventDefault();
        e.stopPropagation();
        history(redo ? 'redo' : 'undo');
    }
    const snap = (v) => +(lo + round((min(max(v, lo), hi) - lo) / step) * step).toFixed(decimals(step));
    const valueAtX = (x) => {
        const box = bar.current.getBoundingClientRect();
        return snap(valueAt(box.width ? (x - box.left) / box.width : 0, along));
    };
    /** `list` (sorted) on the step grid, two that move onto one value becoming one. A stop that moves keeps its color, or
     *  with `src`, takes `src`'s at its new value. `at[i]` is where stop `i` went. */
    function onGrid(list, src) {
        const out = [];
        const at = [];
        let from;
        for (const [v, c] of list) {
            const s = snap(v);
            if (out.at(-1)?.[0] === s && from !== v) {
                at.push(out.length - 1);
                continue;
            }
            at.push(out.length);
            out.push(s === v ? [v, c] : [s, src ? colorAt(src, s, along) : c]);
            from = v;
        }
        return { stops: out, at };
    }
    /** The stops an edit starts from, and where stop `i` of those shown is among them. A preset's land on the step grid
     *  first, in its colors there: its stops are fractions of the bar, so they fall between the values a site colors
     *  (2013.4, between years). */
    function own() {
        const { stops: shown, preset } = latest.current;
        if (!preset)
            return { base: shown, at: i => i };
        const { stops: base, at } = onGrid(shown, g);
        return { base, at: i => at[i] };
    }
    function commit(next, stop) {
        const ordered = sorted({ stops: next });
        latest.current = { stops: ordered, preset: false };
        const at = ordered.indexOf(stop);
        change({ stops: ordered, ...g.space ? { space: g.space } : {} });
        setSelected(at);
        return at;
    }
    /** Edit stop `i` of those shown, and select it where it lands; `null`, and no change, if `edit` leaves it as it was. */
    function put(i, edit) {
        const { base, at } = own();
        const j = at(i);
        const was = base[j];
        const stop = edit(was);
        if (stop[0] === was[0] && stop[1] === was[1])
            return null;
        return commit(base.map((s, k) => k === j ? stop : s), stop);
    }
    /** Add a stop, and select it where it lands. */
    const insert = (stop) => commit([...own().base, stop], stop);
    /** Remove a stop, and select and focus its neighbor (the one before it, at the end). */
    function remove(i) {
        finish();
        const { base, at } = own();
        if (base.length <= 2)
            return;
        setPicker(false);
        const j = at(i);
        change({ ...g, stops: base.filter((_, k) => k !== j) });
        const next = min(j, base.length - 2);
        setSelected(next);
        refocus.current = next;
    }
    /** Add a stop in the widest gap along the bar, in the color already there. */
    function add() {
        finish();
        const { base } = own();
        const ends = [0, ...base.map(([v]) => position(v, along)), 1];
        let gap = 0;
        for (let k = 1; k < ends.length; k++)
            if (ends[k] - ends[k - 1] > ends[gap + 1] - ends[gap])
                gap = k - 1;
        const v = snap(valueAt((ends[gap] + ends[gap + 1]) / 2, along));
        refocus.current = insert([v, colorAt({ ...g, stops: base }, v, along)]);
    }
    /** `child` with a tip, if the site gave a `Tip` (the child has a `title` otherwise). `key`: in a list */
    const tip = (content, child, key) => Tip ? _jsx(Tip, { content: content, children: child }, key) : child;
    /** A button's tip: on a mouse's hover only, so a tap doesn't leave it open */
    const buttonTip = (content, child) => Tip ? _jsx(Tip, { content: content, mouseOnly: true, children: child }) : child;
    function onBarClick(e) {
        if (e.target !== e.currentTarget)
            return;
        finish();
        const v = valueAtX(e.clientX);
        refocus.current = insert([v, colorAt(g, v, along)]);
    }
    // A drag follows its pointer on `window`, through whatever render is latest: its handle may move to another index,
    // or go, as a preset's stops land on the grid
    const dragTo = useRef(() => { });
    dragTo.current = (x) => {
        const i = dragging.current;
        if (i === null)
            return;
        const v = valueAtX(x);
        const at = put(i, ([, c]) => [v, c]);
        if (at === null)
            return;
        // Past a neighbor, the stop has another handle: focus follows it, as the keys' does (the capture stays put)
        if (at !== i)
            refocus.current = at;
        dragging.current = at;
    };
    function onHandleDown(i, e) {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        stopDrag.current?.();
        dragging.current = i;
        setSelected(i);
        begin('drag');
        const id = e.pointerId;
        const move = (ev) => { if (ev.pointerId === id)
            dragTo.current(ev.clientX); };
        const up = (ev) => {
            if (ev && ev.pointerId !== id)
                return;
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            stopDrag.current = null;
            dragging.current = null;
            finish('drag');
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        stopDrag.current = () => up();
    }
    /** A slider's keys are its own: they don't reach the page's shortcuts (jc-taxes pans its map by arrows) */
    function onHandleKey(i, e) {
        if (MOVES.has(e.key)) {
            e.preventDefault();
            e.stopPropagation();
            // One gesture from the first press to that key's release: a held key's repeats are one edit
            if (gesture.current !== 'key') {
                begin('key');
                heldKey.current = e.key;
            }
            const by = e.shiftKey ? 0.1 : 0.01;
            const at = put(i, ([v, c]) => {
                const p = position(v, along);
                const to = {
                    ArrowLeft: p - by, ArrowDown: p - by, ArrowRight: p + by, ArrowUp: p + by, Home: 0, End: 1,
                }[e.key];
                // At least a step, where a share of the bar is less (15 years at whole years: 1% is 0.15)
                let next = snap(valueAt(to, along));
                if (next === v && to !== p)
                    next = snap(v + (to > p ? step : -step));
                return [next, c];
            });
            if (at !== null)
                refocus.current = at;
        }
        else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            e.stopPropagation();
            remove(i);
        }
    }
    function onHandleKeyUp(e) {
        if (e.key === heldKey.current)
            finish('key');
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
    const [undoTip, redoTip] = mac() ? ['Undo (⌘Z)', 'Redo (⇧⌘Z)'] : ['Undo (Ctrl+Z)', 'Redo (Ctrl+Shift+Z)'];
    const reset = initial !== undefined && !sameRamp(value, initial);
    const stop = current === null ? undefined : stops[current];
    return (_jsxs("div", { ref: root, className: ['tk-gr', className].filter(Boolean).join(' '), onKeyDown: undo ? onRootKey : undefined, children: [_jsxs("div", { className: "tk-gr-controls", children: [showPresets && (_jsxs("label", { children: [_jsx("span", { children: "Preset" }), _jsxs("select", { className: "tk-gr-control", value: named?.name ?? '', onChange: e => { finish(); setSelected(null); change(e.target.value); }, children: [!named && _jsx("option", { value: "", disabled: true, children: "Custom" }), Object.keys(presets).map(name => _jsx("option", { value: name, children: name }, name))] })] })), reverse && buttonTip('Reverse the ramp', (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Reverse", ...Tip ? {} : { title: 'Reverse the ramp' }, onClick: () => {
                            finish();
                            const n = stops.length;
                            if (named) {
                                setSelected(s => s === null ? null : n - 1 - s);
                                change(named.reversed ? named.name : `${named.name}_r`);
                                return;
                            }
                            // Reversed along a sqrt or log scale, stops fall between the step's values: they land on them, in their colors
                            const r = reversed(g, along);
                            const { stops: rs, at } = onGrid(sorted(r));
                            setSelected(s => s === null ? null : at[n - 1 - s]);
                            change({ ...r, stops: rs });
                        }, children: "\u21C4" }))), spaces && (_jsxs("label", { children: [_jsx("span", { children: "Mix in" }), _jsx("select", { className: "tk-gr-control", value: g.space ?? 'oklab', onChange: e => { finish(); change({ stops: own().base, space: e.target.value }); }, children: SPACES.map(s => _jsx("option", { value: s, children: s === 'rgb' ? 'sRGB' : s === 'oklab' ? 'OKLab' : 'OKLCH' }, s)) })] })), onScale && (_jsxs("label", { children: [_jsx("span", { children: "Scale" }), _jsx("select", { className: "tk-gr-control", value: scale, onChange: e => onScale(e.target.value), children: SCALES.map(s => _jsx("option", { value: s, children: s }, s)) })] })), buttonTip('Add a stop', _jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Add a stop", ...Tip ? {} : { title: 'Add a stop' }, onClick: add, children: "+" })), reset && buttonTip('Back to the default', (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Reset", ...Tip ? {} : { title: 'Back to the default' }, onClick: () => { finish(); change(initial); }, children: "\u21BA" }))), undo && buttonTip(undoTip, (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Undo", ...Tip ? {} : { title: undoTip }, disabled: !undo.canUndo, onClick: () => history('undo'), children: "\u21B6" }))), undo && buttonTip(redoTip, (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Redo", ...Tip ? {} : { title: redoTip }, disabled: !undo.canRedo, onClick: () => history('redo'), children: "\u21B7" })))] }), _jsx("div", { ref: bar, className: "tk-gr-bar", role: "group", "aria-label": label, ...undo ? { tabIndex: -1 } : {}, style: { background: cssGradient(g, along) }, onClick: onBarClick, onBlur: e => { if (!e.currentTarget.contains(e.relatedTarget))
                    finish('key'); }, children: stops.map(([v, c], i) => tip(fmt(v), (_jsx("span", { ref: el => { handles.current[i] = el; }, className: "tk-gr-handle", role: "slider", tabIndex: 0, "aria-label": `Stop ${i + 1} of ${stops.length}, ${normalHex(c)}`, "aria-valuemin": lo, "aria-valuemax": hi, "aria-valuenow": v, "aria-valuetext": fmt(v), ...Tip ? {} : { title: fmt(v) }, ...i === current ? { 'data-selected': '' } : {}, style: { left: pct(position(v, along)), background: normalHex(c) }, onPointerDown: e => onHandleDown(i, e), onClick: e => e.stopPropagation(), onFocus: () => setSelected(i), onKeyDown: e => onHandleKey(i, e), onKeyUp: onHandleKeyUp }, i)), i)) }), marks?.length ? (_jsx("div", { className: "tk-gr-marks", children: checked.map((m, k) => (_jsx("span", { className: "tk-gr-mark", ...m.low ? { 'data-low-contrast': '' } : {}, ...end(m.value) ? { 'data-end': end(m.value) } : {}, style: { left: pct(position(m.value, along)) }, children: 'label' in m ? m.label : null }, k))) })) : null, floors.length > 0 && (_jsx("div", { className: "tk-gr-warnings", children: runs.map((run, k) => {
                    const [p0, p1] = [position(run[0].value, along), position(run.at(-1).value, along)];
                    const text = warning(run);
                    const at = p1 <= 0 ? 'start' : p0 >= 1 ? 'end' : undefined;
                    return (_jsx("span", { className: "tk-gr-warn-run", ...at ? { 'data-end': at } : {}, style: { left: pct(p0), width: pct(p1 - p0) }, children: tip(text, _jsx("span", { className: "tk-gr-warn", role: "img", "aria-label": text, ...Tip ? {} : { title: text }, children: "\u26A0" })) }, k));
                }) })), !marks?.length && (_jsxs("div", { className: "tk-gr-ends", children: [_jsx("span", { children: fmt(lo) }), _jsx("span", { children: fmt(hi) })] })), stop && current !== null && (_jsxs("div", { className: "tk-gr-stop", children: [buttonTip(picker ? 'Close the color picker' : 'Pick a color', (_jsx("button", { ref: swatch, type: "button", className: "tk-gr-swatch", "aria-label": `Stop color, ${normalHex(stop[1])}`, "aria-expanded": picker, "aria-controls": pickerId, ...Tip ? {} : { title: picker ? 'Close the color picker' : 'Pick a color' }, style: { background: normalHex(stop[1]) }, onPointerEnter: prefetch, onFocus: prefetch, onClick: () => setPicker(p => !p) }))), _jsx(NumberField, { label: "Stop value", value: stop[0], onValue: v => put(current, ([, c]) => [snap(v), c]), step: step, domain: domain, onStart: () => begin('number'), onEnd: () => finish('number') }), format && format(stop[0]) !== String(stop[0]) && _jsx("span", { className: "tk-gr-stop-value", children: format(stop[0]) }), buttonTip('Remove this stop', (_jsx("button", { type: "button", className: "tk-gr-control", "aria-label": "Remove this stop", ...Tip ? {} : { title: 'Remove this stop' }, disabled: stops.length <= 2, onClick: () => remove(current), children: "\u00D7" })))] })), picker && stop && current !== null && (_jsx(Suspense, { fallback: null, children: _jsx(ColorPicker, { id: pickerId, label: "Stop color", value: normalHex(stop[1]), onChange: hex => put(current, ([v]) => [v, hex]), onGesture: phase => phase === 'start' ? begin('color') : finish('color'), swatches: [...stops.filter((_, k) => k !== current).map(([, c]) => c), ...swatches], Tip: Tip, onClose: () => {
                        setPicker(false);
                        swatch.current?.focus();
                    } }) }))] }));
}
//# sourceMappingURL=GradientEditor.js.map