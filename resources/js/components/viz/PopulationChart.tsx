import { type KeyboardEvent, type PointerEvent, useId, useRef, useState } from 'react';

import type { Moments } from '@/lib/examples';
import { MIN_HEIGHT, type Population, cleanHeight } from '@/lib/populations';

import { fitTicks, pileScale, tickValues } from './DotPile';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    population: Population;
    // Bar heights from 0 to 1, one per bin.
    heights: number[];
    // Marks the population's mean and lists its mean, SD, and skewness.
    moments?: Moments;
    // List the moments under the chart, not only the mean line.
    stats?: boolean;
    // Makes the chart drawable: a drag or the arrow keys change the bar heights.
    onChange?: (heights: number[]) => void;
    // One sample's values, drawn as dots, with its average marked.
    sample?: { values: ArrayLike<number>; average: number };
    // Line the x axis up with a dot pile of this size and spread drawn at the same width.
    align?: { total: number; sd: number };
    height?: number;
    description: string;
}

const MARGIN = { top: 32, right: 12, bottom: 34, left: 12 };
// A step of the arrow keys, and of Page Up and Page Down.
const KEY_STEP = 0.05;
const PAGE_STEP = 0.25;
// Past this many values a sample's dots are plain circles, which draw faster than sketched ones.
const MAX_SKETCHED_DOTS = 60;

// A plain left-to-right scale over the population's range, shared with figures stacked under the chart.
export function populationScale(population: Population, width: number) {
    const span = width - MARGIN.left - MARGIN.right;

    return (value: number) => MARGIN.left + ((value - population.lo) / (population.hi - population.lo)) * span;
}

