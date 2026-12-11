import type { KeyboardEvent } from 'react';

import { type Critter as CritterInfo, fixed } from '@/lib/spread';

import { Axes, frame } from './chart';
import { Critter } from './Critters';
import { niceTicks } from './CritterLine';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    critter: CritterInfo;
    values: number[];
    mean: number;
    // Decimal places for the mean and the deviations.
    places: number;
    // The critter whose deviation is worked out, highlighted in the chart.
    selected: number;
    onSelect: (index: number) => void;
    // Lists the rows from the smallest value to the largest, keeping each critter's number.
    sorted?: boolean;
}

// Past this many values, the critters are drawn as dots.
const LABELED = 25;
const TOP = 26;
const BOTTOM = 44;

const signed = (value: number, places: number) => (value > 0 ? `+${fixed(value, places)}` : fixed(value, places));

// Each critter in its own row, numbered down the side, with its value along
// the same horizontal scale as the number line and a shaded bar from the mean
// to the value showing its deviation. Bars right of the mean are blue, bars
// left of it are red.
export function DeviationChart({ critter, values, mean, places, selected, onSelect, sorted = false }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const n = values.length;
    const row = n <= 10 ? 40 : n <= 25 ? 28 : n <= 50 ? 20 : 16;
    const height = TOP + n * row + BOTTOM;
    const f = frame(width, height, critter.domain, [0, n], { left: 52, right: 24, top: TOP, bottom: BOTTOM });
    // The row each critter sits in, and the critter in each row.
    const order = Array.from({ length: n }, (_, i) => i);
    if (sorted) order.sort((a, b) => values[a] - values[b] || a - b);
    const rowOf = Array.from({ length: n }, () => 0);
    order.forEach((index, r) => (rowOf[index] = r));
    const rowMiddle = (r: number) => TOP + (r + 0.5) * row;
    const middle = (i: number) => rowMiddle(rowOf[i]);
    const barHeight = Math.max(2, Math.min(18, row * 0.45));
    const labeled = n <= LABELED;
    const icon = Math.min(0.8, row / 42);
    // Room between a value's mark and its label.
    const gap = labeled ? 16 : 7;
    const idStep = n <= 25 ? 1 : n <= 50 ? 5 : 10;
    const yTicks = Array.from({ length: n }, (_, i) => i).filter((i) => (i + 1) % idStep === 0 || i === 0);
    const unit = (value: number) => `${signed(value, places)} ${critter.unit}`;
    // A label sits past the end of its bar, away from the mean, unless it
    // would run into the axis; then it sits on the bar's other side.
    const labelWidth = (deviation: number) => signed(deviation, places).length * 6.7;
    const outward = (deviation: number) =>
        deviation >= 0
            ? f.x(mean + deviation) + gap + labelWidth(deviation) <= width
            : f.x(mean + deviation) - gap - labelWidth(deviation) < f.left + 4;

    const onKeyDown = (event: KeyboardEvent) => {
        const offset = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
        if (!offset) return;
        event.preventDefault();
        onSelect(order[Math.min(n - 1, Math.max(0, rowOf[selected] + offset))]);
    };

    return (
        <div ref={ref}>
            <svg width={width} height={height} className="overflow-visible select-none" aria-hidden="true">
                <Axes
                    frame={{ ...f, y: rowMiddle }}
                    xTicks={niceTicks(critter.domain)}
                    yTicks={yTicks}
                    xLabel={`${critter.measure} (${critter.unit})`}
                    yLabel={critter.one}
                    formatX={(value) => fixed(value, Number.isInteger(value) ? 0 : critter.digits)}
                    formatY={(r) => String(order[r] + 1)}
                />

                {values.map((value, i) => {
                    const deviation = value - mean;
                    const left = Math.min(f.x(value), f.x(mean));
                    const wide = Math.max(1, Math.abs(f.x(value) - f.x(mean)));
                    const tone = deviation >= 0 ? 'series-1' : 'red';
                    const isSelected = i === selected;
                    const y = middle(i);

                    return (
                        <g key={i} onClick={() => onSelect(i)} className="cursor-pointer">
                            <rect
                                x={f.left}
                                y={y - row / 2}
                                width={f.right - f.left}
                                height={row}
                                className={isSelected ? 'fill-paper-2' : 'fill-transparent'}
                            />
                            <rect
                                x={left}
                                y={y - barHeight / 2}
                                width={wide}
                                height={barHeight}
                                className={`fill-${tone} ${isSelected ? 'opacity-70' : 'opacity-35'}`}
                            />
                            <Sketch
                                drawable={sketch.line(f.x(mean), y, f.x(value), y, {
                                    strokeWidth: isSelected ? 2.4 : 1.6,
                                    roughness: 0.5,
                                })}
                                stroke={tone}
                            />
                            {labeled ? (
                                <g transform={`translate(${f.x(value)} ${y + 13 * icon}) scale(${icon})`}>
                                    <Critter id={critter.id} />
                                </g>
                            ) : (
                                <circle cx={f.x(value)} cy={y} r={2.5} className="fill-ink" />
                            )}
                            <text
                                x={outward(deviation) ? f.x(value) + gap : f.x(value) - gap}
                                y={y + 4}
                                textAnchor={outward(deviation) ? 'start' : 'end'}
                                paintOrder="stroke"
                                strokeWidth={4}
                                strokeLinejoin="round"
                                className={`stroke-card font-mono ${labeled ? 'text-[11px]' : 'text-[10px]'} ${isSelected ? 'fill-ink font-bold' : 'fill-ink-2'}`}
                            >
                                {signed(deviation, places)}
                            </text>
                        </g>
                    );
                })}

                <Sketch
                    drawable={sketch.line(f.x(mean), TOP - 8, f.x(mean), f.bottom, {
                        strokeWidth: 2,
                        roughness: 0.4,
                        disableMultiStroke: true,
                    })}
                    stroke="series-2"
                    dashed
                />
                <text
                    x={f.x(mean)}
                    y={TOP - 12}
                    textAnchor="middle"
                    paintOrder="stroke"
                    strokeWidth={5}
                    strokeLinejoin="round"
                    className="fill-series-2 stroke-card text-[12px] font-semibold"
                >
                    mean {fixed(mean, places)}
                </text>
            </svg>
            <div
                role="slider"
                tabIndex={0}
                aria-label={`Which ${critter.one} to work out`}
                aria-valuemin={1}
                aria-valuemax={n}
                aria-valuenow={selected + 1}
                aria-valuetext={`${critter.one} ${selected + 1}: ${fixed(values[selected] ?? 0, critter.digits)} ${critter.unit}, deviation ${unit((values[selected] ?? 0) - mean)}`}
                onKeyDown={onKeyDown}
                className="sr-only focus:not-sr-only focus:block focus:text-center focus:font-mono focus:text-xs focus:text-ink-2"
            >
                {critter.one} {selected + 1}: deviation {unit((values[selected] ?? 0) - mean)}
            </div>
        </div>
    );
}
