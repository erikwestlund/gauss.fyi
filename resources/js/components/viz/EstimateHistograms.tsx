import { useMemo } from 'react';

import { ratio } from '@/lib/collapsibility';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export interface EstimateSeries {
    title: string;
    // What the model estimates, such as "marginal odds ratio", and its value.
    target: { label: string; oddsRatio: number };
    color: 'gold' | 'series-3';
}

interface Props {
    // Log odds ratios, one per trial for each series in turn: series 0, series 1, series 0, …
    values: Float64Array;
    // Trials computed so far.
    received: number;
    series: [EstimateSeries, EstimateSeries];
    // The shared horizontal range, as odds ratios.
    domain: [number, number];
}

const BINS = 44;
const PANEL = { height: 150, top: 24, bottom: 6, side: 12 };
const AXIS_HEIGHT = 34;
const TICKS = [0.1, 0.15, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 40, 60, 80, 120, 200, 400];
const FILLS = { gold: 'fill-gold', 'series-3': 'fill-series-3' };

// Two histograms of estimated odds ratios on one log axis, one per model,
// each with the quantity it estimates marked.
export function EstimateHistograms({ values, received, series, domain }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [lo, hi] = domain.map(Math.log);
    const x = (logOddsRatio: number) => PANEL.side + ((logOddsRatio - lo) / (hi - lo)) * (width - 2 * PANEL.side);

    const bins = useMemo(() => {
        const counts = [new Uint32Array(BINS), new Uint32Array(BINS)];
        for (let i = 0; i < 2 * received; i++) {
            const bin = Math.floor(((values[i] - lo) / (hi - lo)) * BINS);
            if (bin >= 0 && bin < BINS) counts[i % 2][bin] += 1;
        }

        return counts;
    }, [values, received, lo, hi]);
    // One vertical scale for both panels, so the wider distribution is also the lower one.
    const tallest = Math.max(1, ...bins[0], ...bins[1]);
    const base = PANEL.height - PANEL.bottom;
    const y = (count: number) => base - (count / tallest) * (base - PANEL.top - 14);
    const binWidth = (width - 2 * PANEL.side) / BINS;

    const candidates = TICKS.filter((tick) => tick >= domain[0] && tick <= domain[1]);
    const keep = Math.max(1, Math.ceil((candidates.length * 34) / (width - 2 * PANEL.side)));
    const ticks = candidates.filter((_, i) => i % keep === 0);

    return (
        <div ref={ref} className="flex flex-col">
            {series.map(({ title, target, color }, s) => {
                const counts = bins[s];
                const outline: [number, number][] = [[x(lo), base]];
                counts.forEach((count, bin) => {
                    outline.push(
                        [PANEL.side + bin * binWidth, y(count)],
                        [PANEL.side + (bin + 1) * binWidth, y(count)],
                    );
                });
                outline.push([x(hi), base]);
                const at = x(Math.log(target.oddsRatio));
                const flip = at > width / 2;

                return (
                    <div key={title} className="flex flex-col pt-2">
                        <p className="font-mono text-[12px] text-ink-2">{title}</p>
                        <svg
                            width={width}
                            height={PANEL.height}
                            role="img"
                            aria-label={`${title}: a histogram of ${received.toLocaleString()} estimated odds ratios. The ${target.label} is ${ratio(target.oddsRatio)}.`}
                        >
                            {Array.from(counts, (count, bin) =>
                                count > 0 ? (
                                    <rect
                                        key={bin}
                                        x={PANEL.side + bin * binWidth}
                                        y={y(count)}
                                        width={binWidth}
                                        height={base - y(count)}
                                        className={`${FILLS[color]} opacity-60`}
                                    />
                                ) : null,
                            )}
                            {received > 0 && (
                                <Sketch
                                    drawable={sketch.path(outline, { strokeWidth: 1.3, roughness: 0.5, seed: 51 + s })}
                                />
                            )}
                            <Sketch
                                drawable={sketch.line(PANEL.side - 6, base, width - PANEL.side + 6, base, {
                                    strokeWidth: 1.4,
                                    seed: 61 + s,
                                })}
                            />
                            <Sketch
                                drawable={sketch.line(at, PANEL.top - 6, at, base, {
                                    strokeWidth: 2.4,
                                    roughness: 0.4,
                                    seed: 71 + s,
                                })}
                            />
                            <text
                                x={at + (flip ? -7 : 7)}
                                y={PANEL.top + 2}
                                textAnchor={flip ? 'end' : 'start'}
                                className="fill-ink font-mono text-[11px]"
                            >
                                {target.label} <tspan className="font-bold">{ratio(target.oddsRatio)}</tspan>
                            </text>
                        </svg>
                    </div>
                );
            })}
            <svg width={width} height={AXIS_HEIGHT} aria-hidden="true">
                {ticks.map((tick) => (
                    <g key={tick}>
                        <line x1={x(Math.log(tick))} x2={x(Math.log(tick))} y1={0} y2={5} className="stroke-ink" />
                        <text
                            x={x(Math.log(tick))}
                            y={16}
                            textAnchor="middle"
                            className="fill-ink-2 font-mono text-[10px]"
                        >
                            {tick}
                        </text>
                    </g>
                ))}
                <text x={width / 2} y={31} textAnchor="middle" className="fill-ink-3 font-mono text-[11px]">
                    estimated odds ratio for the drug (log scale)
                </text>
            </svg>
        </div>
    );
}
