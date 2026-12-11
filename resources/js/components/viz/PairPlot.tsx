import { type PointerEvent, useId, useState } from 'react';

import { type DrawnLine, lineAt, lineThrough } from '@/lib/covariance';
import { type Critter as CritterInfo, fixed } from '@/lib/spread';

import { Axes, frame } from './chart';
import { Critter } from './Critters';
import { type Anchor, type Placed, dodge } from './dodge';
import { niceTicks } from './CritterLine';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

type Pair = { x: number; y: number };

interface Props {
    // The critter drawn at each point, and the measures on each axis.
    xAxis: CritterInfo;
    yAxis: CritterInfo;
    pairs: Pair[];
    // Marks both means with dashed lines.
    means?: boolean;
    // Shades the quadrants where a point's two deviations agree (blue) or disagree (red) in sign.
    quadrants?: boolean;
    // Labels the quadrants I to IV, counterclockwise from the upper right.
    numbered?: boolean;
    // A short annotation in the upper left of the plot, such as "r = 0.82".
    note?: string;
    // Draws the least-squares line through the points, with an optional label at its end.
    fit?: boolean;
    fitLabel?: string;
    // Draws each point's rectangle of deviations, shaded by the sign of their product.
    rectangles?: boolean;
    // Highlights one point: `guides` runs lines from it to both axes, and `arrows` draws its
    // deviations from both means.
    selected?: number;
    onSelect?: (index: number) => void;
    guides?: boolean;
    arrows?: boolean;
    // The line the data was drawn around. With `onDraw`, two clicks on the plot pick two points
    // and draw a new line through them; the data follows.
    line?: DrawnLine;
    onDraw?: (line: DrawnLine) => void;
    // Gives both axes the same pixel scale, so equal deviations draw as squares.
    square?: boolean;
    // A smaller plot for the pinned data strip.
    compact?: boolean;
    // With `onMove`, each point can be dragged up and down, except the `locked` ones,
    // which are drawn faded inside a dashed outline.
    onMove?: (index: number, y: number) => void;
    locked?: number[];
    description: string;
}

