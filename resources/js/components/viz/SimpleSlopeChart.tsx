import type { SimpleSlopes } from '@/components/concept/useInteractionModel';
import { AGE_MAX, AGE_MIN, show } from '@/lib/interaction';

import { Axes, Dashed, PlotLabel, plotFrame } from './plot';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    slopes: SimpleSlopes | undefined;
    age: number;
    description: string;
}

const MARGIN = { top: 30, right: 18, bottom: 44, left: 40 };

// The slope of X (women minus men) against age, with its confidence band and
// the ages where the interval excludes zero shaded.
export function SimpleSlopeChart({ slopes, age, description }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const height = width < 480 ? 300 : 360;

    const band = slopes?.band ?? [];
    const lowest = Math.min(0, ...band.map((point) => point.lower));
    const highest = Math.max(0, ...band.map((point) => point.upper));
    const pad = Math.max(1, (highest - lowest) * 0.08);
    const frame = plotFrame({
        width,
        height,
        margin: MARGIN,
        x: [AGE_MIN, AGE_MAX + 1],
        y: band.length ? [lowest - pad, highest + pad] : [-20, 10],
    });
    const { x, y } = frame;

    // The shaded ages, clipped to the ages in the data.
    const shaded = (slopes?.region ?? [])
        .map(([from, to]) => [Math.max(AGE_MIN, from), Math.min(AGE_MAX, to)] as const)
        .filter(([from, to]) => to > from);
    const boundaries = (slopes?.region ?? []).flat().filter((value) => value > AGE_MIN && value < AGE_MAX);

    const outline = [
        ...band.map((point) => [x(point.age), y(point.upper)]),
        ...band.toReversed().map((point) => [x(point.age), y(point.lower)]),
    ];
    const first = band[0];
    const last = band[band.length - 1];
    const marked = slopes?.at;

    return (
        <figure className="flex flex-col gap-2">
            <div ref={ref} className="relative" style={{ height }}>
                <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={description}>
                    {shaded.map(([from, to]) => (
                        <rect
                            key={from}
                            x={x(from)}
                            y={frame.top}
                            width={x(to) - x(from)}
                            height={frame.bottom - frame.top}
                            className="fill-gold opacity-10"
                        />
                    ))}
                    <Axes frame={frame} xLabel="age in years (Z)" yLabel="slope of X: women minus men, mmHg" />
                    <Sketch
                        drawable={sketch.line(frame.left, y(0), frame.right, y(0), {
                            strokeWidth: 1.4,
                            roughness: 0.5,
                        })}
                        stroke="ink-3"
                    />
                    {band.length > 0 && (
                        <>
                            <path
                                d={`M${outline.map(([px, py]) => `${px},${py}`).join('L')}Z`}
                                className="fill-series-3 opacity-25"
                            />
                            <Sketch
                                drawable={sketch.line(x(first.age), y(first.slope), x(last.age), y(last.slope), {
                                    strokeWidth: 2.8,
                                    roughness: 0.8,
                                })}
                                stroke="series-3"
                            />
                        </>
                    )}
                    {boundaries.map((boundary) => (
                        <g key={boundary}>
                            <Dashed
                                x1={x(boundary)}
                                y1={frame.top}
                                x2={x(boundary)}
                                y2={frame.bottom}
                                stroke="stroke-gold"
                                width={2}
                            />
                            <PlotLabel x={x(boundary)} y={frame.top - 8} anchor="middle" tone="fill-gold">
                                {show(boundary, 1)}
                            </PlotLabel>
                        </g>
                    ))}
                    {marked && (
                        <g>
                            <Sketch
                                drawable={sketch.line(x(age), y(marked.lower), x(age), y(marked.upper), {
                                    strokeWidth: 2.6,
                                    roughness: 0.4,
                                })}
                            />
                            <Sketch
                                drawable={sketch.circle(x(age), y(marked.slope), 11, {
                                    fill: 'fill',
                                    fillStyle: 'solid',
                                    strokeWidth: 1.4,
                                    roughness: 0.5,
                                })}
                                fill="series-3"
                            />
                            <PlotLabel
                                x={x(age) + (x(age) > (frame.left + frame.right) / 2 ? -10 : 10)}
                                y={y(marked.upper) - 8}
                                anchor={x(age) > (frame.left + frame.right) / 2 ? 'end' : 'start'}
                            >
                                age {age}: {show(marked.slope)} ({show(marked.lower)} to {show(marked.upper)})
                            </PlotLabel>
                        </g>
                    )}
                </svg>
            </div>
            <figcaption className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-ink-3">
                <span className="flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-5 bg-series-3" /> slope of X at each age
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="inline-block size-3 bg-series-3 opacity-25" /> 95% confidence interval
                </span>
                <span className="flex items-center gap-1.5">
                    <span className="inline-block size-3 bg-gold opacity-25" /> ages where the interval excludes zero
                </span>
            </figcaption>
        </figure>
    );
}
