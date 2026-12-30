import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, } from 'react';
import { formatTime, segmentAt } from './core.js';
const { max, min } = Math;
/**
 * A track over time: a playhead that follows the clock, a strip under it, an optional trim range, and keyframe marks.
 * A press on the track pauses and seeks, and a drag scrubs; on release, playback resumes if it was playing. A trim
 * handle drags (or moves by keys) with the playhead on it, which goes back to the range's start on release.
 */
export function Timeline({ clock, duration, strip, start, end, onTrim, minLength = 0.1, marks = [], fps = 30, format = formatTime, label = 'Timeline', className, }) {
    const trim = onTrim !== undefined && start !== undefined && end !== undefined;
    const range = { start: start ?? 0, end: end ?? duration };
    const track = useRef(null);
    const playhead = useRef(null);
    const segment = useRef(null);
    // What the frame loop and a drag read: the latest props, and the range as of the last edit (which may not have
    // rendered yet)
    const latest = useRef({ marks, duration, range });
    useEffect(() => {
        latest.current = { marks, duration, range: { ...range } };
    });
    const drag = useRef(null);
    // The playhead and the tint follow the clock every frame by setting their style, so playback doesn't re-render React
    useEffect(() => {
        let raf = 0;
        const tick = () => {
            const c = clock.current;
            if (c) {
                const { marks, duration } = latest.current;
                const t = c.currentTime;
                if (playhead.current)
                    playhead.current.style.left = pct(t, duration);
                const seg = segment.current;
                const i = segmentAt(marks, t);
                if (seg && i >= 0) {
                    seg.style.left = pct(marks[i], duration);
                    seg.style.width = pct(marks[i + 1] - marks[i], duration);
                }
            }
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [clock]);
    const timeAt = (x) => {
        const box = track.current.getBoundingClientRect();
        return max(0, min(duration, box.width ? ((x - box.left) / box.width) * duration : 0));
    };
    /** Move a trim end, or the playhead, to `t`: a trim end takes the playhead with it */
    function apply(kind, t) {
        const c = clock.current;
        if (kind === 'scrub') {
            if (c)
                c.currentTime = t;
            return;
        }
        const r = latest.current.range;
        if (kind === 'start')
            r.start = max(0, min(t, r.end - minLength));
        else
            r.end = min(duration, max(t, r.start + minLength));
        onTrim?.(r.start, r.end);
        if (c)
            c.currentTime = r[kind];
    }
    function down(kind, e) {
        e.stopPropagation();
        // No text selection or focus change from the press; a trim handle takes focus itself, so its keys work next
        e.preventDefault();
        if (kind !== 'scrub')
            e.currentTarget.focus();
        const c = clock.current;
        drag.current = { kind, wasPlaying: c ? !c.paused : false };
        c?.pause();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        apply(kind, timeAt(e.clientX));
    }
    function move(e) {
        if (drag.current)
            apply(drag.current.kind, timeAt(e.clientX));
    }
    function up() {
        const d = drag.current;
        drag.current = null;
        const c = clock.current;
        if (!d || !c)
            return;
        if (d.kind !== 'scrub')
            c.currentTime = latest.current.range.start;
        if (d.wasPlaying)
            void c.play();
    }
    /** A trim handle's keys: a frame per arrow, a second with Shift; Home and End to the furthest it can go */
    function onHandleKey(kind, e) {
        const by = e.shiftKey ? 1 : 1 / fps;
        const at = latest.current.range[kind];
        const to = {
            ArrowLeft: at - by, ArrowDown: at - by, ArrowRight: at + by, ArrowUp: at + by, Home: 0, End: duration,
        }[e.key];
        if (to === undefined)
            return;
        e.preventDefault();
        e.stopPropagation();
        apply(kind, to);
    }
    function seek(t) {
        const c = clock.current;
        if (!c)
            return;
        c.pause();
        c.currentTime = t;
    }
    const handle = (kind) => (_jsx("div", { className: "tk-kf-handle", "data-end": kind, role: "slider", tabIndex: 0, "aria-label": kind === 'start' ? 'Trim start' : 'Trim end', "aria-valuemin": kind === 'start' ? 0 : range.start + minLength, "aria-valuemax": kind === 'start' ? range.end - minLength : duration, "aria-valuenow": range[kind], "aria-valuetext": format(range[kind]), style: { left: pct(range[kind], duration) }, onPointerDown: e => down(kind, e), onKeyDown: e => onHandleKey(kind, e) }));
    return (_jsxs("div", { className: ['tk-kf', className].filter(Boolean).join(' '), children: [_jsxs("div", { ref: track, className: "tk-kf-track", role: "group", "aria-label": label, onPointerDown: e => down('scrub', e), onPointerMove: move, onPointerUp: up, onPointerCancel: up, children: [strip !== undefined && _jsx("div", { className: "tk-kf-strip", children: strip }), trim && (_jsxs(_Fragment, { children: [_jsx("div", { className: "tk-kf-shade", style: { left: 0, width: pct(range.start, duration) } }), _jsx("div", { className: "tk-kf-shade", style: { left: pct(range.end, duration), right: 0 } }), _jsx("div", { className: "tk-kf-range", style: { left: pct(range.start, duration), width: pct(range.end - range.start, duration) } })] })), marks.length > 2 && _jsx("div", { ref: segment, className: "tk-kf-seg" }), _jsx("div", { ref: playhead, className: "tk-kf-playhead" }), marks.map((t, i) => (_jsx("button", { type: "button", className: "tk-kf-mark", "aria-label": `Keyframe at ${format(t)}`, style: { left: pct(t, duration) }, onPointerDown: e => {
                            e.stopPropagation();
                            seek(t);
                        }, onClick: () => seek(t) }, i))), trim && handle('start'), trim && handle('end')] }), trim && (_jsxs("div", { className: "tk-kf-times", children: [_jsx("span", { children: format(range.start) }), _jsxs("span", { className: "tk-kf-length", children: [(range.end - range.start).toFixed(2), "s"] }), _jsx("span", { children: format(range.end) })] }))] }));
}
const pct = (t, duration) => `${duration > 0 ? (t / duration) * 100 : 0}%`;
//# sourceMappingURL=Timeline.js.map