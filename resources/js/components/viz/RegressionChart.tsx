import { type KeyboardEvent, type PointerEvent, memo, useId, useMemo, useRef } from 'react';

import { tickValues } from './DotPile';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export type Tone = 'ink' | 'ink-3' | 'series-1' | 'series-2' | 'series-3' | 'gold' | 'red';

interface Axis {
    domain: [number, number];
    label: string;
}

export interface ChartPoints {
    x: ArrayLike<number>;
    y: ArrayLike<number>;
    // 0 or 1 for each point; the second group is drawn in the second series color.
    group?: ArrayLike<number>;
}

export interface ChartLine {
    key: string;
    intercept: number;
    slope: number;
    tone: Tone;
    dashed?: boolean;
    thin?: boolean;
}

// A normal distribution drawn sideways at one value of x. Its curve rises to
// the right of the vertical line at x, centered on the distribution's mean.
export interface ChartSlice {
    key: string;
    x: number;
    mean: number;
    sd: number;
    tone: Tone;
    dashed?: boolean;
    // Short lines of text drawn beside the curve, such as "mean 69.1".
    caption?: string[];
    // What a screen reader announces for the slice and its current value.
    name: string;
    valueText: string;
    // Counts of real observations near x, as a density per unit of y, drawn as bars behind the curve.
    bars?: { from: number; to: number; density: number }[];
    // Draw the bars alone, without the curve.
    barsOnly?: boolean;
    // An estimated density per unit of y on a grid of y values, drawn in place of the normal curve.
    estimate?: { y: ArrayLike<number>; density: ArrayLike<number> };
}

// A point on a line that the reader drags up or down.
export interface ChartHandle {
    key: string;
    x: number;
    y: number;
    name: string;
    valueText: string;
    // The size of one arrow-key press, in y units.
    step: number;
    onMove: (y: number) => void;
}

export interface LegendItem {
    label: string;
    tone: Tone;
    mark: 'dot' | 'line' | 'dashed' | 'curve';
}

interface Props {
    x: Axis;
    y: Axis;
    points?: ChartPoints;
    // Draw the points lightly, behind a highlighted band.
    faded?: boolean;
    // A highlighted range of x. Points inside it are drawn at full strength.
    band?: { from: number; to: number };
    // Called with the x value under the pointer when the reader clicks or drags on the plot.
    // A pointer shortcut only: the page offers a labeled control for the same value.
    onPick?: (x: number) => void;
    // Marked values, such as the mean of y within each band of x.
    means?: { x: number; y: number }[];
    lines?: ChartLine[];
    // Many lines drawn lightly, such as fits to different samples.
    faintLines?: { intercept: number; slope: number }[];
    // Draws each point's vertical distance to this mean.
    residualFrom?: (x: number, group: number) => number;
    slices?: ChartSlice[];
    // The standard normal density on a grid of z values, from the engine.
    bell?: { z: ArrayLike<number>; density: ArrayLike<number> };
    // Pixels per unit of density for the slices. A chart with a wider y range needs more.
    densityUnit?: number;
    sliceRange?: { min: number; max: number; step: number };
    onSliceMove?: (key: string, x: number) => void;
    onSliceRemove?: (key: string) => void;
    handles?: ChartHandle[];
    legend?: LegendItem[];
    height?: number;
    description: string;
}

const MARGIN = { top: 26, right: 12, bottom: 44, left: 40 };
// Pixels per unit of density: a normal curve with an SD of 2.3 peaks 80px from its line.
const DENSITY_UNIT = 460;
const MAX_BELL = 170;
const BELL_REACH = 3.2;
const HANDLE = 28;

interface Geometry {
    width: number;
    height: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
    x: (value: number) => number;
    y: (value: number) => number;
    fromX: (px: number) => number;
    fromY: (px: number) => number;
}

