import { odds, percent, ratio } from '@/lib/collapsibility';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export interface OddsGroup {
    label: string;
    probability: number;
    color: 'series-1' | 'series-2';
}

interface Props {
    groups: [OddsGroup, OddsGroup];
}

// The largest probability the curve reaches. Its odds are 4.6.
const MAX_PROBABILITY = 0.82;
const MAX_ODDS = 4.6;

// Two groups' probabilities as split bars, and the same two points on the
// curve of odds against probability.
export function OddsFigure({ groups }: Props) {
    return (
        <div className="grid gap-4 md:grid-cols-2">
            <SplitBars groups={groups} />
            <OddsCurve groups={groups} />
        </div>
    );
}

const BAR = { height: 30, gap: 62, top: 22, side: 6 };

// Each group as one bar: the filled part is the probability that the outcome
// occurs, and the rest is the probability that it does not.
function SplitBars({ groups }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>(320);
    const span = width - 2 * BAR.side;
    const height = BAR.top + groups.length * (BAR.height + BAR.gap) - 26;

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={height}
                role="img"
                aria-label={groups
                    .map(
                        ({ label, probability }) =>
                            `${label}: the outcome occurs with probability ${percent(probability, 0)}. The odds are ${ratio(odds(probability))}.`,
                    )
                    .join(' ')}
            >
                {groups.map(({ label, probability, color }, i) => {
                    const top = BAR.top + i * (BAR.height + BAR.gap);
                    const split = BAR.side + probability * span;

                    return (
                        <g key={label}>
                            <text x={BAR.side} y={top - 8} className="fill-ink font-mono text-[12px] font-bold">
                                {label}
                            </text>
                            <Sketch
                                drawable={sketch.rectangle(BAR.side, top, split - BAR.side, BAR.height, {
                                    fill: color,
                                    fillStyle: 'solid',
                                    strokeWidth: 1.4,
                                    roughness: 0.7,
                                    seed: 11 + i,
                                })}
                                fill={color}
                            />
                            <Sketch
                                drawable={sketch.rectangle(split, top, BAR.side + span - split, BAR.height, {
                                    fill: 'ink-3',
                                    hachureGap: 7,
                                    fillWeight: 0.6,
                                    strokeWidth: 1.4,
                                    roughness: 0.7,
                                    seed: 21 + i,
                                })}
                                fill="ink-3"
                            />
                            <text x={BAR.side} y={top + BAR.height + 15} className="fill-ink-2 font-mono text-[11px]">
                                occurs {percent(probability, 0)}
                            </text>
                            <text
                                x={BAR.side + span}
                                y={top + BAR.height + 15}
                                textAnchor="end"
                                className="fill-ink-2 font-mono text-[11px]"
                            >
                                does not {percent(1 - probability, 0)}
                            </text>
                            <text x={BAR.side} y={top + BAR.height + 31} className="fill-ink font-mono text-[11px]">
                                odds = {probability.toFixed(2)} / {(1 - probability).toFixed(2)} ={' '}
                                {ratio(odds(probability))}
                            </text>
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}

const CURVE = { height: 250, top: 12, right: 14, bottom: 38, left: 34 };
const ODDS_TICKS = [0, 1, 2, 3, 4];
const PROBABILITY_TICKS = [0, 0.2, 0.4, 0.6, 0.8];

// Odds against probability. The dashed line is where the two would be equal.
function OddsCurve({ groups }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>(320);
    const base = CURVE.height - CURVE.bottom;
    const x = (p: number) => CURVE.left + (p / MAX_PROBABILITY) * (width - CURVE.left - CURVE.right);
    const y = (o: number) => base - (Math.min(o, MAX_ODDS) / MAX_ODDS) * (base - CURVE.top);
    const curve = Array.from({ length: 61 }, (_, i) => {
        const p = (MAX_PROBABILITY * i) / 60;
        return [x(p), y(odds(p))] as [number, number];
    });

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={CURVE.height}
                role="img"
                aria-label="Odds plotted against probability. The odds are close to the probability below about 10% and rise steeply as the probability approaches 100%."
            >
                {ODDS_TICKS.map((tick) => (
                    <text
                        key={tick}
                        x={CURVE.left - 6}
                        y={y(tick) + 3.5}
                        textAnchor="end"
                        className="fill-ink-2 font-mono text-[10px]"
                    >
                        {tick}
                    </text>
                ))}
                {PROBABILITY_TICKS.map((tick) => (
                    <text
                        key={tick}
                        x={x(tick)}
                        y={base + 14}
                        textAnchor="middle"
                        className="fill-ink-2 font-mono text-[10px]"
                    >
                        {percent(tick, 0)}
                    </text>
                ))}
                <text
                    x={(CURVE.left + width - CURVE.right) / 2}
                    y={CURVE.height - 6}
                    textAnchor="middle"
                    className="fill-ink-3 font-mono text-[11px]"
                >
                    probability
                </text>
                <text x={CURVE.left + 6} y={CURVE.top + 8} className="fill-ink-3 font-mono text-[11px]">
                    odds
                </text>
                <Sketch drawable={sketch.line(CURVE.left, base, width - CURVE.right, base, { strokeWidth: 1.4 })} />
                <Sketch
                    drawable={sketch.line(CURVE.left, CURVE.top, CURVE.left, base, { strokeWidth: 1.4, seed: 5 })}
                />
                <g strokeDasharray="5 5">
                    <Sketch
                        drawable={sketch.line(x(0), y(0), x(MAX_PROBABILITY), y(MAX_PROBABILITY), {
                            strokeWidth: 1.2,
                            roughness: 0.4,
                        })}
                        stroke="ink-3"
                    />
                </g>
                <Sketch drawable={sketch.curve(curve, { strokeWidth: 2.2, roughness: 0.5 })} />
                {groups.map(({ label, probability, color }) => (
                    <g key={label}>
                        <circle
                            cx={x(probability)}
                            cy={y(odds(probability))}
                            r={6}
                            strokeWidth={1.5}
                            className={`stroke-ink ${color === 'series-1' ? 'fill-series-1' : 'fill-series-2'}`}
                        />
                        <text
                            x={x(probability) - 9}
                            y={y(odds(probability)) - 9}
                            textAnchor="end"
                            className="fill-ink font-mono text-[11px] font-bold"
                        >
                            {label.slice(-1)}
                        </text>
                    </g>
                ))}
            </svg>
            <p className="font-mono text-[11px] text-ink-2">
                The dashed line is where the odds would equal the probability.
            </p>
        </div>
    );
}