// A population as a histogram with a sketched outline. With `onChange` the
// reader reshapes it: a click or drag sets the bars under the pointer, and the
// arrow keys do the same one bin at a time.
export function PopulationChart(props: Props) {
    const { population, heights, moments, stats = false, onChange, sample, align, height = 240, description } = props;
    const [ref, width] = useWidth<HTMLDivElement>();
    const hint = useId();
    const [cursor, setCursor] = useState(() => Math.floor(heights.length / 2));
    const [focused, setFocused] = useState(false);
    const last = useRef<{ bin: number; height: number }>(undefined);

    const { lo, hi, format } = population;
    const bins = heights.length;
    const binWidth = (hi - lo) / bins;
    const x = align ? pileScale([lo, hi], width, align.total, align.sd).x : populationScale(population, width);
    const base = height - MARGIN.bottom;
    const plotHeight = base - MARGIN.top;
    const y = (h: number) => base - h * plotHeight;
    const left = x(lo);
    const right = x(hi);
    const selected = Math.min(cursor, bins - 1);

    // The outline runs along the bar tops, dropping to the axis at both ends.
    const outline: [number, number][] = [[left, base]];
    heights.forEach((h, bin) => {
        outline.push([x(lo + bin * binWidth), y(h)], [x(lo + (bin + 1) * binWidth), y(h)]);
    });
    outline.push([right, base]);

    const total = heights.reduce((sum, h) => sum + h, 0);
    const share = (bin: number) => (total > 0 ? (100 * heights[bin]) / total : 0);
    const rangeOf = (bin: number) =>
        `${format(lo + bin * binWidth, population.digits)} to ${format(lo + (bin + 1) * binWidth, population.digits)}`;

    // Never leaves the population empty: the bin being changed keeps a sliver.
    const commit = (next: number[], bin: number) => {
        if (!next.some((h) => h > 0)) next[bin] = KEY_STEP;
        onChange?.(next);
    };

    const pointAt = (event: PointerEvent<HTMLDivElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const bin = Math.min(bins - 1, Math.max(0, Math.floor(((event.clientX - bounds.left) / bounds.width) * bins)));

        return { bin, height: cleanHeight(Math.max(0, 1 - (event.clientY - bounds.top) / bounds.height)) };
    };

    // A fast drag skips bins between two pointer events, so the bins in between are filled along a straight line.
    const drawTo = (point: { bin: number; height: number }) => {
        const from = last.current ?? point;
        const next = [...heights];
        const steps = Math.abs(point.bin - from.bin);
        for (let i = 0; i <= steps; i++) {
            const t = steps === 0 ? 1 : i / steps;
            const bin = Math.round(from.bin + (point.bin - from.bin) * t);
            next[bin] = cleanHeight(from.height + (point.height - from.height) * t);
        }
        last.current = point;
        setCursor(point.bin);
        commit(next, point.bin);
    };

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        last.current = undefined;
        drawTo(pointAt(event));
    };

    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) drawTo(pointAt(event));
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const set = (h: number) => {
            const next = [...heights];
            next[selected] = cleanHeight(h < MIN_HEIGHT ? 0 : h);
            commit(next, selected);
        };
        const keys: Record<string, () => void> = {
            ArrowLeft: () => setCursor(Math.max(0, selected - 1)),
            ArrowRight: () => setCursor(Math.min(bins - 1, selected + 1)),
            Home: () => setCursor(0),
            End: () => setCursor(bins - 1),
            ArrowUp: () => set(heights[selected] + KEY_STEP),
            ArrowDown: () => set(heights[selected] - KEY_STEP),
            PageUp: () => set(heights[selected] + PAGE_STEP),
            PageDown: () => set(heights[selected] - PAGE_STEP),
            Delete: () => set(0),
            Backspace: () => set(0),
        };
        const action = keys[event.key];
        if (!action) return;
        event.preventDefault();
        action();
    };

    const allTicks = tickValues([lo, hi]);
    const tickPlaces = allTicks.some((tick) => !Number.isInteger(tick)) ? 1 : 0;
    const ticks = fitTicks(allTicks, (tick) => format(tick, tickPlaces), right - left);
    const dots = sample ? stackDots(Array.from(sample.values, x), sample.values.length > 30 ? 3.5 : 5, base) : [];
    const sketched = dots.length <= MAX_SKETCHED_DOTS;

    return (
        <figure className="flex flex-col gap-3">
            <div ref={ref} className="relative" style={{ height }}>
                <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={description}>
                    <path
                        d={`M${outline.map(([px, py]) => `${px},${py}`).join('L')}Z`}
                        className="fill-series-1 opacity-20"
                    />
                    <Sketch drawable={sketch.path(outline, { strokeWidth: 1.8, roughness: 0.5 })} stroke="series-1" />
                    <Sketch
                        drawable={sketch.line(MARGIN.left, base + 3, width - MARGIN.right, base + 3, {
                            strokeWidth: 1.6,
                        })}
                    />
                    {ticks.map((tick) => (
                        <g key={tick}>
                            <Sketch
                                drawable={sketch.line(x(tick), base + 3, x(tick), base + 9, { strokeWidth: 1.2 })}
                            />
                            <text
                                x={x(tick)}
                                y={base + 25}
                                textAnchor={tick === lo ? 'start' : tick === hi ? 'end' : 'middle'}
                                className="fill-ink-2 font-mono text-[11px]"
                            >
                                {format(tick, tickPlaces)}
                            </text>
                        </g>
                    ))}
                    {onChange && focused && (
                        <rect
                            x={x(lo + selected * binWidth)}
                            y={MARGIN.top}
                            width={Math.max(2, x(lo + (selected + 1) * binWidth) - x(lo + selected * binWidth))}
                            height={plotHeight}
                            className="fill-focus/15 stroke-focus"
                            strokeWidth={1.5}
                        />
                    )}
                    {dots.map((dot, i) =>
                        sketched ? (
                            <Sketch
                                key={i}
                                drawable={sketch.circle(dot.x, dot.y, dot.r * 2, {
                                    fill: 'fill',
                                    fillStyle: 'solid',
                                    strokeWidth: 1.2,
                                    roughness: 0.5,
                                })}
                                fill="series-2"
                            />
                        ) : (
                            <circle key={i} cx={dot.x} cy={dot.y} r={dot.r} className="fill-series-2 stroke-ink" />
                        ),
                    )}
                    {moments && (
                        <Marker
                            at={x(moments.mean)}
                            row={0}
                            tone="gold"
                            label={`population mean ${format(moments.mean, population.digits)}`}
                            width={width}
                            base={base}
                        />
                    )}
                    {sample && (
                        <Marker
                            at={x(sample.average)}
                            row={1}
                            tone="ink"
                            label={`sample average ${format(sample.average, population.digits)}`}
                            width={width}
                            base={base}
                        />
                    )}
                </svg>
                {onChange && (
                    <div
                        role="slider"
                        tabIndex={0}
                        aria-label="Population shape"
                        aria-describedby={hint}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(heights[selected] * 100)}
                        aria-valuetext={`${rangeOf(selected)}: ${share(selected).toFixed(1)}% of the population`}
                        className="absolute cursor-crosshair touch-none rounded-sm"
                        style={{ left, width: right - left, top: MARGIN.top, height: plotHeight }}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onKeyDown={onKeyDown}
                        onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
                        onBlur={() => setFocused(false)}
                    />
                )}
                {onChange && (
                    <span id={hint} className="sr-only">
                        Left and right arrows choose a range of values. Up and down arrows change the share of the
                        population in that range.
                    </span>
                )}
            </div>
            {stats && moments && (
                <dl className="flex w-fit flex-wrap gap-x-5 gap-y-1 rounded-xl border-2 border-ink bg-card px-3 py-1.5 font-mono text-xs text-ink-2 tabular-nums shadow-[2px_2px_0_var(--color-ink)]">
                    {[
                        ['mean', format(moments.mean, population.digits)],
                        ['SD', format(moments.sd, population.digits)],
                        ['skewness', moments.skewness.toFixed(2).replace('-', '−')],
                    ].map(([label, value]) => (
                        <div key={label} className="flex gap-2">
                            <dt>{label}</dt>
                            <dd className="text-ink">{value}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </figure>
    );
}

interface MarkerProps {
    at: number;
    // Labels on different rows do not overlap when their lines are close.
    row: number;
    tone: 'gold' | 'ink';
    label: string;
    width: number;
    base: number;
}

function Marker({ at, row, tone, label, width, base }: MarkerProps) {
    // The label goes to the right of its line unless it would run off the chart.
    const flip = at + 6 + label.length * 7.3 > width;

    return (
        <g>
            <Sketch
                drawable={sketch.line(at, 6 + row * 14, at, base + 3, { strokeWidth: 2, strokeLineDash: [6, 5] })}
                stroke={tone}
            />
            <text
                x={at + (flip ? -6 : 6)}
                y={12 + row * 14}
                textAnchor={flip ? 'end' : 'start'}
                className={`${tone === 'gold' ? 'fill-gold' : 'fill-ink'} font-mono text-[12px]`}
            >
                {label}
            </text>
        </g>
    );
}

// Sits each dot on the axis, or on top of the dots it would overlap.
function stackDots(xs: number[], r: number, base: number): { x: number; y: number; r: number }[] {
    const placed: { x: number; level: number }[] = [];

    return xs.map((px) => {
        let level = 0;
        while (placed.some((dot) => dot.level === level && Math.abs(dot.x - px) < 2 * r)) level++;
        placed.push({ x: px, level });

        return { x: px, y: Math.max(r, base - r - 1 - level * 2 * r), r };
    });
}