// A scatterplot with regression lines and normal distributions drawn
// sideways along them. Slices move along x and handles move along y, by
// pointer or by the arrow keys.
export function RegressionChart(props: Props) {
    const { points, band, means = [], lines = [], faintLines = [], slices = [], handles = [], legend = [] } = props;
    const { bell, sliceRange, onSliceMove, onSliceRemove, residualFrom, description, onPick } = props;
    const [ref, width] = useWidth<HTMLDivElement>();
    const clip = useId();
    const height = props.height ?? (width < 480 ? 340 : 440);
    const [x0, x1] = props.x.domain;
    const [y0, y1] = props.y.domain;

    const geometry = useMemo<Geometry>(() => {
        const left = MARGIN.left;
        const right = width - MARGIN.right;
        const top = MARGIN.top;
        const bottom = height - MARGIN.bottom;

        return {
            width,
            height,
            left,
            right,
            top,
            bottom,
            x: (value) => left + ((value - x0) / (x1 - x0)) * (right - left),
            y: (value) => bottom - ((value - y0) / (y1 - y0)) * (bottom - top),
            fromX: (px) => x0 + ((px - left) / (right - left)) * (x1 - x0),
            fromY: (px) => y0 + ((bottom - px) / (bottom - top)) * (y1 - y0),
        };
    }, [width, height, x0, x1, y0, y1]);
    const { left, right, top, bottom, x, y } = geometry;

    const density = props.densityUnit ?? DENSITY_UNIT;
    const unit = width < 480 ? density * 0.55 : density;
    const shapes = bell
        ? slices
              .filter((slice) => slice.x >= x0 && slice.x <= x1)
              .map((slice) => bellShape(slice, bell, geometry, unit))
        : [];

    return (
        <figure className="flex flex-col gap-2">
            <div ref={ref} className="relative select-none" style={{ height }}>
                <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={description}>
                    <defs>
                        <clipPath id={clip}>
                            <rect x={left} y={top - 8} width={right - left} height={bottom - top + 8} />
                        </clipPath>
                    </defs>
                    <Axes geometry={geometry} x={props.x} y={props.y} />
                    <g clipPath={`url(#${clip})`}>
                        {band && (
                            <rect
                                x={x(band.from)}
                                y={top}
                                width={x(band.to) - x(band.from)}
                                height={bottom - top}
                                className="fill-gold opacity-20"
                            />
                        )}
                        {faintLines.map((line, i) => (
                            <line
                                key={i}
                                x1={left}
                                y1={y(line.intercept + line.slope * x0)}
                                x2={right}
                                y2={y(line.intercept + line.slope * x1)}
                                className="stroke-series-2 opacity-30"
                                strokeWidth={1}
                            />
                        ))}
                        {points && (
                            <Points
                                points={points}
                                geometry={geometry}
                                faded={props.faded ?? false}
                                band={band}
                                residualFrom={residualFrom}
                            />
                        )}
                        {shapes.map((shape) => (
                            <Bell key={shape.slice.key} shape={shape} geometry={geometry} />
                        ))}
                        {lines.map((line) => (
                            <Sketch
                                key={line.key}
                                drawable={sketch.line(
                                    left,
                                    y(line.intercept + line.slope * x0),
                                    right,
                                    y(line.intercept + line.slope * x1),
                                    {
                                        strokeWidth: line.thin ? 1.6 : 2.4,
                                        roughness: 0.6,
                                        // One stroke, so the dashes of two overlapping strokes do not blur.
                                        disableMultiStroke: line.dashed,
                                    },
                                )}
                                stroke={line.tone}
                                dash={line.dashed ? '8 6' : undefined}
                            />
                        ))}
                        {means.map((mean) => (
                            <circle
                                key={mean.x}
                                cx={x(mean.x)}
                                cy={y(mean.y)}
                                r={5}
                                className="fill-gold stroke-ink"
                                strokeWidth={1.5}
                            />
                        ))}
                        {shapes
                            .filter(({ slice }) => !slice.barsOnly && !slice.estimate)
                            .map(({ slice, px }) => (
                                <circle
                                    key={slice.key}
                                    cx={px}
                                    cy={y(slice.mean)}
                                    r={4.5}
                                    className="fill-card stroke-ink"
                                    strokeWidth={1.8}
                                />
                            ))}
                        {handles.map((handle) => (
                            <rect
                                key={handle.key}
                                x={x(handle.x) - 7}
                                y={y(handle.y) - 7}
                                width={14}
                                height={14}
                                rx={3}
                                className="fill-gold stroke-ink"
                                strokeWidth={2}
                            />
                        ))}
                    </g>
                    {shapes.map(({ slice, px, peak }) => {
                        if (!slice.caption) return null;
                        const width = 7 * Math.max(...slice.caption.map((line) => line.length));
                        // Beside the curve's peak. Left of the slice's line when the chart's edge cuts the curve short.
                        const direction = px + peak + 6 + width > right ? -1 : 1;
                        const left = direction > 0 ? px + peak + 6 : px - 8;
                        const clamp = (value: number) => Math.max(top + 10, Math.min(bottom - 18, value));
                        // Above the line by default. Below the curve when a handle would sit under the text.
                        const above = clamp(y(slice.mean + 1.5 * slice.sd));
                        const hitsHandle = handles.some((handle) => {
                            const hx = x(handle.x);
                            const inX =
                                direction > 0
                                    ? hx > left - 10 && hx < left + width + 10
                                    : hx < left + 10 && hx > left - width - 10;
                            const hy = y(handle.y);
                            return inX && hy > above - 22 && hy < above + 13 * slice.caption!.length + 8;
                        });
                        const firstLine = hitsHandle ? clamp(y(slice.mean - 2.2 * slice.sd)) : above;

                        return (
                            <text
                                key={slice.key}
                                textAnchor={direction > 0 ? 'start' : 'end'}
                                className="fill-ink stroke-card font-mono text-[11px] [paint-order:stroke]"
                                strokeWidth={3}
                            >
                                {slice.caption.map((line, i) => (
                                    <tspan key={line} x={left} y={firstLine + i * 13}>
                                        {line}
                                    </tspan>
                                ))}
                            </text>
                        );
                    })}
                </svg>
                {onPick && (
                    <div
                        aria-hidden="true"
                        className="absolute cursor-ew-resize touch-none"
                        style={{ left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }}
                        onPointerDown={(event) => {
                            event.currentTarget.setPointerCapture(event.pointerId);
                            onPick(geometry.fromX(left + event.nativeEvent.offsetX));
                        }}
                        onPointerMove={(event) => {
                            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                            const bounds = event.currentTarget.getBoundingClientRect();
                            onPick(geometry.fromX(left + event.clientX - bounds.left));
                        }}
                    />
                )}
                {onSliceMove &&
                    sliceRange &&
                    shapes
                        .filter(({ slice }) => !slice.barsOnly)
                        .map((shape) => (
                            <SliceGrip
                                key={shape.slice.key}
                                shape={shape}
                                geometry={geometry}
                                range={sliceRange}
                                onMove={(value) => onSliceMove(shape.slice.key, value)}
                                onRemove={onSliceRemove && (() => onSliceRemove(shape.slice.key))}
                            />
                        ))}
                {handles.map((handle) => (
                    <HandleGrip key={handle.key} handle={handle} geometry={geometry} domain={props.y.domain} />
                ))}
            </div>
            {legend.length > 0 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-ink-2">
                    {legend.map((item) => (
                        <li key={item.label} className="flex items-center gap-1.5">
                            <LegendMark item={item} />
                            {item.label}
                        </li>
                    ))}
                </ul>
            )}
        </figure>
    );
}

