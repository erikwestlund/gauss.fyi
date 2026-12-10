import { type PointerEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { type Moments, binCounts, binOf } from '@/lib/examples';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    // Draws without the center: `received` have been computed, and the first `shown` are drawn.
    values: Float64Array;
    received: number;
    shown: number;
    // How many draws the run will have, which sets the dot size up front.
    total: number;
    center: number;
    domain: [number, number];
    // The normal curve's density at `curve.xs` (absolute units).
    curve: { xs: Float64Array; density: Float64Array; mean: number; sd: number };
    unit: string;
    digits: number;
    // Formats a value with its unit, for units that are not a plain suffix (such as dollars).
    format?: (value: number, places: number) => string;
    item: { one: string; many: string };
    redrawKey: string;
    description: string;
    // Vertical reference lines, such as a true value or an average.
    markers?: Marker[];
    // Mean and SD of the draws shown, set beside the normal curve's, in a corner panel.
    summary?: { sample: Moments | undefined; curve: Moments };
    // Hide the legend, e.g. when the surrounding text already explains the figure.
    plain?: boolean;
}

export interface Marker {
    value: number;
    label: string;
    tone: 'ink' | 'gold';
}

const HEIGHT = 300;
// Past this many draws the pile is drawn as solid columns, one rectangle per bin.
const MAX_DOTS = 30_000;
const MARGIN = { top: 28, right: 12, bottom: 34, left: 12 };

