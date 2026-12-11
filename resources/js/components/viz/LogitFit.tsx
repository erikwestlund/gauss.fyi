import { useMemo } from 'react';

import { type Line, type Observations, binned, fixed, logOddsAt, logit, probabilityAt } from '@/lib/logit';

import { Axes, Curve, Dot, Segment, Track, clipLine, frame, grid, stepValue } from './chart';
import { Swatch } from './LogitCurves';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Marker {
    x: number;
    onChange: (x: number) => void;
    limits: { min: number; max: number; step: number };
    // The quantity on the x axis, for screen readers, such as "temperature".
    name: string;
}

interface Props {
    data: Observations;
    // The x axis of both charts.
    domain: [number, number];
    xTicks: number[];
    xLabel: string;
    logOddsDomain: [number, number];
    logOddsTicks: number[];
    // Equal-width bins for the observed proportions.
    bins: { lo: number; hi: number; count: number };
    // The fitted line, drawn as a curve on the probability chart.
    fit?: Line;
    // The line that generated simulated data.
    truth?: Line;
    // The fitted curve is dashed below this x, where it extrapolates past the data.
    observedFrom?: number;
    marker?: Marker;
    // What one observation is, such as "flight".
    unit: string;
}

const UPPER = 300;
const LOWER = 230;
const PROBABILITY_RANGE: [number, number] = [-0.17, 1.17];
// Past this many observations the dots are scattered at random heights instead of stacked.
const STACK_LIMIT = 60;

// Binary outcomes with a fitted logistic regression, on two charts that share
// an x axis: probabilities above, with each observation as a dot beyond the 0
// and 1 lines, and log-odds below.
export function FitFigure(props: Props) {
    const { data, domain, xTicks, xLabel, logOddsDomain, logOddsTicks, bins, fit, truth, observedFrom, marker, unit } =
        props;
    const [ref, width] = useWidth<HTMLDivElement>();
    const upper = frame(width, UPPER, domain, PROBABILITY_RANGE);
    const lower = frame(width, LOWER, domain, logOddsDomain);

    const groups = useMemo(() => binned(data, bins.lo, bins.hi, bins.count), [data, bins.lo, bins.hi, bins.count]);
    const largest = Math.max(...groups.map((group) => group.count));
    const size = (count: number) => 7 + 9 * Math.sqrt(count / largest);

    // The frame depends only on the width.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const dots = useMemo(() => place(data, upper.x, upper.y), [data, width]);
    const radius = data.x.length > 600 ? 1.6 : data.x.length > STACK_LIMIT ? 2.4 : 4.5;

    const curve = (line: Line, from: number, to: number) =>
        grid(from, to, 61).map((x): [number, number] => [upper.x(x), upper.y(probabilityAt(line, x))]);
    const straight = (line: Line, from: number, to: number) =>
        clipLine(lower, [lower.x(from), lower.y(logOddsAt(line, from))], [lower.x(to), lower.y(logOddsAt(line, to))]);
    const split = observedFrom !== undefined && observedFrom > domain[0] ? observedFrom : domain[0];

    const ones = data.y.reduce((sum, y) => sum + y, 0);
    const description = `The chart plots ${data.x.length} ${unit}s by ${xLabel}. It shows ${ones} with outcome 1 above the chart and ${data.x.length - ones} with outcome 0 below it.${fit ? ` The fitted line has intercept ${fixed(fit.intercept, 2)} and slope ${fixed(fit.slope, 3)}.` : ''}`;

    const track = (top: number, f: typeof upper) =>
        marker && (
            <Track
                label={`${marker.name} on the ${f === upper ? 'probability' : 'log-odds'} chart`}
                style={{ left: f.left, width: f.right - f.left, top: top + f.top, height: f.bottom - f.top + 24 }}
                value={marker.x}
                min={marker.limits.min}
                max={marker.limits.max}
                valueText={`${marker.name} ${marker.x}${fit ? `, fitted probability ${probabilityAt(fit, marker.x).toFixed(4)}` : ''}`}
                onDrag={(fraction) => {
                    const at = domain[0] + fraction * (domain[1] - domain[0]);
                    const snapped = Math.round(at / marker.limits.step) * marker.limits.step;
                    marker.onChange(Math.min(marker.limits.max, Math.max(marker.limits.min, snapped)));
                }}
                onKey={(key) => marker.onChange(stepValue(marker.x, key, marker.limits))}
                hint={`The arrow keys change the ${marker.name} by ${marker.limits.step}. Page Up and Page Down change it by ${marker.limits.step * 10}.`}
            />
        );

    return (
        <figure className="flex flex-col gap-1">
            <p className="flex flex-wrap gap-x-4 gap-y-0.5 font-mono text-[12px] text-ink-2">
                <span>
                    <Swatch color="bg-series-2" /> fitted
                </span>
                {truth && (
                    <span>
                        <Swatch color="bg-gold" /> true
                    </span>
                )}
                <span>
                    <span
                        className="mr-1 inline-block size-2.5 rounded-full border border-ink bg-series-1 align-middle"
                        aria-hidden="true"
                    />
                    observed proportion in a bin
                </span>
                <span>
                    <span
                        className="mr-1 inline-block size-1.5 rounded-full bg-ink-3 align-middle"
                        aria-hidden="true"
                    />
                    one {unit}
                </span>
            </p>
            <div ref={ref} className="relative" style={{ height: UPPER + LOWER }}>
                <svg
                    width={width}
                    height={UPPER + LOWER}
                    className="absolute inset-0"
                    role="img"
                    aria-label={description}
                >
                    <g>
                        <Axes
                            frame={upper}
                            xTicks={xTicks}
                            yTicks={[0, 0.25, 0.5, 0.75, 1]}
                            xLabel={xLabel}
                            yLabel="probability"
                            rules={[0, 0.5, 1]}
                        />
                        {dots.map((dot, i) => (
                            <circle key={i} cx={dot.x} cy={dot.y} r={radius} className="fill-ink-3 opacity-70" />
                        ))}
                        {truth && <Curve points={curve(truth, domain[0], domain[1])} stroke="gold" dashed />}
                        {fit && split > domain[0] && (
                            <Curve points={curve(fit, domain[0], split)} stroke="series-2" dashed />
                        )}
                        {fit && <Curve points={curve(fit, split, domain[1])} stroke="series-2" />}
                        {groups.map((group) => (
                            <Sketch
                                key={group.center}
                                drawable={sketch.circle(
                                    upper.x(group.center),
                                    upper.y(group.proportion),
                                    size(group.count),
                                    { fill: 'fill', fillStyle: 'solid', strokeWidth: 1.3, roughness: 0.5 },
                                )}
                                fill="series-1"
                            />
                        ))}
                        {marker && (
                            <>
                                <Segment
                                    from={[upper.x(marker.x), upper.bottom]}
                                    to={[upper.x(marker.x), upper.top]}
                                    stroke="ink-3"
                                    dashed
                                />
                                {fit && <Dot x={upper.x(marker.x)} y={upper.y(probabilityAt(fit, marker.x))} />}
                            </>
                        )}
                    </g>
                    <g transform={`translate(0 ${UPPER})`}>
                        <Axes
                            frame={lower}
                            xTicks={xTicks}
                            yTicks={logOddsTicks}
                            xLabel={xLabel}
                            yLabel="log-odds"
                            formatY={(value) => fixed(value, 0)}
                            rules={[0]}
                        />
                        {truth && <ClippedLine ends={straight(truth, domain[0], domain[1])} stroke="gold" dashed />}
                        {fit && split > domain[0] && (
                            <ClippedLine ends={straight(fit, domain[0], split)} stroke="series-2" dashed />
                        )}
                        {fit && <ClippedLine ends={straight(fit, split, domain[1])} stroke="series-2" />}
                        {groups
                            .filter((group) => group.proportion > 0 && group.proportion < 1)
                            .filter((group) => {
                                const value = logit(group.proportion);
                                return value >= logOddsDomain[0] && value <= logOddsDomain[1];
                            })
                            .map((group) => (
                                <Sketch
                                    key={group.center}
                                    drawable={sketch.circle(
                                        lower.x(group.center),
                                        lower.y(logit(group.proportion)),
                                        size(group.count),
                                        { fill: 'fill', fillStyle: 'solid', strokeWidth: 1.3, roughness: 0.5 },
                                    )}
                                    fill="series-1"
                                />
                            ))}
                        {marker && (
                            <>
                                <Segment
                                    from={[lower.x(marker.x), lower.bottom]}
                                    to={[lower.x(marker.x), lower.top]}
                                    stroke="ink-3"
                                    dashed
                                />
                                {fit && inRange(logOddsAt(fit, marker.x), logOddsDomain) && (
                                    <Dot x={lower.x(marker.x)} y={lower.y(logOddsAt(fit, marker.x))} />
                                )}
                            </>
                        )}
                    </g>
                </svg>
                {track(0, upper)}
                {track(UPPER, lower)}
            </div>
        </figure>
    );
}

