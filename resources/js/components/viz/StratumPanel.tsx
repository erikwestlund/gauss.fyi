import { ARMS, count, percent, ratio } from '@/lib/collapsibility';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    title: string;
    // Success probability on the placebo and on the new drug.
    risks: [number, number];
    // Expected participants on the placebo and on the new drug.
    people: [number, number];
    oddsRatio: number;
    // What the odds ratio is called, such as "Conditional odds ratio".
    oddsRatioLabel: string;
    // Draws a heavier frame, for the pooled table.
    emphasized?: boolean;
}

const CHART = { height: 190, top: 20, bottom: 36, side: 10, gap: 14 };
const COLORS = ['series-1', 'series-2'] as const;

// One group of participants as a 2×2 table, drawn and in numbers. Each bar is
// a treatment group: its width is the group's size and its filled part is the
// share with a successful outcome, so areas are counts.
export function StratumPanel({ title, risks, people, oddsRatio, oddsRatioLabel, emphasized = false }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>(280);
    const base = CHART.height - CHART.bottom;
    const plotHeight = base - CHART.top;
    const span = width - 2 * CHART.side - CHART.gap;
    const total = people[0] + people[1];
    const widths = people.map((n) => (span * n) / total);
    const lefts = [CHART.side, CHART.side + widths[0] + CHART.gap];

    const successes = risks.map((risk, arm) => risk * people[arm]);
    const failures = risks.map((risk, arm) => (1 - risk) * people[arm]);

    return (
        <figure
            className={`flex flex-col gap-2 rounded-2xl bg-paper-2 p-3 ${emphasized ? 'outline-2 outline-ink' : ''}`}
        >
            <figcaption className="text-[15px] font-bold text-ink">{title}</figcaption>
            <div ref={ref}>
                <svg
                    width={width}
                    height={CHART.height}
                    role="img"
                    aria-label={`${title}: ${percent(risks[0])} of the placebo group and ${percent(risks[1])} of the new-drug group have a successful outcome.`}
                >
                    {ARMS.map((arm, i) => {
                        const filled = risks[i] * plotHeight;
                        // The percentage sits above the fill unless the fill reaches the top.
                        const inside = filled > plotHeight - 18;

                        return (
                            <g key={arm}>
                                <Sketch
                                    drawable={sketch.rectangle(lefts[i], base - filled, widths[i], filled, {
                                        fill: COLORS[i],
                                        fillStyle: 'solid',
                                        strokeWidth: 0.8,
                                        roughness: 0.6,
                                        seed: 31 + i,
                                    })}
                                    fill={COLORS[i]}
                                    stroke={COLORS[i]}
                                />
                                <Sketch
                                    drawable={sketch.rectangle(lefts[i], CHART.top, widths[i], plotHeight, {
                                        strokeWidth: 1.5,
                                        roughness: 0.7,
                                        seed: 41 + i,
                                    })}
                                />
                                <text
                                    x={lefts[i] + widths[i] / 2}
                                    y={inside ? base - filled + 15 : base - filled - 6}
                                    textAnchor="middle"
                                    className={`font-mono text-[12px] font-bold ${inside ? 'fill-white' : 'fill-ink'}`}
                                >
                                    {percent(risks[i])}
                                </text>
                                <text
                                    x={lefts[i] + widths[i] / 2}
                                    y={base + 15}
                                    textAnchor="middle"
                                    className="fill-ink font-mono text-[11px]"
                                >
                                    {arm}
                                </text>
                                <text
                                    x={lefts[i] + widths[i] / 2}
                                    y={base + 29}
                                    textAnchor="middle"
                                    className="fill-ink-3 font-mono text-[10px]"
                                >
                                    {count(people[i])} people
                                </text>
                            </g>
                        );
                    })}
                </svg>
            </div>
            <table className="w-full font-mono text-xs text-ink-2 tabular-nums">
                <caption className="sr-only">{title}: expected counts by treatment and outcome</caption>
                <thead>
                    <tr className="text-ink-3">
                        <td />
                        <th scope="col" className="py-0.5 text-right font-normal">
                            success
                        </th>
                        <th scope="col" className="py-0.5 text-right font-normal">
                            no success
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {ARMS.map((arm, i) => (
                        <tr key={arm} className="border-t border-rule">
                            <th scope="row" className="py-0.5 text-left font-normal">
                                {arm}
                            </th>
                            <td className="py-0.5 text-right text-ink">{count(successes[i])}</td>
                            <td className="py-0.5 text-right text-ink">{count(failures[i])}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="text-[13px] leading-snug text-ink-2">
                {oddsRatioLabel}:{' '}
                <span className="font-mono text-xs">
                    ({count(successes[1])} × {count(failures[0])}) / ({count(failures[1])} × {count(successes[0])})
                </span>{' '}
                = <strong className="font-mono text-ink">{ratio(oddsRatio)}</strong>
            </p>
        </figure>
    );
}