const Axes = memo(function Axes({ geometry, x, y }: { geometry: Geometry; x: Axis; y: Axis }) {
    const { left, right, top, bottom } = geometry;
    const xTicks = thin(tickValues(x.domain), (right - left) / 44);
    const yTicks = thin(tickValues(y.domain), (bottom - top) / 28);

    return (
        <g>
            <Sketch drawable={sketch.line(left, bottom, right, bottom, { strokeWidth: 1.6 })} />
            <Sketch drawable={sketch.line(left, top - 6, left, bottom, { strokeWidth: 1.6 })} />
            {xTicks.map((tick) => (
                <g key={tick}>
                    <Sketch
                        drawable={sketch.line(geometry.x(tick), bottom, geometry.x(tick), bottom + 6, {
                            strokeWidth: 1.2,
                        })}
                    />
                    <text
                        x={geometry.x(tick)}
                        y={bottom + 20}
                        textAnchor="middle"
                        className="fill-ink-2 font-mono text-[11px]"
                    >
                        {tick}
                    </text>
                </g>
            ))}
            {yTicks.map((tick) => (
                <g key={tick}>
                    <Sketch
                        drawable={sketch.line(left - 6, geometry.y(tick), left, geometry.y(tick), { strokeWidth: 1.2 })}
                    />
                    <text
                        x={left - 10}
                        y={geometry.y(tick) + 4}
                        textAnchor="end"
                        className="fill-ink-2 font-mono text-[11px]"
                    >
                        {tick}
                    </text>
                </g>
            ))}
            <text
                x={(left + right) / 2}
                y={bottom + 38}
                textAnchor="middle"
                className="fill-ink-2 font-mono text-[12px]"
            >
                {x.label}
            </text>
            <text x={4} y={12} className="fill-ink-2 font-mono text-[12px]">
                {y.label}
            </text>
        </g>
    );
});

