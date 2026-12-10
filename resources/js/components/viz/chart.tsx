import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useId } from 'react';

import { Sketch, sketch } from './rough';

// Shared pieces for hand-drawn x–y charts: a frame that maps values to pixels,
// sketched axes, and a track that makes a horizontal drag keyboard-accessible.

export interface Frame {
    width: number;
    height: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
    x: (value: number) => number;
    y: (value: number) => number;
}

interface Margin {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

const MARGIN: Margin = { top: 14, right: 14, bottom: 44, left: 58 };

export function frame(
    width: number,
    height: number,
    xDomain: [number, number],
    yDomain: [number, number],
    margin: Partial<Margin> = {},
): Frame {
    const m = { ...MARGIN, ...margin };
    const left = m.left;
    const right = width - m.right;
    const top = m.top;
    const bottom = height - m.bottom;

    return {
        width,
        height,
        left,
        right,
        top,
        bottom,
        x: (value) => left + ((value - xDomain[0]) / (xDomain[1] - xDomain[0])) * (right - left),
        y: (value) => bottom - ((value - yDomain[0]) / (yDomain[1] - yDomain[0])) * (bottom - top),
    };
}

// Evenly spaced values from `lo` to `hi`, both included.
export function grid(lo: number, hi: number, points: number): number[] {
    return Array.from({ length: points }, (_, i) => lo + ((hi - lo) * i) / (points - 1));
}

interface AxesProps {
    frame: Frame;
    xTicks: number[];
    yTicks: number[];
    xLabel: string;
    yLabel: string;
    formatX?: (value: number) => string;
    formatY?: (value: number) => string;
    // Faint horizontal lines at these y values, such as 0 and 1 for a probability.
    rules?: number[];
}

export function Axes({
    frame: f,
    xTicks,
    yTicks,
    xLabel,
    yLabel,
    formatX = String,
    formatY = String,
    rules,
}: AxesProps) {
    return (
        <g>
            {rules?.map((value) => (
                <line
                    key={value}
                    x1={f.left}
                    x2={f.right}
                    y1={f.y(value)}
                    y2={f.y(value)}
                    className="stroke-rule"
                    strokeWidth={1.5}
                />
            ))}
            <Sketch drawable={sketch.line(f.left, f.bottom, f.right, f.bottom, { strokeWidth: 1.6 })} />
            <Sketch drawable={sketch.line(f.left, f.top, f.left, f.bottom, { strokeWidth: 1.6 })} />
            {xTicks.map((tick) => (
                <g key={tick}>
                    <Sketch
                        drawable={sketch.line(f.x(tick), f.bottom, f.x(tick), f.bottom + 6, { strokeWidth: 1.2 })}
                    />
                    <text
                        x={f.x(tick)}
                        y={f.bottom + 20}
                        textAnchor="middle"
                        className="fill-ink-2 font-mono text-[11px]"
                    >
                        {formatX(tick)}
                    </text>
                </g>
            ))}
            {yTicks.map((tick) => (
                <g key={tick}>
                    <Sketch drawable={sketch.line(f.left - 6, f.y(tick), f.left, f.y(tick), { strokeWidth: 1.2 })} />
                    <text
                        x={f.left - 10}
                        y={f.y(tick) + 4}
                        textAnchor="end"
                        className="fill-ink-2 font-mono text-[11px]"
                    >
                        {formatY(tick)}
                    </text>
                </g>
            ))}
            <text
                x={(f.left + f.right) / 2}
                y={f.height - 6}
                textAnchor="middle"
                className="fill-ink-2 font-mono text-[12px]"
            >
                {xLabel}
            </text>
            <text
                transform={`translate(12 ${(f.top + f.bottom) / 2}) rotate(-90)`}
                textAnchor="middle"
                className="fill-ink-2 font-mono text-[12px]"
            >
                {yLabel}
            </text>
        </g>
    );
}

interface CurveProps {
    points: [number, number][];
    stroke?: string;
    width?: number;
    dashed?: boolean;
}

// A sketched curve through points already in pixels.
export function Curve({ points, stroke = 'ink', width = 2.4, dashed = false }: CurveProps) {
    if (points.length < 2) return null;

    return (
        <g strokeDasharray={dashed ? '7 6' : undefined}>
            <Sketch drawable={sketch.curve(points, { strokeWidth: width, roughness: 0.3 })} stroke={stroke} />
        </g>
    );
}

interface SegmentProps {
    from: [number, number];
    to: [number, number];
    stroke?: string;
    width?: number;
    dashed?: boolean;
}

export function Segment({ from, to, stroke = 'ink', width = 1.8, dashed = false }: SegmentProps) {
    return (
        <g strokeDasharray={dashed ? '6 5' : undefined}>
            <Sketch
                drawable={sketch.line(from[0], from[1], to[0], to[1], { strokeWidth: width, roughness: 0.6 })}
                stroke={stroke}
            />
        </g>
    );
}

interface DotProps {
    x: number;
    y: number;
    color?: string;
    size?: number;
}

// A filled, sketched point, such as the value a drag moves.
export function Dot({ x, y, color = 'series-2', size = 15 }: DotProps) {
    return (
        <Sketch
            drawable={sketch.circle(x, y, size, { fill: 'fill', fillStyle: 'solid', strokeWidth: 1.6, roughness: 0.5 })}
            fill={color}
        />
    );
}

// The part of the straight line through two points that lies inside a frame,
// in pixels, or null when the line misses the frame.
export function clipLine(
    f: Frame,
    a: [number, number],
    b: [number, number],
): [[number, number], [number, number]] | null {
    let t0 = 0;
    let t1 = 1;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    // Liang–Barsky: narrow the segment against each edge of the frame in turn.
    const edges: [number, number][] = [
        [-dx, a[0] - f.left],
        [dx, f.right - a[0]],
        [-dy, a[1] - f.top],
        [dy, f.bottom - a[1]],
    ];
    for (const [p, q] of edges) {
        if (p === 0) {
            if (q < 0) return null;
            continue;
        }
        const t = q / p;
        if (p < 0) t0 = Math.max(t0, t);
        else t1 = Math.min(t1, t);
    }
    if (t0 > t1) return null;

    return [
        [a[0] + t0 * dx, a[1] + t0 * dy],
        [a[0] + t1 * dx, a[1] + t1 * dy],
    ];
}

export type TrackKey = 'decrease' | 'increase' | 'pageDown' | 'pageUp' | 'min' | 'max';

const KEYS: Record<string, TrackKey> = {
    ArrowLeft: 'decrease',
    ArrowDown: 'decrease',
    ArrowRight: 'increase',
    ArrowUp: 'increase',
    PageDown: 'pageDown',
    PageUp: 'pageUp',
    Home: 'min',
    End: 'max',
};

interface TrackProps {
    label: string;
    // Where the track sits over the chart, in pixels.
    style: CSSProperties;
    value: number;
    min: number;
    max: number;
    valueText: string;
    // A click or drag, as a fraction from 0 at the track's left edge to 1 at its right.
    onDrag: (fraction: number) => void;
    onKey: (key: TrackKey) => void;
    // What the keys do, for screen readers.
    hint: string;
    children?: ReactNode;
}

// An invisible slider laid over a chart. A click or a horizontal drag sets the
// value, and the arrow keys, Page Up, Page Down, Home, and End move it.
// Vertical touches still scroll the page.
export function Track({ label, style, value, min, max, valueText, onDrag, onKey, hint, children }: TrackProps) {
    const id = useId();

    const fraction = (event: PointerEvent<HTMLDivElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();

        return Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const key = KEYS[event.key];
        if (!key) return;
        event.preventDefault();
        onKey(key);
    };

    return (
        <>
            <div
                role="slider"
                tabIndex={0}
                aria-label={label}
                aria-describedby={id}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-valuenow={Number.isFinite(value) ? value : undefined}
                aria-valuetext={valueText}
                className="absolute cursor-ew-resize touch-pan-y rounded-sm"
                style={style}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    onDrag(fraction(event));
                }}
                onPointerMove={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) onDrag(fraction(event));
                }}
                onKeyDown={onKeyDown}
            >
                {children}
            </div>
            <span id={id} className="sr-only">
                {hint}
            </span>
        </>
    );
}

