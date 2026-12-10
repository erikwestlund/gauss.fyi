import { scaleLinear } from 'd3-scale';
import { type PointerEvent, useMemo, useState } from 'react';

import type { Histogram } from '@/lib/additive';

import { Axis } from './Axis';
import { DensityCurve } from './DensityCurve';
import { LiveHistogram } from './LiveHistogram';
import { useWidth } from './useWidth';

interface Props {
    histogram: Histogram;
    // The y range stays fixed while draws stream in, so bars grow instead of the axis moving.
    yMax: number;
    curve: { xs: Float64Array; ys: Float64Array };
    labels: { bars: string; curve: string; x: string };
    marker?: number;
    format: (value: number) => string;
    redrawKey: string;
    description: string;
}

const HEIGHT = 340;
const MARGIN = { top: 12, right: 16, bottom: 40, left: 48 };

// A histogram on Canvas under an SVG layer with the reference density, axes,
// the current draw's marker, and a hover readout for each bin.
export function HistogramWithDensity({
    histogram,
    yMax,
    curve,
    labels,
    marker,
    format,
    redrawKey,
    description,
}: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [hoverBin, setHoverBin] = useState<number>();

    const x = useMemo(
        () =>
            scaleLinear()
                .domain([histogram.lo, histogram.hi])
                .range([MARGIN.left, width - MARGIN.right]),
        [histogram.lo, histogram.hi, width],
    );
    const y = useMemo(
        () =>
            scaleLinear()
                .domain([0, yMax])
                .nice()
                .range([HEIGHT - MARGIN.bottom, MARGIN.top]),
        [yMax],
    );

    const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const value = x.invert(event.clientX - bounds.left + MARGIN.left);
        const bin = Math.floor((value - histogram.lo) / histogram.width);
        setHoverBin(bin >= 0 && bin < histogram.bins ? bin : undefined);
    };

    return (
        <figure className="flex flex-col gap-2">
            <Legend bars={labels.bars} curve={labels.curve} />
            <div ref={ref} className="relative" style={{ height: HEIGHT }}>
                <LiveHistogram
                    histogram={histogram}
                    x={x}
                    y={y}
                    width={width}
                    height={HEIGHT}
                    version={`${redrawKey}:${histogram.total}`}
                />
                <svg width={width} height={HEIGHT} className="absolute inset-0" role="img" aria-label={description}>
                    <g className="axis-grid">
                        {y.ticks(5).map((tick) => (
                            <line
                                key={tick}
                                x1={MARGIN.left}
                                x2={width - MARGIN.right}
                                y1={y(tick)}
                                y2={y(tick)}
                                className="stroke-grid"
                            />
                        ))}
                    </g>
                    <DensityCurve xs={curve.xs} ys={curve.ys} x={x} y={y} className="stroke-series-2" />
                    {marker !== undefined && marker >= histogram.lo && marker <= histogram.hi && (
                        <line
                            x1={x(marker)}
                            x2={x(marker)}
                            y1={MARGIN.top}
                            y2={HEIGHT - MARGIN.bottom}
                            strokeWidth={2}
                            strokeDasharray="4 3"
                            className="stroke-ink"
                        />
                    )}
                    <Axis
                        scale={x}
                        orient="bottom"
                        transform={`translate(0, ${HEIGHT - MARGIN.bottom})`}
                        format={format}
                    />
                    <Axis scale={y} orient="left" transform={`translate(${MARGIN.left}, 0)`} ticks={5} />
                    <text x={width - MARGIN.right} y={HEIGHT - 4} textAnchor="end" className="fill-ink-3 text-[11px]">
                        {labels.x}
                    </text>
                    <rect
                        x={MARGIN.left}
                        y={MARGIN.top}
                        width={Math.max(0, width - MARGIN.left - MARGIN.right)}
                        height={HEIGHT - MARGIN.top - MARGIN.bottom}
                        fill="transparent"
                        onPointerMove={onPointerMove}
                        onPointerLeave={() => setHoverBin(undefined)}
                    />
                </svg>
                {hoverBin !== undefined && (
                    <BinTooltip
                        histogram={histogram}
                        bin={hoverBin}
                        curve={curve}
                        left={x(histogram.lo + (hoverBin + 0.5) * histogram.width)}
                        width={width}
                        format={format}
                    />
                )}
            </div>
        </figure>
    );
}

function Legend({ bars, curve }: { bars: string; curve: string }) {
    return (
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
            <span className="flex items-center gap-2">
                <span className="inline-block size-3 rounded-sm bg-series-1" aria-hidden="true" />
                {bars}
            </span>
            <span className="flex items-center gap-2">
                <span className="inline-block h-0.5 w-4 rounded-full bg-series-2" aria-hidden="true" />
                {curve}
            </span>
        </div>
    );
}

interface TooltipProps {
    histogram: Histogram;
    bin: number;
    curve: { xs: Float64Array; ys: Float64Array };
    left: number;
    width: number;
    format: (value: number) => string;
}

function BinTooltip({ histogram, bin, curve, left, width, format }: TooltipProps) {
    const from = histogram.lo + bin * histogram.width;
    const to = from + histogram.width;
    const normal = interpolate(curve, from + histogram.width / 2);
    const flipped = left > width - 200;

    return (
        <div
            className="pointer-events-none absolute top-3 z-10 w-48 rounded-md border border-rule bg-raised px-3 py-2 text-xs shadow-sm"
            style={flipped ? { right: width - left + 8 } : { left: left + 8 }}
        >
            <div className="font-medium text-ink">
                {format(from)} to {format(to)}
            </div>
            <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 text-ink-2 tabular-nums">
                <dt>Draws</dt>
                <dd className="text-right">{histogram.counts[bin].toLocaleString()}</dd>
                <dt>Density</dt>
                <dd className="text-right">{histogram.density(bin).toFixed(3)}</dd>
                <dt>Normal</dt>
                <dd className="text-right">{normal.toFixed(3)}</dd>
            </dl>
        </div>
    );
}

function interpolate({ xs, ys }: { xs: Float64Array; ys: Float64Array }, at: number): number {
    for (let i = 1; i < xs.length; i++) {
        if (xs[i] >= at) {
            const t = (at - xs[i - 1]) / (xs[i] - xs[i - 1]);
            return ys[i - 1] + t * (ys[i] - ys[i - 1]);
        }
    }

    return 0;
}