// Keeps every other tick until at most `room` remain.
function thin(ticks: number[], room: number): number[] {
    let kept = ticks;
    while (kept.length > 2 && kept.length > room) kept = kept.filter((_, i) => i % 2 === 0);

    return kept;
}

interface PointsProps {
    points: ChartPoints;
    geometry: Geometry;
    faded: boolean;
    band?: { from: number; to: number };
    residualFrom?: (x: number, group: number) => number;
}

// Plain circles: a thousand sketched dots would be slow to redraw during a drag.
const Points = memo(function Points({ points, geometry, faded, band, residualFrom }: PointsProps) {
    const count = Math.min(points.x.length, points.y.length);
    const radius = count > 600 ? 2.1 : count > 150 ? 2.6 : 3.4;
    const marks = [];
    for (let i = 0; i < count; i++) {
        const px = geometry.x(points.x[i]);
        const py = geometry.y(points.y[i]);
        const group = points.group?.[i] ?? 0;
        const inBand = band !== undefined && points.x[i] >= band.from && points.x[i] <= band.to;
        if (residualFrom) {
            marks.push(
                <line
                    key={`r${i}`}
                    x1={px}
                    y1={py}
                    x2={px}
                    y2={geometry.y(residualFrom(points.x[i], group))}
                    className="stroke-ink-3 opacity-60"
                    strokeWidth={1}
                />,
            );
        }
        marks.push(
            <circle
                key={i}
                cx={px}
                cy={py}
                r={inBand ? radius + 0.8 : radius}
                className={`${group ? 'fill-series-2' : 'fill-series-1'} ${inBand ? 'stroke-ink' : ''}`}
                strokeWidth={inBand ? 1 : 0}
                opacity={inBand ? 1 : faded ? 0.22 : 0.5}
            />,
        );
    }

    return <g>{marks}</g>;
});

interface BellShape {
    slice: ChartSlice;
    px: number;
    // Pixels from the line to the curve's peak.
    peak: number;
    // Pixels per unit of density, after any cap on the peak.
    scale: number;
    outline: [number, number][];
}

function bellShape(
    slice: ChartSlice,
    bell: { z: ArrayLike<number>; density: ArrayLike<number> },
    geometry: Geometry,
    unit: number,
): BellShape {
    const px = geometry.x(slice.x);
    if (slice.estimate) {
        const { y, density } = slice.estimate;
        const top = Math.max(...Array.from(density));
        // The curve covers the heights where the estimate is visible, not the whole grid.
        const outline: [number, number][] = [];
        for (let i = 0; i < y.length; i++) {
            if (density[i] > 0.004 * top) outline.push([px + unit * density[i], geometry.y(y[i])]);
        }

        return { slice, px, peak: unit * top, scale: unit, outline };
    }
    const mode = bell.density[Math.floor(bell.z.length / 2)];
    // The density of N(mean, sd²) at mean + z·sd is φ(z)/sd, so a narrow curve is tall.
    const scale = Math.min(unit, (MAX_BELL * slice.sd) / mode);
    const peak = (scale * mode) / slice.sd;
    const outline = Array.from(
        { length: bell.z.length },
        (_, i) =>
            [px + (scale * bell.density[i]) / slice.sd, geometry.y(slice.mean + bell.z[i] * slice.sd)] as [
                number,
                number,
            ],
    );

    return { slice, px, peak, scale, outline };
}