// Pairs of measures on the same critters as a scatter plot, with optional
// overlays that build up covariance one idea at a time. Points glide to new
// positions when the data changes.
export function PairPlot(props: Props) {
    const { xAxis, yAxis, pairs, selected, onSelect, line, onDraw, description } = props;
    const { means = false, quadrants = false, rectangles = false, guides = false, arrows = false } = props;
    const { numbered = false, note, fit = false, fitLabel } = props;
    const { square = false, compact = false, onMove, locked = [] } = props;
    const [dragging, setDragging] = useState<number | null>(null);
    // The first of the two picked points, and the line previewed through it and the pointer.
    const [anchor, setAnchor] = useState<{ u: number; v: number } | null>(null);
    const [draft, setDraft] = useState<DrawnLine | null>(null);
    const clip = `clip${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const [ref, width] = useWidth<HTMLDivElement>();

    const margin = compact
        ? { left: 40, right: 12, top: 10, bottom: 30 }
        : { left: 64, right: 20, top: 24, bottom: 48 };
    let height = compact ? 150 : Math.min(480, Math.max(300, Math.round(width * 0.62)));
    if (square) {
        // The plot area is a square as wide as the room allows, up to 420 pixels.
        const side = Math.min(420, width - margin.left - margin.right);
        height = side + margin.top + margin.bottom;
        margin.right = width - margin.left - side;
    }
    const f = frame(width, height, xAxis.domain, yAxis.domain, margin);
    const n = pairs.length;
    const mx = pairs.reduce((sum, pair) => sum + pair.x, 0) / n;
    const my = pairs.reduce((sum, pair) => sum + pair.y, 0) / n;
    // Critters shrink as the data grows, and in the small plot of the data strip.
    const size = compact ? 0.3 : n <= 10 ? 0.6 : n <= 25 ? 0.5 : 0.42;
    // The least-squares line: slope Cov(x, y) / Var(x), through the centroid.
    const sxx = pairs.reduce((sum, pair) => sum + (pair.x - mx) ** 2, 0);
    const sxy = pairs.reduce((sum, pair) => sum + (pair.x - mx) * (pair.y - my), 0);
    const slope = sxx > 0 ? sxy / sxx : 0;
    const fitAt = (x: number) => my + slope * (x - mx);
    const tick = (critter: CritterInfo) => (value: number) =>
        fixed(value, Number.isInteger(value) ? 0 : critter.digits);
    const [x0, x1] = xAxis.domain;
    const [y0, y1] = yAxis.domain;
    // The fit label sits just past the end of the line, below it when the line
    // rises and above it when it falls, clear of the line across its width.
    const labelStart = x0 + ((f.right - 70 - f.left) / (f.right - f.left)) * (x1 - x0);
    const fitLabelY = Math.min(
        f.bottom - 10,
        Math.max(f.top + 24, slope >= 0 ? f.y(fitAt(labelStart)) + 18 : f.y(fitAt(labelStart)) - 8),
    );
    const atX = (u: number) => f.x(x0 + u * (x1 - x0));
    const atY = (v: number) => f.y(y0 + v * (y1 - y0));
    const shown = draft ?? line;
    const focus = selected !== undefined ? pairs[selected] : undefined;

    // A pointer position as fractions of the plot: 0 to 1 across and up.
    const fractionAt = (event: PointerEvent<SVGRectElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();

        return {
            u: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
            v: Math.min(1, Math.max(0, 1 - (event.clientY - bounds.top) / bounds.height)),
        };
    };

    // Labels are collected as the figure is built and drawn last, moved apart
    // so none overlaps another. Ones added first (counts, means) hold their
    // place; ones added later (a chosen point's values) step aside.
    const labels: (Placed & { tone: string })[] = [];
    const label = (text: string, x: number, y: number, anchor: Anchor, tone: string) => {
        labels.push({ text, x, y, anchor, tone });
        return null;
    };
    const drawLabels = () =>
        dodge(labels, { top: f.top, bottom: f.bottom }).map((placed) => (
            <text
                key={`${placed.text}-${placed.x}`}
                x={placed.x}
                y={placed.y}
                textAnchor={placed.anchor}
                paintOrder="stroke"
                strokeWidth={4}
                strokeLinejoin="round"
                className={`${placed.tone} pointer-events-none stroke-card font-mono text-[11px] font-semibold`}
            >
                {placed.text}
            </text>
        ));
    const agree = (pair: Pair) => (pair.x - mx) * (pair.y - my) >= 0;
    const count = (positive: boolean) => pairs.filter((pair) => agree(pair) === positive).length;

    return (
        <figure ref={ref}>
            <svg
                width={width}
                height={height}
                className="overflow-visible select-none"
                role={onMove ? 'group' : 'img'}
                aria-label={description}
            >
                <Axes
                    frame={f}
                    xTicks={niceTicks(xAxis.domain)}
                    yTicks={niceTicks(yAxis.domain)}
                    xLabel={compact ? '' : `${xAxis.measure} (${xAxis.unit})`}
                    yLabel={compact ? '' : `${yAxis.measure} (${yAxis.unit})`}
                    formatX={tick(xAxis)}
                    formatY={tick(yAxis)}
                />

                {quadrants && (
                    <g aria-hidden="true">
                        <rect
                            x={f.x(mx)}
                            y={f.top}
                            width={f.right - f.x(mx)}
                            height={f.y(my) - f.top}
                            className="fill-series-1 opacity-10"
                        />
                        <rect
                            x={f.left}
                            y={f.y(my)}
                            width={f.x(mx) - f.left}
                            height={f.bottom - f.y(my)}
                            className="fill-series-1 opacity-10"
                        />
                        <rect
                            x={f.left}
                            y={f.top}
                            width={f.x(mx) - f.left}
                            height={f.y(my) - f.top}
                            className="fill-red opacity-10"
                        />
                        <rect
                            x={f.x(mx)}
                            y={f.y(my)}
                            width={f.right - f.x(mx)}
                            height={f.bottom - f.y(my)}
                            className="fill-red opacity-10"
                        />
                        {label(`agree: ${count(true)}`, f.right - 6, f.top + 16, 'end', 'fill-series-1')}
                        {label(`disagree: ${count(false)}`, f.left + 8, f.top + 16, 'start', 'fill-red')}
                    </g>
                )}

                {rectangles &&
                    pairs.map((pair, i) => (
                        <rect
                            key={`r${i}`}
                            x={Math.min(f.x(pair.x), f.x(mx))}
                            y={Math.min(f.y(pair.y), f.y(my))}
                            width={Math.abs(f.x(pair.x) - f.x(mx))}
                            height={Math.abs(f.y(pair.y) - f.y(my))}
                            className={`${agree(pair) ? 'fill-series-1 stroke-series-1' : 'fill-red stroke-red'} ${i === selected ? 'opacity-50' : 'opacity-15'} transition-all duration-500 motion-reduce:transition-none`}
                            strokeWidth={i === selected ? 2 : 1}
                        />
                    ))}

                {means && (
                    <g aria-hidden="true">
                        <Sketch
                            drawable={sketch.line(f.x(mx), f.top, f.x(mx), f.bottom, {
                                strokeWidth: 1.8,
                                roughness: 0.4,
                                disableMultiStroke: true,
                            })}
                            stroke="series-3"
                            dashed
                        />
                        <Sketch
                            drawable={sketch.line(f.left, f.y(my), f.right, f.y(my), {
                                strokeWidth: 1.8,
                                roughness: 0.4,
                                disableMultiStroke: true,
                            })}
                            stroke="series-3"
                            dashed
                        />
                        {label(
                            `mean = ${fixed(mx, xAxis.digits + 1)}`,
                            f.x(mx) + 6,
                            f.bottom - 8,
                            'start',
                            'fill-series-3',
                        )}
                        {label(
                            `mean = ${fixed(my, yAxis.digits + 1)}`,
                            f.right - 4,
                            f.y(my) - 6,
                            'end',
                            'fill-series-3',
                        )}
                    </g>
                )}

                {note && (
                    <text
                        x={f.left + 14}
                        y={f.top + 30}
                        paintOrder="stroke"
                        strokeWidth={5}
                        strokeLinejoin="round"
                        className="fill-series-2 stroke-card text-[26px] font-bold"
                    >
                        {note}
                    </text>
                )}

                {fit && (
                    <g aria-hidden="true">
                        <g clipPath={`url(#${clip})`}>
                            <Sketch
                                drawable={sketch.line(f.x(x0), f.y(fitAt(x0)), f.x(x1), f.y(fitAt(x1)), {
                                    strokeWidth: 2.4,
                                    roughness: 0.5,
                                })}
                                stroke="ink"
                            />
                        </g>
                        {fitLabel && label(fitLabel, f.right - 6, fitLabelY, 'end', 'fill-ink')}
                    </g>
                )}

                {numbered && (
                    <g aria-hidden="true" className="fill-ink-3 font-mono text-[15px] font-bold">
                        <text x={f.right - 10} y={f.top + 20} textAnchor="end">
                            I
                        </text>
                        <text x={f.left + 10} y={f.top + 20}>
                            II
                        </text>
                        <text x={f.left + 10} y={f.bottom - 10}>
                            III
                        </text>
                        <text x={f.right - 10} y={f.bottom - 10} textAnchor="end">
                            IV
                        </text>
                    </g>
                )}

                {focus && guides && (
                    <g aria-hidden="true">
                        <Sketch
                            drawable={sketch.line(f.x(focus.x), f.y(focus.y), f.x(focus.x), f.bottom, {
                                strokeWidth: 1.2,
                                roughness: 0.3,
                            })}
                            stroke="ink-3"
                            dash="3 4"
                        />
                        <Sketch
                            drawable={sketch.line(f.left, f.y(focus.y), f.x(focus.x), f.y(focus.y), {
                                strokeWidth: 1.2,
                                roughness: 0.3,
                            })}
                            stroke="ink-3"
                            dash="3 4"
                        />
                        {label(fixed(focus.x, xAxis.digits), f.x(focus.x), f.bottom - 6, 'middle', 'fill-ink')}
                        {label(fixed(focus.y, yAxis.digits), f.left + 6, f.y(focus.y) - 5, 'start', 'fill-ink')}
                    </g>
                )}

                {focus && arrows && (
                    <g aria-hidden="true">
                        <Arrow
                            from={[f.x(mx), f.y(focus.y)]}
                            to={[f.x(focus.x), f.y(focus.y)]}
                            tone={focus.x >= mx ? 'series-1' : 'red'}
                        />
                        <Arrow
                            from={[f.x(focus.x), f.y(my)]}
                            to={[f.x(focus.x), f.y(focus.y)]}
                            tone={focus.y >= my ? 'series-1' : 'red'}
                        />
                        {label(
                            signed(focus.x - mx, xAxis.digits + 1),
                            (f.x(mx) + f.x(focus.x)) / 2,
                            f.y(focus.y) + (focus.y >= my ? 16 : -8),
                            'middle',
                            focus.x >= mx ? 'fill-series-1' : 'fill-red',
                        )}
                        {label(
                            signed(focus.y - my, yAxis.digits + 1),
                            f.x(focus.x) + (focus.x >= mx ? 8 : -8),
                            (f.y(my) + f.y(focus.y)) / 2 + 4,
                            focus.x >= mx ? 'start' : 'end',
                            focus.y >= my ? 'fill-series-1' : 'fill-red',
                        )}
                    </g>
                )}

                <clipPath id={clip}>
                    <rect
                        x={f.left}
                        y={f.top}
                        width={Math.max(0, f.right - f.left)}
                        height={Math.max(0, f.bottom - f.top)}
                    />
                </clipPath>
                {shown && (
                    <g clipPath={`url(#${clip})`} className={draft ? undefined : 'opacity-60'}>
                        <Sketch
                            drawable={sketch.line(atX(0), atY(lineAt(shown, 0)), atX(1), atY(lineAt(shown, 1)), {
                                strokeWidth: draft ? 2.6 : 2,
                                roughness: 0.5,
                            })}
                            stroke="series-2"
                        />
                    </g>
                )}

                {anchor && (
                    <circle
                        cx={atX(anchor.u)}
                        cy={atY(anchor.v)}
                        r={6}
                        className="pointer-events-none fill-series-2 stroke-card"
                        strokeWidth={2}
                    />
                )}

                {pairs.map((pair, i) => {
                    const isSelected = i === selected || i === dragging;
                    const isLocked = locked.includes(i);
                    const faded = isLocked || (selected !== undefined && !isSelected && (guides || arrows));
                    const move = isLocked ? undefined : onMove;
                    const [lo, hi] = yAxis.domain;
                    const valueAt = (event: PointerEvent<SVGGElement>) => {
                        const bounds = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
                        const fraction = (f.bottom - (event.clientY - bounds.top)) / (f.bottom - f.top);

                        return Math.min(hi, Math.max(lo, lo + fraction * (hi - lo)));
                    };

                    return (
                        <g
                            key={i}
                            onClick={onSelect && (() => onSelect(i))}
                            role={move ? 'slider' : undefined}
                            tabIndex={move ? 0 : undefined}
                            aria-label={move ? `${xAxis.one} ${i + 1}` : undefined}
                            aria-valuenow={move ? pair.y : undefined}
                            aria-valuetext={move ? `${fixed(pair.y, yAxis.digits)} ${yAxis.unit}` : undefined}
                            onPointerDown={
                                move &&
                                ((event) => {
                                    event.currentTarget.setPointerCapture(event.pointerId);
                                    setDragging(i);
                                })
                            }
                            onPointerMove={
                                move &&
                                ((event) => {
                                    if (event.currentTarget.hasPointerCapture(event.pointerId)) move(i, valueAt(event));
                                })
                            }
                            onPointerUp={() => setDragging(null)}
                            onPointerCancel={() => setDragging(null)}
                            onKeyDown={
                                move &&
                                ((event) => {
                                    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
                                    if (step === undefined) return;
                                    event.preventDefault();
                                    move(i, Math.min(hi, Math.max(lo, pair.y + step * yAxis.step)));
                                })
                            }
                            className={`outline-none ${onSelect ? 'cursor-pointer' : ''} ${move ? 'cursor-ns-resize touch-none focus-visible:[&>rect]:stroke-focus' : ''} ${faded ? 'opacity-40' : ''} ${onMove ? '' : 'transition-transform duration-500 ease-out motion-reduce:transition-none'}`}
                            style={{ transform: `translate(${f.x(pair.x)}px, ${f.y(pair.y)}px)` }}
                        >
                            {(isLocked || move) && (
                                <rect
                                    x={-17 * size - 4}
                                    y={-19 * size - 4}
                                    width={34 * size + 8}
                                    height={38 * size + 8}
                                    rx={6}
                                    strokeDasharray={isLocked ? '4 3' : undefined}
                                    className={`fill-transparent stroke-2 ${isLocked ? 'stroke-ink-3' : 'stroke-transparent'}`}
                                />
                            )}
                            <g transform={`translate(0 ${15 * size}) scale(${isSelected ? size * 1.25 : size})`}>
                                <Critter id={xAxis.id} />
                            </g>
                        </g>
                    );
                })}

                {/* Last, so every label above has been collected. */}
                <g aria-hidden="true">{drawLabels()}</g>

                {onDraw && (
                    <rect
                        x={f.left}
                        y={f.top}
                        width={Math.max(0, f.right - f.left)}
                        height={Math.max(0, f.bottom - f.top)}
                        className="cursor-crosshair touch-none fill-transparent"
                        onPointerDown={(event) => {
                            const point = fractionAt(event);
                            if (!anchor) {
                                setAnchor(point);
                                return;
                            }
                            const next = lineThrough(anchor, point);
                            if (!next) return;
                            onDraw(next);
                            setAnchor(null);
                            setDraft(null);
                        }}
                        onPointerMove={(event) => {
                            if (anchor) setDraft(lineThrough(anchor, fractionAt(event)));
                        }}
                        onPointerLeave={() => setDraft(null)}
                    />
                )}
            </svg>
            {onDraw && line && (
                <div className="sr-only">
                    <label>
                        Line height at the left edge (percent of range)
                        <input
                            type="range"
                            min={-50}
                            max={150}
                            value={Math.round(line.left * 100)}
                            onChange={(event) => onDraw({ ...line, left: Number(event.target.value) / 100 })}
                        />
                    </label>
                    <label>
                        Line height at the right edge (percent of range)
                        <input
                            type="range"
                            min={-50}
                            max={150}
                            value={Math.round(line.right * 100)}
                            onChange={(event) => onDraw({ ...line, right: Number(event.target.value) / 100 })}
                        />
                    </label>
                </div>
            )}
        </figure>
    );
}

const signed = (value: number, places: number) => (value > 0 ? `+${fixed(value, places)}` : fixed(value, places));

// A sketched arrow from one point to another, in pixels.
function Arrow({ from, to, tone }: { from: [number, number]; to: [number, number]; tone: string }) {
    const [x1, y1] = from;
    const [x2, y2] = to;
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 4) return null;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    const head = Math.min(8, length / 2);

    return (
        <>
            <Sketch drawable={sketch.line(x1, y1, x2, y2, { strokeWidth: 2.2, roughness: 0.4 })} stroke={tone} />
            <Sketch
                drawable={sketch.path(
                    [
                        [x2 - ux * head - uy * head * 0.6, y2 - uy * head + ux * head * 0.6],
                        [x2, y2],
                        [x2 - ux * head + uy * head * 0.6, y2 - uy * head - ux * head * 0.6],
                    ],
                    { strokeWidth: 2.2, roughness: 0.4 },
                )}
                stroke={tone}
            />
        </>
    );
}
