import type { Summary } from '@/components/concept/useInteractionModel';
import { show } from '@/lib/interaction';

import { Axes, Dashed, PlotLabel, plotFrame } from './plot';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Panel {
    title: string;
    summary: Summary | undefined;
    color: 'series-1' | 'series-2' | 'series-3';
}

interface Props {
    panels: Panel[];
    // The range of estimates on the shared x axis.
    domain: [number, number];
    description: string;
}

const BINS = 56;
const PANEL_HEIGHT = 170;
const MARGIN = { top: 34, right: 14, bottom: 26, left: 14 };

function counts(values: Float64Array, [lo, hi]: [number, number]): number[] {
    const bins = Array.from({ length: BINS }, () => 0);
    for (const value of values) {
        const bin = Math.floor(((value - lo) / (hi - lo)) * BINS);
        if (bin >= 0 && bin < BINS) bins[bin]++;
    }

    return bins;
}

// Histograms of an estimate across simulated samples, stacked on one x axis
// and one count scale so their spreads compare directly.
export function EstimateHistogram({ panels, domain, description }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const binned = panels.map((panel) => counts(panel.summary?.values ?? new Float64Array(0), domain));
    const tallest = Math.max(10, ...binned.flat());

    return (
        <figure ref={ref} className="flex flex-col gap-1" role="img" aria-label={description}>
            {panels.map((panel, index) => {
                const frame = plotFrame({
                    width,
                    height: PANEL_HEIGHT,
                    margin: MARGIN,
                    x: domain,
                    y: [0, tallest * 1.08],
                });
                const { x, y } = frame;
                const step = (domain[1] - domain[0]) / BINS;
                const outline: [number, number][] = [[frame.left, frame.bottom]];
                binned[index].forEach((count, bin) => {
                    outline.push([x(domain[0] + bin * step), y(count)], [x(domain[0] + (bin + 1) * step), y(count)]);
                });
                outline.push([frame.right, frame.bottom]);
                const { summary } = panel;
                const flip = summary !== undefined && x(summary.truth) > (frame.left + frame.right) / 2;

                return (
                    <svg key={panel.title} width={width} height={PANEL_HEIGHT} aria-hidden="true">
                        <text x={frame.left} y={14} className="fill-ink-2 font-mono text-[12px]">
                            {panel.title}
                        </text>
                        <path
                            d={`M${outline.map(([px, py]) => `${px},${py}`).join('L')}Z`}
                            className={`fill-${panel.color} opacity-25`}
                        />
                        <Sketch
                            drawable={sketch.path(outline, { strokeWidth: 1.6, roughness: 0.4 })}
                            stroke={panel.color}
                        />
                        <Axes frame={{ ...frame, left: frame.left, top: frame.bottom }} yTicks={[]} />
                        {domain[0] < 0 && domain[1] > 0 && (
                            <Sketch
                                drawable={sketch.line(x(0), frame.top - 6, x(0), frame.bottom, {
                                    strokeWidth: 1.3,
                                    roughness: 0.4,
                                })}
                                stroke="ink-3"
                            />
                        )}
                        {summary && (
                            <g>
                                <Dashed
                                    x1={x(summary.truth)}
                                    y1={frame.top - 6}
                                    x2={x(summary.truth)}
                                    y2={frame.bottom}
                                    stroke="stroke-gold"
                                    width={2.2}
                                />
                                <PlotLabel
                                    x={x(summary.truth) + (flip ? -6 : 6)}
                                    y={frame.top}
                                    anchor={flip ? 'end' : 'start'}
                                    tone="fill-gold"
                                >
                                    value in the model {show(summary.truth)}
                                </PlotLabel>
                                {summary.values.length > 1 && (
                                    <PlotLabel
                                        x={flip ? frame.left + 2 : frame.right - 2}
                                        y={frame.top + 18}
                                        anchor={flip ? 'start' : 'end'}
                                        tone="fill-ink-2"
                                    >
                                        SD of estimates {show(summary.sd, 2)}
                                    </PlotLabel>
                                )}
                            </g>
                        )}
                    </svg>
                );
            })}
            <p className="text-right font-mono text-[11px] text-ink-3" aria-hidden="true">
                estimate, mmHg
            </p>
        </figure>
    );
}