// Moves a value by a key press, within its limits.
export function stepValue(
    value: number,
    key: TrackKey,
    limits: { min: number; max: number; step: number; page?: number },
) {
    const page = limits.page ?? limits.step * 10;
    const moved = {
        decrease: value - limits.step,
        increase: value + limits.step,
        pageDown: value - page,
        pageUp: value + page,
        min: limits.min,
        max: limits.max,
    }[key];
    // Rounding to the step keeps values such as 0.30000000000000004 out of the state.
    const rounded = Math.round(moved / limits.step) * limits.step;

    return Math.min(limits.max, Math.max(limits.min, Number(rounded.toFixed(6))));
}

interface ReadoutProps {
    items: [label: string, value: ReactNode][];
}

// A row of labeled live values under a chart.
export function Readout({ items }: ReadoutProps) {
    return (
        <dl className="flex w-fit flex-wrap gap-x-5 gap-y-1 rounded-xl border-2 border-ink bg-card px-3 py-1.5 font-mono text-xs text-ink-2 tabular-nums shadow-[2px_2px_0_var(--color-ink)]">
            {items.map(([label, value]) => (
                <div key={label} className="flex gap-2">
                    <dt>{label}</dt>
                    <dd className="text-ink">{value}</dd>
                </div>
            ))}
        </dl>
    );
}