const TONE_FILL: Record<Tone, string> = {
    ink: 'fill-ink',
    'ink-3': 'fill-ink-3',
    'series-1': 'fill-series-1',
    'series-2': 'fill-series-2',
    'series-3': 'fill-series-3',
    gold: 'fill-gold',
    red: 'fill-red',
};

const TONE_STROKE: Record<Tone, string> = {
    ink: 'stroke-ink',
    'ink-3': 'stroke-ink-3',
    'series-1': 'stroke-series-1',
    'series-2': 'stroke-series-2',
    'series-3': 'stroke-series-3',
    gold: 'stroke-gold',
    red: 'stroke-red',
};

function Bell({ shape, geometry }: { shape: BellShape; geometry: Geometry }) {
    const { slice, px, scale, outline } = shape;
    const first = outline[0];
    const last = outline[outline.length - 1];
    const area = `M${px},${first[1]}L${outline.map(([bx, by]) => `${bx},${by}`).join('L')}L${px},${last[1]}Z`;

    return (
        <g>
            {slice.bars?.map((bar) => {
                const length = scale * bar.density;

                return (
                    <rect
                        key={bar.from}
                        x={px}
                        y={geometry.y(bar.to) + 0.5}
                        width={length}
                        height={Math.max(0, geometry.y(bar.from) - geometry.y(bar.to) - 1)}
                        className="fill-ink-3 opacity-40"
                    />
                );
            })}
            {!slice.dashed && !slice.barsOnly && !slice.estimate && (
                <path d={area} className={`${TONE_FILL[slice.tone]} opacity-25`} />
            )}
            <Sketch
                drawable={sketch.line(px, first[1], px, last[1], { strokeWidth: 1.2, roughness: 0.4 })}
                stroke={slice.tone}
            />
            {slice.barsOnly || (
                <Sketch
                    drawable={sketch.curve(outline, {
                        strokeWidth: slice.dashed ? 1.8 : 2.2,
                        roughness: 0.4,
                        disableMultiStroke: slice.dashed,
                    })}
                    stroke={slice.tone}
                    dash={slice.dashed ? '5 5' : undefined}
                />
            )}
        </g>
    );
}

interface SliceGripProps {
    shape: BellShape;
    geometry: Geometry;
    range: { min: number; max: number; step: number };
    onMove: (x: number) => void;
    onRemove?: () => void;
}