// A pile of dots, one per draw, stacked in bins on Canvas. A sketched axis
// and the normal curve are drawn over it in SVG, under a legend that names each mark.
export function DotPile(props: Props) {
    const { values, received, shown, total, center, domain, curve, unit, digits, item, redrawKey, description } = props;
    const { markers = [], plain = false, summary } = props;
    const [ref, width] = useWidth<HTMLDivElement>();
    const canvas = useRef<HTMLCanvasElement>(null);
    const [hoverBin, setHoverBin] = useState<number>();

    const base = HEIGHT - MARGIN.bottom;
    const { plotWidth, binWidth, bins, binPx, x } = pileScale(domain, width, total, curve.sd);

    // The y scale holds the tallest pile of the full run, so dots keep their size while they arrive.
    // Only the first `total` draws count, so a step that shows part of a run can size dots for that part.
    const maxCount = useMemo(() => {
        const sized = Math.min(received, total);
        const all = binCounts(values, sized, domain, binWidth, center);
        const expected = (total * binWidth) / (curve.sd * Math.sqrt(2 * Math.PI));
        return Math.max(Math.max(0, ...all) * 1.05, expected * 1.2, 10);
    }, [values, received, center, domain, binWidth, total, curve.sd]);

    const dotStep = Math.min(binPx, (base - MARGIN.top) / Math.max(1, maxCount));
    const radius = Math.min(binPx, dotStep) * 0.46;

    const binX = (bin: number) => MARGIN.left + (bin + 0.5) * binPx;
    const pileTop = (count: number) => base - dotStep * count;

    const counts = useMemo(() => {
        return binCounts(values, shown, domain, binWidth, center);
    }, [values, shown, center, domain, binWidth]);

    const latest = shown > 0 ? values[shown - 1] + center : undefined;
    const latestBin = latest === undefined ? undefined : binOf(latest, domain, binWidth);

    useLayoutEffect(() => {
        const element = canvas.current;
        const context = element?.getContext('2d');
        if (!element || !context) return;

        const ratio = window.devicePixelRatio || 1;
        element.width = Math.round(width * ratio);
        element.height = Math.round(HEIGHT * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, HEIGHT);

        const styles = getComputedStyle(element);
        const blue = styles.getPropertyValue('--color-series-1').trim();
        const orange = styles.getPropertyValue('--color-series-2').trim();
        const ink = styles.getPropertyValue('--color-ink').trim();

        context.fillStyle = blue;
        for (let bin = 0; bin < counts.length; bin++) {
            const count = counts[bin];
            if (count === 0) continue;

            if (radius >= 1.2 && shown <= MAX_DOTS) {
                for (let i = 0; i < count; i++) dot(context, binX(bin), base - dotStep * (i + 0.5), radius);
            } else {
                // Too many to draw as dots: a thin column of the same height.
                context.fillRect(binX(bin) - binPx * 0.4, pileTop(count), binPx * 0.8, dotStep * count);
            }
        }

        if (latestBin !== undefined && latestBin >= 0 && latestBin < counts.length) {
            const y = base - dotStep * (counts[latestBin] - 0.5);
            context.fillStyle = orange;
            context.strokeStyle = ink;
            context.lineWidth = 1.5;
            dot(context, binX(latestBin), y, Math.max(radius, 3.5));
            context.stroke();
        }
        // binX and pileTop depend only on the values listed here.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [counts, width, dotStep, radius, binPx, latestBin, redrawKey]);

    // The normal curve in pile units: expected dots per bin = shown · width · density.
    const curvePoints = useMemo(
        () =>
            Array.from(
                curve.xs,
                (value, i) => [x(value), base - dotStep * shown * binWidth * curve.density[i]] as [number, number],
            ),
        // x depends on width and domain, which are listed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [curve, shown, dotStep, binWidth, width, domain],
    );

    const format = (value: number, places = digits) =>
        props.format
            ? props.format(value, places)
            : unit === '″'
              ? `${value.toFixed(places)}″`
              : `${value.toFixed(places)} ${unit}`;
    const allTicks = tickValues(domain);
    const tickDigits = allTicks.some((tick) => !Number.isInteger(tick)) ? 1 : 0;
    const tickLabel = (value: number) => format(value, tickDigits);
    const ticks = fitTicks(allTicks, tickLabel, plotWidth);

    const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const bin = Math.floor((event.clientX - bounds.left) / binPx);
        setHoverBin(bin >= 0 && bin < bins ? bin : undefined);
    };

    return (
        <figure className="flex flex-col gap-1.5">
            {!plain && <Legend item={item} shown={shown} latest={latest !== undefined} />}
            <div className="relative" ref={ref} style={{ height: HEIGHT }}>
                <canvas
                    ref={canvas}
                    style={{ width, height: HEIGHT }}
                    className="absolute inset-0"
                    aria-hidden="true"
                />
                <svg
                    width={width}
                    height={HEIGHT}
                    className="absolute inset-0 overflow-visible"
                    role="img"
                    aria-label={description}
                >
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
                                textAnchor="middle"
                                className="fill-ink-2 font-mono text-[11px]"
                            >
                                {tickLabel(tick)}
                            </text>
                        </g>
                    ))}
                    {shown >= 20 && (
                        <Sketch
                            drawable={sketch.curve(curvePoints, { strokeWidth: 2.6, roughness: 0.9 })}
                            stroke="series-2"
                        />
                    )}
                    {markers.map((marker) => (
                        <g key={marker.label}>
                            <Sketch
                                drawable={sketch.line(x(marker.value), MARGIN.top - 6, x(marker.value), base + 3, {
                                    strokeWidth: 2,
                                    strokeLineDash: [6, 5],
                                })}
                                stroke={marker.tone}
                            />
                            <text
                                x={x(marker.value) + (x(marker.value) > width * 0.6 ? -6 : 6)}
                                y={MARGIN.top + (marker.tone === 'gold' ? 4 : 20)}
                                textAnchor={x(marker.value) > width * 0.6 ? 'end' : 'start'}
                                className={`${marker.tone === 'gold' ? 'fill-gold' : 'fill-ink'} font-mono text-[12px]`}
                            >
                                {marker.label}
                            </text>
                        </g>
                    ))}
                    <rect
                        x={MARGIN.left}
                        y={MARGIN.top}
                        width={Math.max(0, plotWidth)}
                        height={base - MARGIN.top}
                        fill="transparent"
                        onPointerMove={onPointerMove}
                        onPointerLeave={() => setHoverBin(undefined)}
                    />
                </svg>
                {summary && <SummaryPanel summary={summary} format={format} count={shown} item={item} />}
                {hoverBin !== undefined && (
                    <div
                        className="pointer-events-none absolute top-0 rounded-lg border-2 border-ink bg-card px-2 py-1 font-mono text-xs text-ink"
                        style={
                            binX(hoverBin) > width / 2
                                ? { right: width - binX(hoverBin) + 8 }
                                : { left: binX(hoverBin) + 8 }
                        }
                    >
                        {format(domain[0] + hoverBin * binWidth)}: {counts[hoverBin].toLocaleString()}{' '}
                        {counts[hoverBin] === 1 ? item.one : item.many}
                    </div>
                )}
            </div>
        </figure>
    );
}

// Names each mark by its own glyph, in a row above the chart: the dots, the
// normal curve once it is drawn, and the highlighted latest draw.
function Legend({ item, shown, latest }: { item: { one: string; many: string }; shown: number; latest: boolean }) {
    return (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-ink-2" aria-label="Legend">
            <li className="flex items-center gap-1.5">
                <span className="inline-block size-2 rounded-full bg-series-1" aria-hidden="true" />
                {shown > MAX_DOTS ? `stacked ${item.many}` : item.one}
            </li>
            {shown >= 20 && (
                <li className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-4 rounded-full bg-series-2" aria-hidden="true" />
                    normal curve
                </li>
            )}
            {latest && (
                <li className="flex items-center gap-1.5">
                    <span
                        className="inline-block size-2.5 rounded-full border-[1.5px] border-ink bg-series-2"
                        aria-hidden="true"
                    />
                    latest
                </li>
            )}
        </ul>
    );
}

