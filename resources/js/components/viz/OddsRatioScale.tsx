import { ratio } from '@/lib/collapsibility';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    conditional: number;
    marginal: number;
    crude: number;
    // Odds ratios the axis must always include, so it holds still while a slider moves.
    include: number[];
}

const ROW_HEIGHT = 58;
const TOP = 30;
const AXIS = TOP + 3 * ROW_HEIGHT - 12;
const HEIGHT = AXIS + 34;
const MARGIN = { left: 96, right: 30 };
const POWERS_OF_TWO = [1 / 64, 1 / 32, 1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
// Half the width of the longest change label.
const LABEL_HALF = 92;
const FILLS = { 'series-3': 'fill-series-3', gold: 'fill-gold', red: 'fill-red' };

// Three odds ratios on one log scale, one per row, with the change that leads
// from each to the next: noncollapsibility from the conditional to the
// marginal, and confounding from the marginal to the crude.
export function OddsRatioScale({ conditional, marginal, crude, include }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const all = [conditional, marginal, crude, 1, ...include];
    const lo = Math.max(...POWERS_OF_TWO.filter((tick) => tick <= Math.min(...all)), POWERS_OF_TWO[0]);
    const hi = Math.min(...POWERS_OF_TWO.filter((tick) => tick >= Math.max(...all)), POWERS_OF_TWO.at(-1) ?? 512);
    const x = (value: number) =>
        MARGIN.left + (Math.log(value / lo) / Math.log(hi / lo)) * (width - MARGIN.left - MARGIN.right);
    const ticks = POWERS_OF_TWO.filter((tick) => tick >= lo && tick <= hi);
    const every = Math.ceil((ticks.length * 30) / (width - MARGIN.left - MARGIN.right));

    const rows = [
        { name: 'conditional', value: conditional, color: 'series-3' },
        { name: 'marginal', value: marginal, color: 'gold', from: conditional, change: 'noncollapsibility' },
        { name: 'crude', value: crude, color: 'red', from: marginal, change: 'confounding' },
    ] as const;

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`Odds ratios on a log scale. The conditional odds ratio is ${ratio(conditional)}. The marginal odds ratio is ${ratio(marginal)}. The crude odds ratio is ${ratio(crude)}. Noncollapsibility multiplies the conditional odds ratio by ${ratio(marginal / conditional)}. Confounding multiplies the marginal odds ratio by ${ratio(crude / marginal)}.`}
            >
                {ticks.map((tick, i) => (
                    <g key={tick}>
                        <line x1={x(tick)} x2={x(tick)} y1={TOP - 16} y2={AXIS} className="stroke-rule" />
                        {i % every === 0 && (
                            <text
                                x={x(tick)}
                                y={AXIS + 15}
                                textAnchor="middle"
                                className="fill-ink-2 font-mono text-[10px]"
                            >
                                {tick >= 1 ? tick : `1/${1 / tick}`}
                            </text>
                        )}
                    </g>
                ))}
                <Sketch
                    drawable={sketch.line(MARGIN.left - 10, AXIS, width - MARGIN.right + 10, AXIS, {
                        strokeWidth: 1.5,
                    })}
                />
                <text
                    x={(MARGIN.left + width - MARGIN.right) / 2}
                    y={HEIGHT - 4}
                    textAnchor="middle"
                    className="fill-ink-3 font-mono text-[11px]"
                >
                    odds ratio (log scale)
                </text>
                {rows.map((row, i) => {
                    const y = TOP + i * ROW_HEIGHT;
                    const at = x(row.value);
                    const start = 'from' in row ? x(row.from) : at;
                    const middle = (start + at) / 2;
                    const unchanged = 'from' in row && Math.abs(row.value / row.from - 1) < 0.005;
                    // The value is written on the far side of the dot from where the arrow comes.
                    const left = start > at || (start === at && at > width - 90);

                    return (
                        <g key={row.name}>
                            <text x={0} y={y + 4} className="fill-ink font-mono text-[12px]">
                                {row.name}
                            </text>
                            {'from' in row && (
                                <>
                                    <g strokeDasharray="3 4">
                                        <line
                                            x1={start}
                                            x2={start}
                                            y1={y - ROW_HEIGHT + 7}
                                            y2={y}
                                            className="stroke-ink-3"
                                        />
                                    </g>
                                    {!unchanged && (
                                        <Sketch
                                            drawable={sketch.line(start, y, at + (start > at ? 8 : -8), y, {
                                                strokeWidth: 2.4,
                                                roughness: 0.5,
                                                seed: 43 + i,
                                            })}
                                            stroke={row.color}
                                        />
                                    )}
                                    <text
                                        x={
                                            middle + LABEL_HALF > width
                                                ? width - 2
                                                : middle - LABEL_HALF < MARGIN.left
                                                  ? MARGIN.left
                                                  : middle
                                        }
                                        y={y - 12}
                                        textAnchor={
                                            middle + LABEL_HALF > width
                                                ? 'end'
                                                : middle - LABEL_HALF < MARGIN.left
                                                  ? 'start'
                                                  : 'middle'
                                        }
                                        strokeWidth={5}
                                        className="fill-ink-2 stroke-card font-mono text-[11px] [paint-order:stroke]"
                                    >
                                        {unchanged
                                            ? `${row.change}: no change`
                                            : `${row.change} × ${ratio(row.value / row.from)}`}
                                    </text>
                                </>
                            )}
                            <circle
                                cx={at}
                                cy={y}
                                r={6.5}
                                strokeWidth={1.5}
                                className={`stroke-ink ${FILLS[row.color]}`}
                            />
                            <text
                                x={at + (left ? -12 : 12)}
                                y={y + 4}
                                textAnchor={left ? 'end' : 'start'}
                                className="fill-ink font-mono text-[12px] font-bold"
                            >
                                {ratio(row.value)}
                            </text>
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}
