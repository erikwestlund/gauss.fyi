import { percent, ratio } from '@/lib/collapsibility';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    // Factors multiplying the odds, evenly spaced on a log scale.
    factors: number[];
    // Success probability at each factor.
    strata: [ArrayLike<number>, ArrayLike<number>];
    average: ArrayLike<number>;
    logistic: ArrayLike<number>;
    // The factor at which the new drug sits: its conditional odds ratio.
    oddsRatio: number;
    // Pooled success probabilities on the placebo and on the new drug.
    pooled: [number, number];
    // The probability the conditional odds ratio would give from the pooled placebo probability.
    projected: number;
}

const HEIGHT = 330;
const MARGIN = { top: 26, right: 16, bottom: 42, left: 40 };
const FACTOR_TICKS = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64];
const PROBABILITY_TICKS = [0, 0.25, 0.5, 0.75, 1];

// Success probability against the factor multiplying the odds: one logistic
// curve per subgroup, their average, and the logistic curve the average would
// follow if the odds ratio carried over to the pooled data.
export function ProbabilityCurves({ factors, strata, average, logistic, oddsRatio, pooled, projected }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const base = HEIGHT - MARGIN.bottom;
    const [lo, hi] = [Math.log(factors[0]), Math.log(factors.at(-1) ?? 1)];
    const x = (factor: number) =>
        MARGIN.left + ((Math.log(factor) - lo) / (hi - lo)) * (width - MARGIN.left - MARGIN.right);
    const y = (p: number) => base - p * (base - MARGIN.top);
    const path = (values: ArrayLike<number>) => factors.map((f, i) => [x(f), y(values[i])] as [number, number]);
    // Every other tick on a narrow chart.
    const ticks = width < 420 ? FACTOR_TICKS.filter((_, i) => i % 2 === 0) : FACTOR_TICKS;
    const gap = Math.abs(y(projected) - y(pooled[1]));

    return (
        <div ref={ref} className="flex flex-col gap-2">
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`Success probability against the factor multiplying the odds. The average of the two subgroup curves goes from ${percent(pooled[0])} on the placebo to ${percent(pooled[1])} on the new drug. A logistic curve with the subgroups' odds ratio of ${ratio(oddsRatio)} would reach ${percent(projected)}.`}
            >
                {PROBABILITY_TICKS.map((tick) => (
                    <g key={tick}>
                        <line
                            x1={MARGIN.left}
                            x2={width - MARGIN.right}
                            y1={y(tick)}
                            y2={y(tick)}
                            className="stroke-rule"
                        />
                        <text
                            x={MARGIN.left - 6}
                            y={y(tick) + 3.5}
                            textAnchor="end"
                            className="fill-ink-2 font-mono text-[10px]"
                        >
                            {percent(tick, 0)}
                        </text>
                    </g>
                ))}
                {ticks.map((tick) => (
                    <text
                        key={tick}
                        x={x(tick)}
                        y={base + 14}
                        textAnchor="middle"
                        className="fill-ink-2 font-mono text-[10px]"
                    >
                        {tick}
                    </text>
                ))}
                <text
                    x={(MARGIN.left + width - MARGIN.right) / 2}
                    y={HEIGHT - 8}
                    textAnchor="middle"
                    className="fill-ink-3 font-mono text-[11px]"
                >
                    {width < 420
                        ? 'factor multiplying the odds (log scale)'
                        : 'factor multiplying the odds of success (log scale)'}
                </text>
                <Sketch drawable={sketch.line(MARGIN.left, base, width - MARGIN.right, base, { strokeWidth: 1.4 })} />

                {[
                    { at: 1, label: 'placebo' },
                    { at: oddsRatio, label: 'new drug' },
                ].map(({ at, label }, i) => (
                    <g key={label}>
                        <g strokeDasharray="3 5">
                            <Sketch
                                drawable={sketch.line(x(at), MARGIN.top - 4, x(at), base, {
                                    strokeWidth: 1,
                                    roughness: 0.3,
                                    seed: 13 + i,
                                })}
                                stroke="ink-3"
                            />
                        </g>
                        {/* With an odds ratio near 1 the two labels would overlap, so the second moves right. */}
                        <text
                            x={x(at)}
                            y={MARGIN.top - 10}
                            textAnchor={i === 1 && x(oddsRatio) - x(1) < 70 ? 'start' : 'middle'}
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {i === 1 && oddsRatio === 1 ? '' : label}
                        </text>
                    </g>
                ))}

                {strata.map((values, i) => (
                    <Sketch
                        key={i}
                        drawable={sketch.curve(path(values), { strokeWidth: 1.4, roughness: 0.4, seed: 17 + i })}
                        stroke="ink-2"
                    />
                ))}
                <g strokeDasharray="7 6">
                    <Sketch
                        drawable={sketch.curve(path(logistic), { strokeWidth: 2, roughness: 0.3, seed: 23 })}
                        stroke="series-3"
                    />
                </g>
                <Sketch
                    drawable={sketch.curve(path(average), { strokeWidth: 3, roughness: 0.4, seed: 29 })}
                    stroke="gold"
                />

                <circle cx={x(1)} cy={y(pooled[0])} r={5.5} strokeWidth={1.5} className="fill-gold stroke-ink" />
                <text
                    x={x(1) - 9}
                    y={y(pooled[0]) - 8}
                    textAnchor="end"
                    className="fill-ink font-mono text-[11px] font-bold"
                >
                    {percent(pooled[0])}
                </text>
                <circle
                    cx={x(oddsRatio)}
                    cy={y(pooled[1])}
                    r={5.5}
                    strokeWidth={1.5}
                    className="fill-gold stroke-ink"
                />
                <text x={x(oddsRatio) + 9} y={y(pooled[1]) + 15} className="fill-ink font-mono text-[11px] font-bold">
                    {percent(pooled[1])}
                </text>
                {gap > 3 && (
                    <>
                        <circle
                            cx={x(oddsRatio)}
                            cy={y(projected)}
                            r={5.5}
                            strokeWidth={1.5}
                            className="fill-series-3 stroke-ink"
                        />
                        <text
                            x={x(oddsRatio) - 9}
                            y={y(projected) - 8}
                            textAnchor="end"
                            className="fill-ink font-mono text-[11px] font-bold"
                        >
                            {percent(projected)}
                        </text>
                    </>
                )}
            </svg>
            <ul className="flex flex-col gap-1 font-mono text-[11px] text-ink-2 sm:flex-row sm:flex-wrap sm:gap-x-5">
                <li>
                    <Swatch className="stroke-ink-2" width={1.6} /> each subgroup (biomarker-positive is the higher
                    curve)
                </li>
                <li>
                    <Swatch className="stroke-gold" width={3.5} /> average of the two subgroups
                </li>
                <li>
                    <Swatch className="stroke-series-3" width={2.2} dashed /> logistic curve from the pooled placebo
                    probability
                </li>
            </ul>
        </div>
    );
}

function Swatch({ className, width, dashed = false }: { className: string; width: number; dashed?: boolean }) {
    return (
        <svg width={26} height={10} className="inline-block align-middle" aria-hidden="true">
            <line
                x1={1}
                x2={25}
                y1={5}
                y2={5}
                strokeWidth={width}
                strokeDasharray={dashed ? '6 4' : undefined}
                className={className}
            />
        </svg>
    );
}