interface SummaryProps {
    summary: { sample: Moments | undefined; curve: Moments };
    format: (value: number, places?: number) => string;
    count: number;
    item: { one: string; many: string };
}

// A small table in the corner: the draws' mean and SD next to the values expected in theory,
// which are also the normal curve's.
function SummaryPanel({ summary, format, count, item }: SummaryProps) {
    const signed = (value: number) => (value < 0 ? '−' : '') + format(Math.abs(value), 3);
    const rows: [string, (m: Moments) => string][] = [
        ['mean', (m) => signed(m.mean)],
        ['SD', (m) => format(m.sd, 3)],
    ];

    return (
        <table className="absolute top-0 right-0 rounded-xl border-2 border-ink bg-card font-mono text-[11px] text-ink-2 tabular-nums shadow-[2px_2px_0_var(--color-ink)]">
            <caption className="sr-only">
                Mean and standard deviation of the {item.many} shown compared with the values expected in theory
            </caption>
            <thead>
                <tr>
                    <th scope="col" className="px-2 pt-1.5" />
                    <th scope="col" className="px-2 pt-1.5 text-right font-normal text-series-1">
                        {count.toLocaleString()} {count === 1 ? item.one : item.many}
                    </th>
                    <th scope="col" className="px-2 pt-1.5 text-right font-normal text-series-2">
                        expected
                    </th>
                </tr>
            </thead>
            <tbody>
                {rows.map(([label, show]) => (
                    <tr key={label}>
                        <th scope="row" className="px-2 pb-1 text-left font-normal">
                            {label}
                        </th>
                        <td className="px-2 pb-1 text-right text-ink">{summary.sample ? show(summary.sample) : '–'}</td>
                        <td className="px-2 pb-1 text-right text-ink">{show(summary.curve)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

// The pile's horizontal layout for a chart `width` pixels wide. A figure drawn
// above or below the pile uses the same `x` to line up with it.
export function pileScale(domain: [number, number], width: number, total: number, sd: number) {
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const binWidth = fitBinWidth(domain[1] - domain[0], plotWidth, HEIGHT - MARGIN.bottom - MARGIN.top, total, sd);
    const bins = Math.round((domain[1] - domain[0]) / binWidth) + 1;
    const binPx = plotWidth / bins;
    // Bin b is centered on domain[0] + b·width.
    const x = (value: number) => MARGIN.left + ((value - domain[0]) / binWidth + 0.5) * binPx;

    return { plotWidth, binWidth, bins, binPx, x };
}

// Picks a bin width so dots in neighboring bins roughly touch: wide bins with
// tiny dots look like thin columns, and narrow bins make ragged piles.
function fitBinWidth(span: number, plotWidth: number, plotHeight: number, total: number, sd: number): number {
    const peakShare = 1 / (sd * Math.sqrt(2 * Math.PI) * 1.15);
    const ideal = Math.sqrt((plotWidth * total * span * peakShare) / plotHeight);
    const bins = Math.min(Math.max(ideal, 10), plotWidth / 3);

    return niceStep(span / bins);
}

// The 1, 2, 2.5, or 5 × 10ⁿ step closest to `raw` on a log scale.
function niceStep(raw: number): number {
    const power = 10 ** Math.floor(Math.log10(raw));
    const candidates = [1, 2, 2.5, 5, 10].map((m) => m * power);

    return candidates.reduce((best, c) => (Math.abs(Math.log(c / raw)) < Math.abs(Math.log(best / raw)) ? c : best));
}

function dot(context: CanvasRenderingContext2D, x: number, y: number, radius: number) {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
}

// For spans past 400 (dollars, say): the smallest 1, 2, or 5 × 10ⁿ step that gives at most 8 ticks.
function wideStep(span: number): number {
    for (let power = 100; ; power *= 10) {
        const step = [1, 2, 5].map((m) => m * power).find((candidate) => span / candidate <= 8);
        if (step) return step;
    }
}

// Drops every other tick until the labels fit side by side.
export function fitTicks(ticks: number[], label: (tick: number) => string, plotWidth: number): number[] {
    const widest = Math.max(...ticks.map((tick) => label(tick).length)) * TICK_CHAR + 10;
    let fitted = ticks;
    while (fitted.length > 2 && fitted.length * widest > plotWidth) fitted = fitted.filter((_, i) => i % 2 === 0);

    return fitted;
}

// The width of one character of an 11px monospace tick label.
const TICK_CHAR = 6.7;

export function tickValues([lo, hi]: [number, number]): number[] {
    const span = hi - lo;
    const step = [0.25, 0.5, 1, 2, 5, 10, 20, 50].find((candidate) => span / candidate <= 8) ?? wideStep(span);
    const ticks = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) ticks.push(Math.round(t / step) * step);

    return ticks;
}
