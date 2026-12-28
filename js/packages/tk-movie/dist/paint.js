const { abs, cos, max, min, PI, sin } = Math;
const transparent = (color) => color === 'transparent' || color === 'none' || /(?:,\s*|\/\s*)0\)$/.test(color);
/** `8px`, or `50%` of the box */
const radius = (css, { width, height }) => min(css.endsWith('%') ? min(width, height) * parseFloat(css) / 100 : parseFloat(css) || 0, width / 2, height / 2);
/** Splits on commas outside parentheses: `rgb(1, 2, 3) 0%, red` → `['rgb(1, 2, 3) 0%', 'red']` */
export function splitTop(css) {
    const parts = [];
    let depth = 0, from = 0;
    for (let i = 0; i < css.length; i++) {
        const c = css[i];
        if (c === '(')
            depth++;
        else if (c === ')')
            depth--;
        else if (c === ',' && !depth) {
            parts.push(css.slice(from, i).trim());
            from = i + 1;
        }
    }
    parts.push(css.slice(from).trim());
    return parts;
}
const SIDES = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 };
/**
 * A CSS `linear-gradient(…)` over `box`, as a canvas gradient's line and stops: a side (`to right`) or an angle, and color
 * stops with optional `%` or `px` positions. Null for anything else: a corner, a repeating or radial gradient.
 */
