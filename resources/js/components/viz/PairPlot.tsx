import { type PointerEvent, useId, useRef } from 'react';

import { lineAt, lineThrough } from '@/lib/covariance';
import { type Critter as CritterInfo, fixed } from '@/lib/spread';

import { Axes, frame } from './chart';
import { Critter } from './Critters';
import { niceTicks } from './CritterLine';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    // The critter drawn at each point, and the measures on each axis.
    xAxis: CritterInfo;
    yAxis: CritterInfo;
    pairs: { x: number; y: number }[];
    // Marks both means and the four quadrants they make.
    means?: boolean;
    // Draws each point's rectangle of deviations, shaded by the sign of their product.
    rectangles?: boolean;
    selected?: number;
    onSelect?: (index: number) => void;
    // A line the data was drawn around, as its height (0 to 1) at each edge.
    line?: { left: number; right: number };
    // Makes the line drawable: press and drag across the plot to set it.
    onDraw?: (line: { left: number; right: number }) => void;
    description: string;
}

// Past this many pairs, points are drawn as dots instead of critters.
const PICTURED = 25;

// Pairs of measures on the same critters as a scatter plot. With `means`, the
// two means split it into quadrants; with `rectangles`, each point's deviations
// from the two means form a rectangle, blue where their product is positive and
// red where it is negative.
export function PairPlot(props: Props) {
    const {
        xAxis,
        yAxis,
        pairs,
        means = false,
        rectangles = false,
        selected,
        onSelect,
        line,
        onDraw,
        description,
    } = props;
    const start = useRef<{ u: number; v: number } | null>(null);
    const clip = `clip${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const [ref, width] = useWidth<HTMLDivElement>();
    const height = Math.min(480, Math.max(300, Math.round(width * 0.62)));
    const f = frame(width, height, xAxis.domain, yAxis.domain, { left: 64, right: 20, top: 24, bottom: 48 });
    const n = pairs.length;
    const mx = pairs.reduce((sum, pair) => sum + pair.x, 0) / n;
    const my = pairs.reduce((sum, pair) => sum + pair.y, 0) / n;
    const pictured = n <= PICTURED;
    const tick = (critter: CritterInfo) => (value: number) =>
        fixed(value, Number.isInteger(value) ? 0 : critter.digits);
    // A pointer position as fractions of the plot: 0 to 1 across and up.
    const fractionAt = (event: PointerEvent<SVGRectElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();

        return {
            u: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
            v: Math.min(1, Math.max(0, 1 - (event.clientY - bounds.top) / bounds.height)),
        };
    };
    const [x0, x1] = xAxis.domain;
    const [y0, y1] = yAxis.domain;
    const atX = (u: number) => f.x(x0 + u * (x1 - x0));
    const atY = (v: number) => f.y(y0 + v * (y1 - y0));
    const quadrant = (sign: string, x: number, y: number) => (
        <text
            x={x}
            y={y}
            textAnchor="middle"
            className={`font-mono text-[20px] font-bold opacity-40 ${sign === '+' ? 'fill-series-1' : 'fill-red'}`}
        >
            {sign}
        </text>
    );

    return (
        <figure ref={ref}>
            <svg
                width={width}
                height={height}
                className="overflow-visible select-none"
                role="img"
                aria-label={description}
            >
                <Axes
                    frame={f}
                    xTicks={niceTicks(xAxis.domain)}
                    yTicks={niceTicks(yAxis.domain)}
                    xLabel={`${xAxis.measure} (${xAxis.unit})`}
                    yLabel={`${yAxis.measure} (${yAxis.unit})`}
                    formatX={tick(xAxis)}
                    formatY={tick(yAxis)}
                />

                {means && (
                    <g aria-hidden="true">
                        {quadrant('+', (f.x(mx) + f.right) / 2, (f.top + f.y(my)) / 2)}
                        {quadrant('+', (f.left + f.x(mx)) / 2, (f.y(my) + f.bottom) / 2)}
                        {quadrant('−', (f.left + f.x(mx)) / 2, (f.top + f.y(my)) / 2)}
                        {quadrant('−', (f.x(mx) + f.right) / 2, (f.y(my) + f.bottom) / 2)}
                    </g>
                )}

                {rectangles &&
                    pairs.map((pair, i) => {
                        const positive = (pair.x - mx) * (pair.y - my) >= 0;
                        const isSelected = i === selected;

                        return (
                            <rect
                                key={`r${i}`}
                                x={Math.min(f.x(pair.x), f.x(mx))}
                                y={Math.min(f.y(pair.y), f.y(my))}
                                width={Math.abs(f.x(pair.x) - f.x(mx))}
                                height={Math.abs(f.y(pair.y) - f.y(my))}
                                className={`${positive ? 'fill-series-1 stroke-series-1' : 'fill-red stroke-red'} ${isSelected ? 'opacity-50' : 'opacity-15'}`}
                                strokeWidth={isSelected ? 2 : 1}
                            />
                        );
                    })}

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
                        <text
                            x={f.x(mx) + 6}
                            y={f.top + 12}
                            paintOrder="stroke"
                            strokeWidth={4}
                            strokeLinejoin="round"
                            className="fill-series-3 stroke-card text-[12px] font-semibold"
                        >
                            mean = {fixed(mx, xAxis.digits + 1)}
                        </text>
                        <text
                            x={f.right}
                            y={f.y(my) - 6}
                            textAnchor="end"
                            paintOrder="stroke"
                            strokeWidth={4}
                            strokeLinejoin="round"
                            className="fill-series-3 stroke-card text-[12px] font-semibold"
                        >
                            mean = {fixed(my, yAxis.digits + 1)}
                        </text>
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
                {line && (
                    <g clipPath={`url(#${clip})`}>
                        <Sketch
                            drawable={sketch.line(atX(0), atY(lineAt(line, 0)), atX(1), atY(lineAt(line, 1)), {
                                strokeWidth: 2.2,
                                roughness: 0.5,
                            })}
                            stroke="series-2"
                        />
                    </g>
                )}

                {pairs.map((pair, i) => {
                    const isSelected = i === selected;
                    const x = f.x(pair.x);
                    const y = f.y(pair.y);

                    return (
                        <g
                            key={i}
                            onClick={onSelect && (() => onSelect(i))}
                            className={onSelect ? 'cursor-pointer' : undefined}
                        >
                            {pictured ? (
                                <g transform={`translate(${x} ${y + 9}) scale(${isSelected ? 0.75 : 0.6})`}>
                                    <Critter id={xAxis.id} />
                                </g>
                            ) : (
                                <circle cx={x} cy={y} r={isSelected ? 5 : 3.5} className="fill-ink stroke-card" />
                            )}
                        </g>
                    );
                })}
                {onDraw && (
                    <rect
                        x={f.left}
                        y={f.top}
                        width={Math.max(0, f.right - f.left)}
                        height={Math.max(0, f.bottom - f.top)}
                        className="cursor-crosshair touch-none fill-transparent"
                        onPointerDown={(event) => {
                            event.currentTarget.setPointerCapture(event.pointerId);
                            start.current = fractionAt(event);
                        }}
                        onPointerMove={(event) => {
                            if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
                            const next = lineThrough(start.current, fractionAt(event));
                            if (next) onDraw(next);
                        }}
                        onPointerUp={() => (start.current = null)}
                    />
                )}
            </svg>
            {onDraw && line && (
                <div className="sr-only">
                    <label>
                        Line height at the left edge, in percent of the range
                        <input
                            type="range"
                            min={-50}
                            max={150}
                            value={Math.round(line.left * 100)}
                            onChange={(event) => onDraw({ ...line, left: Number(event.target.value) / 100 })}
                        />
                    </label>
                    <label>
                        Line height at the right edge, in percent of the range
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