const inRange = (value: number, [lo, hi]: [number, number]) => value >= lo && value <= hi;

interface ClippedLineProps {
    ends: [[number, number], [number, number]] | null;
    stroke: string;
    dashed?: boolean;
}

function ClippedLine({ ends, stroke, dashed }: ClippedLineProps) {
    return ends && <Segment from={ends[0]} to={ends[1]} stroke={stroke} width={2.4} dashed={dashed} />;
}

// A repeatable number from 0 to 1 for each index, so the dots keep their heights between renders.
function scatter(index: number): number {
    const value = Math.sin((index + 1) * 12.9898) * 43758.5453;

    return value - Math.floor(value);
}

// Each observation's position: beyond the 1 line for outcome 1 and beyond the
// 0 line for outcome 0. A small data set stacks ties away from the line, and a
// large one scatters the dots across the band.
function place(
    data: Observations,
    x: (value: number) => number,
    y: (value: number) => number,
): { x: number; y: number }[] {
    const stacked = data.x.length <= STACK_LIMIT;
    const placed: { x: number; outcome: number; level: number }[] = [];

    return Array.from(data.x, (value, i) => {
        const px = x(value);
        const outcome = data.y[i];
        let offset = 0.035 + 0.1 * scatter(i);
        if (stacked) {
            let level = 0;
            while (placed.some((dot) => dot.outcome === outcome && dot.level === level && Math.abs(dot.x - px) < 9))
                level++;
            placed.push({ x: px, outcome, level });
            offset = 0.055 + 0.034 * level;
        }

        return { x: px, y: y(outcome === 1 ? 1 + offset : -offset) };
    });
}