export function linearGradient(css, box) {
    const inner = /^linear-gradient\((.*)\)$/.exec(css.trim())?.[1];
    if (inner === undefined)
        return null;
    const parts = splitTop(inner);
    const first = parts[0] ?? '';
    const angle = SIDES[first] ?? (/^-?[\d.]+deg$/.test(first) ? parseFloat(first) : undefined);
    if (angle === undefined && first.startsWith('to '))
        return null;
    if (angle !== undefined)
        parts.shift();
    const deg = angle ?? 180;
    const a = deg * PI / 180;
    const [dx, dy] = [sin(a), -cos(a)];
    const length = abs(box.width * dx) + abs(box.height * dy);
    const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2];
    const stops = parts.map(part => {
        const [, color = '', at, unit] = /^(.*?)(?:\s+(-?[\d.]+)(%|px))?$/.exec(part);
        return { color, at: at === undefined ? null : unit === '%' ? parseFloat(at) / 100 : parseFloat(at) / length };
    });
    if (stops.length < 2)
        return null;
    // Unpositioned stops: the first at 0, the last at 1, the rest spread evenly between their neighbors
    const at = stops.map(s => s.at);
    at[0] ??= 0;
    at[at.length - 1] ??= 1;
    for (let i = 1; i < at.length; i++) {
        if (at[i] !== null)
            continue;
        let j = i;
        while (at[j] === null)
            j++;
        const [lo, hi] = [at[i - 1], at[j]];
        for (let k = i; k < j; k++)
            at[k] = lo + (hi - lo) * (k - i + 1) / (j - i + 1);
    }
    return {
        x0: cx - dx * length / 2, y0: cy - dy * length / 2,
        x1: cx + dx * length / 2, y1: cy + dy * length / 2,
        stops: stops.map(({ color }, i) => [min(1, max(0, at[i])), color]),
    };
}
/** An SVG shape's outline, in its own coordinates */
function geometry(el) {
    if (el instanceof SVGPathElement)
        return new Path2D(el.getAttribute('d') ?? '');
    const p = new Path2D();
    if (el instanceof SVGLineElement) {
        p.moveTo(el.x1.baseVal.value, el.y1.baseVal.value);
        p.lineTo(el.x2.baseVal.value, el.y2.baseVal.value);
    }
    else if (el instanceof SVGCircleElement) {
        p.arc(el.cx.baseVal.value, el.cy.baseVal.value, el.r.baseVal.value, 0, 2 * PI);
    }
    else if (el instanceof SVGEllipseElement) {
        p.ellipse(el.cx.baseVal.value, el.cy.baseVal.value, el.rx.baseVal.value, el.ry.baseVal.value, 0, 0, 2 * PI);
    }
    else if (el instanceof SVGRectElement) {
        p.rect(el.x.baseVal.value, el.y.baseVal.value, el.width.baseVal.value, el.height.baseVal.value);
    }
    else if (el instanceof SVGPolylineElement || el instanceof SVGPolygonElement) {
        const pts = el.points;
        for (let i = 0; i < pts.numberOfItems; i++) {
            const { x, y } = pts.getItem(i);
            if (i)
                p.lineTo(x, y);
            else
                p.moveTo(x, y);
        }
        if (el instanceof SVGPolygonElement)
            p.closePath();
    }
    else
        return null;
    return p;
}
const BASELINES = { central: 'middle', middle: 'middle', hanging: 'hanging', 'text-before-edge': 'top', 'text-after-edge': 'bottom' };
const ALIGNS = { start: 'left', middle: 'center', end: 'right' };
const JOINS = { round: 'round', bevel: 'bevel' };
const font = (style) => `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
/**
 * Paints an element, and what's in it, onto a 2D context where the browser laid it out, for a movie frame
 * (`MoviePage.draw`): canvases (a map's, deck's), backgrounds with their corner radius, linear-gradient backgrounds (a
 * color key), text word by word, and inline SVG (a sparkline, a clock face): shapes with their fill and stroke, and
 * `<text>` at its `x` and `y` with its anchor and baseline. Opacity multiplies down the tree.
 *
 * Not borders, shadows, images, filters, transforms on HTML, z-index (it paints in document order), radial gradients, or
 * SVG's `<use>`, `<image>`, gradients, patterns, clip paths and `<tspan>` positions. A `backdrop-filter` can't be painted:
 * turn it off in movie mode, so that `draw` and a screenshot agree. From njt, with ctbk's SVG, gradients and opacity.
 *
 * `scale` is canvas pixels per CSS pixel: by default, the context's width over `root`'s. `root`'s top left goes at the
 * context's. Draw after a seek: deck's canvas is 300×150 until deck's first draw.
 */
export function paintDom(ctx, root, scale = ctx.canvas.width / root.getBoundingClientRect().width) {
    const origin = root.getBoundingClientRect();
    const page = ctx.getTransform().scale(scale, scale).translate(-origin.left, -origin.top);
    const range = root.ownerDocument.createRange();
    ctx.save();
    // Word by word, each where the layout put it, so that wrapping and spacing come out as on screen. A canvas has no
    // tabular numbers, so text with them goes character by character, each centered in its cell, as the font centers a
    // tabular 1
    const text = (node, style, alpha) => {
        const tabular = style.fontVariantNumeric.includes('tabular-nums');
        const words = [...node.data.matchAll(tabular ? /\S/gu : /\S+/g)];
        if (!words.length)
            return;
        ctx.setTransform(page);
        ctx.globalAlpha = alpha;
        ctx.font = font(style);
        if ('letterSpacing' in ctx)
            ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
        ctx.fillStyle = style.color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        // A text range's box is the font's ascent plus descent
        const ascent = ctx.measureText(node.data).fontBoundingBoxAscent;
        const upper = style.textTransform === 'uppercase';
        for (const { 0: word, index } of words) {
            range.setStart(node, index);
            range.setEnd(node, index + word.length);
            const box = range.getBoundingClientRect();
            if (!box.width)
                continue;
            const shown = upper ? word.toUpperCase() : word;
            ctx.fillText(shown, tabular ? box.left + (box.width - ctx.measureText(shown).width) / 2 : box.left, box.top + ascent);
        }
    };
    const background = (style, box, alpha) => {
        const images = style.backgroundImage === 'none' ? [] : splitTop(style.backgroundImage).map(css => linearGradient(css, box));
        if (transparent(style.backgroundColor) && !images.some(Boolean))
            return;
        ctx.setTransform(page);
        ctx.globalAlpha = alpha;
        const r = radius(style.borderTopLeftRadius, box);
        const fill = (paint) => {
            ctx.fillStyle = paint;
            ctx.beginPath();
            ctx.roundRect(box.left, box.top, box.width, box.height, r);
            ctx.fill();
        };
        if (!transparent(style.backgroundColor))
            fill(style.backgroundColor);
        // The first image listed is on top
        for (const g of images.reverse()) {
            if (!g)
                continue;
            const gradient = ctx.createLinearGradient(g.x0, g.y0, g.x1, g.y1);
            for (const [at, color] of g.stops)
                gradient.addColorStop(at, color);
            fill(gradient);
        }
    };
    const svgText = (el, style, alpha) => {
        const ctm = el.getScreenCTM();
        const content = el.textContent ?? '';
        if (!ctm || !content.trim() || transparent(style.fill))
            return;
        ctx.setTransform(page.multiply(ctm));
        ctx.globalAlpha = alpha * parseFloat(style.fillOpacity);
        ctx.font = font(style);
        if ('letterSpacing' in ctx)
            ctx.letterSpacing = '0px';
        ctx.fillStyle = style.fill;
        ctx.textAlign = ALIGNS[style.textAnchor] ?? 'left';
        ctx.textBaseline = BASELINES[style.dominantBaseline] ?? 'alphabetic';
        const { x, y } = el;
        ctx.fillText(content, x.baseVal.numberOfItems ? x.baseVal.getItem(0).value : 0, y.baseVal.numberOfItems ? y.baseVal.getItem(0).value : 0);
    };
    const shape = (el, style, alpha) => {
        const ctm = el.getScreenCTM();
        const path = geometry(el);
        if (!ctm || !path)
            return;
        // A non-scaling stroke is as wide in CSS pixels however the shape is scaled: stroke its path mapped to the page
        const fixed = style.vectorEffect === 'non-scaling-stroke';
        let p = path;
        if (fixed) {
            p = new Path2D();
            p.addPath(path, ctm);
        }
        ctx.setTransform(fixed ? page : page.multiply(ctm));
        if (!transparent(style.fill) && !style.fill.startsWith('url(')) {
            ctx.globalAlpha = alpha * parseFloat(style.fillOpacity);
            ctx.fillStyle = style.fill;
            ctx.fill(p, style.fillRule === 'evenodd' ? 'evenodd' : 'nonzero');
        }
        const width = parseFloat(style.strokeWidth);
        if (!transparent(style.stroke) && !style.stroke.startsWith('url(') && width > 0) {
            ctx.globalAlpha = alpha * parseFloat(style.strokeOpacity);
            ctx.strokeStyle = style.stroke;
            ctx.lineWidth = width;
            ctx.lineCap = style.strokeLinecap === 'round' || style.strokeLinecap === 'square' ? style.strokeLinecap : 'butt';
            ctx.lineJoin = JOINS[style.strokeLinejoin] ?? 'miter';
            // SVG's default is 4, the canvas's 10: a jagged line (a sparkline) would get longer spikes
            ctx.miterLimit = parseFloat(style.strokeMiterlimit) || 4;
            ctx.setLineDash(style.strokeDasharray === 'none' ? [] : splitTop(style.strokeDasharray).map(parseFloat));
            ctx.stroke(p);
            ctx.setLineDash([]);
        }
    };
    const paint = (el, alpha) => {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden')
            return;
        const a = alpha * parseFloat(style.opacity);
        if (!a)
            return;
        if (el instanceof SVGElement) {
            if (el instanceof SVGTextElement)
                return svgText(el, style, a);
            if (el instanceof SVGGeometryElement)
                shape(el, style, a);
            // These hold no painted content
            else if (el instanceof SVGDefsElement || el instanceof SVGClipPathElement || el instanceof SVGMaskElement)
                return;
            for (const child of el.children)
                paint(child, a);
            return;
        }
        const box = el.getBoundingClientRect();
        if (el instanceof HTMLCanvasElement) {
            if (box.width && box.height) {
                ctx.setTransform(page);
                ctx.globalAlpha = a;
                ctx.drawImage(el, box.left, box.top, box.width, box.height);
            }
            return;
        }
        if (box.width && box.height)
            background(style, box, a);
        for (const node of el.childNodes) {
            if (node.nodeType === Node.TEXT_NODE)
                text(node, style, a);
            else if (node.nodeType === Node.ELEMENT_NODE)
                paint(node, a);
        }
    };
    paint(root, 1);
    ctx.restore();
}
/** Draws each canvas over the whole frame, scaled to fit it exactly: e.g. a map's, then deck's over it */
export function drawCanvases(ctx, canvases) {
    const { width, height } = ctx.canvas;
    for (const c of canvases)
        if (c)
            ctx.drawImage(c, 0, 0, width, height);
}
//# sourceMappingURL=paint.js.map