// The invisible, focusable area over a slice. A drag or the left and right
// arrow keys move the slice along x. Delete removes it.
function SliceGrip({ shape, geometry, range, onMove, onRemove }: SliceGripProps) {
    const { slice, px, peak } = shape;
    const hint = useId();
    // How far the pointer was from the slice's line when the drag began.
    const grab = useRef(0);
    const reach = BELL_REACH * slice.sd;
    const topPx = Math.max(geometry.top, geometry.y(slice.mean + reach));
    const bottomPx = Math.min(geometry.bottom, geometry.y(slice.mean - reach));
    const start = px - 10;
    // The curve always rises to the right and the chart's edge cuts it short there.
    const reachPx = Math.min(peak + 16, geometry.right - start);
    const set = (value: number) => onMove(roundTo(Math.min(range.max, Math.max(range.min, value)), range.step));

    const valueAt = (event: PointerEvent<HTMLDivElement>) => {
        const bounds = event.currentTarget.parentElement?.getBoundingClientRect();

        return geometry.fromX(event.clientX - (bounds?.left ?? 0));
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const keys: Record<string, () => void> = {
            ArrowLeft: () => set(slice.x - range.step),
            ArrowRight: () => set(slice.x + range.step),
            ArrowDown: () => set(slice.x - range.step),
            ArrowUp: () => set(slice.x + range.step),
            PageDown: () => set(slice.x - 10 * range.step),
            PageUp: () => set(slice.x + 10 * range.step),
            Home: () => set(range.min),
            End: () => set(range.max),
            ...(onRemove ? { Delete: onRemove, Backspace: onRemove } : {}),
        };
        const action = keys[event.key];
        if (!action) return;
        event.preventDefault();
        action();
    };

    return (
        <>
            <div
                role="slider"
                tabIndex={0}
                aria-label={slice.name}
                aria-describedby={hint}
                aria-orientation="horizontal"
                aria-valuemin={range.min}
                aria-valuemax={range.max}
                aria-valuenow={slice.x}
                aria-valuetext={slice.valueText}
                className="absolute cursor-ew-resize touch-none rounded-md"
                style={{ left: start, width: reachPx, top: topPx, height: Math.max(24, bottomPx - topPx) }}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    grab.current = valueAt(event) - slice.x;
                }}
                onPointerMove={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) set(valueAt(event) - grab.current);
                }}
                onKeyDown={onKeyDown}
            />
            <span id={hint} className="sr-only">
                Left and right arrows move the slice.{onRemove ? ' Delete removes it.' : ''}
            </span>
        </>
    );
}

// The focusable square over a handle. A drag or the up and down arrow keys move it along y.
function HandleGrip({
    handle,
    geometry,
    domain,
}: {
    handle: ChartHandle;
    geometry: Geometry;
    domain: [number, number];
}) {
    const valueAt = (event: PointerEvent<HTMLDivElement>) => {
        const bounds = event.currentTarget.parentElement?.getBoundingClientRect();

        return geometry.fromY(event.clientY - (bounds?.top ?? 0));
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const keys: Record<string, number> = {
            ArrowUp: handle.step,
            ArrowRight: handle.step,
            ArrowDown: -handle.step,
            ArrowLeft: -handle.step,
            PageUp: 10 * handle.step,
            PageDown: -10 * handle.step,
        };
        const change = keys[event.key];
        if (change === undefined) return;
        event.preventDefault();
        handle.onMove(handle.y + change);
    };

    return (
        <div
            role="slider"
            tabIndex={0}
            aria-label={handle.name}
            aria-orientation="vertical"
            aria-valuemin={domain[0]}
            aria-valuemax={domain[1]}
            aria-valuenow={Math.round(handle.y * 10) / 10}
            aria-valuetext={handle.valueText}
            className="absolute cursor-ns-resize touch-none rounded-md"
            style={{
                left: geometry.x(handle.x) - HANDLE / 2,
                top: Math.min(geometry.bottom, Math.max(geometry.top, geometry.y(handle.y))) - HANDLE / 2,
                width: HANDLE,
                height: HANDLE,
            }}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) handle.onMove(valueAt(event));
            }}
            onKeyDown={onKeyDown}
        />
    );
}

function LegendMark({ item }: { item: LegendItem }) {
    return (
        <svg width={22} height={12} aria-hidden="true">
            {item.mark === 'dot' && <circle cx={11} cy={6} r={3.5} className={TONE_FILL[item.tone]} />}
            {(item.mark === 'line' || item.mark === 'dashed') && (
                <line
                    x1={1}
                    y1={6}
                    x2={21}
                    y2={6}
                    className={TONE_STROKE[item.tone]}
                    strokeWidth={2.2}
                    strokeDasharray={item.mark === 'dashed' ? '5 4' : undefined}
                />
            )}
            {item.mark === 'curve' && (
                <path
                    d="M1,11 C7,11 7,2 11,2 C15,2 15,11 21,11"
                    className={`${TONE_STROKE[item.tone]} fill-none`}
                    strokeWidth={2}
                />
            )}
        </svg>
    );
}

function roundTo(value: number, step: number): number {
    // Rounded again so 68.3 does not become 68.30000000000001.
    return Number((Math.round(value / step) * step).toFixed(4));
}
