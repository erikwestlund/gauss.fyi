import type { KeyboardEvent } from 'react';

import { type Critter as CritterInfo, fixed } from '@/lib/spread';

import { Axes, frame } from './chart';
import { Critter } from './Critters';
import { niceTicks } from './CritterLine';
import { Sketch, sketch } from './rough';
import { SpreadBand } from './SpreadBand';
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
    // Shows each squared deviation as a bar from zero instead of the signed deviation from the mean.
    squared?: boolean;
    // Shades a band this far either side of the mean, such as one standard deviation.
    band?: { spread: number; label: string };
}

// Past this many values, the critters are drawn as dots.
const LABELED = 25;
const TOP = 26;
const BOTTOM = 44;

// A unit squared: "kg²", "(cm/min)²".
export const squareUnit = (unit: string) => (/[/ ]/.test(unit) ? `(${unit})²` : `${unit}²`);

const signed = (value: number, places: number) => (value > 0 ? `+${fixed(value, places)}` : fixed(value, places));

// Each critter in its own row, numbered down the side, with its value along
// the same horizontal scale as the number line and a shaded bar from the mean
// to the value showing its deviation. Bars right of the mean are blue, bars
// left of it are red. With `squared`, each bar instead runs from zero to the
// squared deviation, all on one side, in gold.
export function DeviationChart(props: Props) {
    const { critter, values, mean, places, selected, onSelect, sorted = false, squared = false, band } = props;
    // A band's label and arrow need room above the rows.
    const top = band && !squared ? 58 : TOP;
    const [ref, width] = useWidth<HTMLDivElement>();
    const n = values.length;
    const row = n <= 10 ? 40 : n <= 25 ? 28 : n <= 50 ? 20 : 16;
    const height = top + n * row + BOTTOM;
    const deviation = (i: number) => values[i] - mean;
    // What each bar measures, and the point it starts from.
    const measure = (i: number) => (squared ? deviation(i) ** 2 : values[i]);
    const largest = Math.max(...values.map((_, i) => deviation(i) ** 2));
    const domain: [number, number] = squared ? [0, largest > 0 ? largest * 1.08 : 1] : critter.domain;
    const f = frame(width, height, domain, [0, n], { left: 52, right: 24, top, bottom: BOTTOM });
    const anchor = squared ? f.x(0) : f.x(mean);
    const label = (i: number) => (squared ? fixed(deviation(i) ** 2, places) : signed(deviation(i), places));
    // The row each critter sits in, and the critter in each row.
    const order = Array.from({ length: n }, (_, i) => i);
    if (sorted) order.sort((a, b) => measure(a) - measure(b) || a - b);
    const rowOf = Array.from({ length: n }, () => 0);
    order.forEach((index, r) => (rowOf[index] = r));
    const rowMiddle = (r: number) => top + (r + 0.5) * row;
    const middle = (i: number) => rowMiddle(rowOf[i]);
    const barHeight = Math.max(2, Math.min(18, row * 0.45));
    const labeled = n <= LABELED;
    const icon = Math.min(0.8, row / 42);
    // Room between a value's mark and its label.
    const gap = labeled ? 16 : 7;
    const idStep = n <= 25 ? 1 : n <= 50 ? 5 : 10;
    const yTicks = Array.from({ length: n }, (_, i) => i).filter((i) => (i + 1) % idStep === 0 || i === 0);
    const unit = (value: number) => `${signed(value, places)} ${critter.unit}`;
    // A label sits past the end of its bar, away from where the bar starts,
    // unless it would run into the axis or the edge; then it sits on the
    // bar's other side. `true` puts it to the right.
    const labelRight = (i: number) => {
        const end = f.x(measure(i));
        const room = gap + label(i).length * 6.7;
        const away = end >= anchor;

        return away ? end + room <= width : end - room < f.left + 4;
    };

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
                    xTicks={niceTicks(domain)}
                    yTicks={yTicks}
                    xLabel={
                        squared
                            ? `squared deviation (${squareUnit(critter.unit)})`
                            : `${critter.measure} (${critter.unit})`
                    }
                    yLabel={critter.one}
                    formatX={(value) => (Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4))))}
                    formatY={(r) => String(order[r] + 1)}
                />

                {band && !squared && (
                    <SpreadBand
                        scale={{
                            x: f.x,
                            baseline: f.bottom,
                            top: top - 4,
                            left: f.left,
                            right: f.right,
                        }}
                        center={mean}
                        spread={band.spread}
                        label={band.label}
                    />
                )}

                {values.map((_, i) => {
                    const end = f.x(measure(i));
                    const left = Math.min(end, anchor);
                    const wide = Math.max(1, Math.abs(end - anchor));
                    const tone = squared ? 'gold' : deviation(i) >= 0 ? 'series-1' : 'red';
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
                                drawable={sketch.line(anchor, y, end, y, {
                                    strokeWidth: isSelected ? 2.4 : 1.6,
                                    roughness: 0.5,
                                })}
                                stroke={tone}
                            />
                            {labeled ? (
                                <g transform={`translate(${end} ${y + 13 * icon}) scale(${icon})`}>
                                    <Critter id={critter.id} />
                                </g>
                            ) : (
                                <circle cx={end} cy={y} r={2.5} className="fill-ink" />
                            )}
                            <text
                                x={labelRight(i) ? end + gap : end - gap}
                                y={y + 4}
                                textAnchor={labelRight(i) ? 'start' : 'end'}
                                paintOrder="stroke"
                                strokeWidth={4}
                                strokeLinejoin="round"
                                className={`stroke-card font-mono ${labeled ? 'text-[11px]' : 'text-[10px]'} ${isSelected ? 'fill-ink font-bold' : 'fill-ink-2'}`}
                            >
                                {label(i)}
                            </text>
                        </g>
                    );
                })}

                {!squared && (
                    <>
                        <Sketch
                            drawable={sketch.line(f.x(mean), top - 8, f.x(mean), f.bottom, {
                                strokeWidth: 2,
                                roughness: 0.4,
                                disableMultiStroke: true,
                            })}
                            stroke="series-3"
                            dashed
                        />
                        <text
                            x={f.x(mean)}
                            y={top - 12}
                            textAnchor="middle"
                            paintOrder="stroke"
                            strokeWidth={5}
                            strokeLinejoin="round"
                            className="fill-series-3 stroke-card text-[12px] font-semibold"
                        >
                            mean = {fixed(mean, places)}
                        </text>
                    </>
                )}
            </svg>
            <div
                role="slider"
                tabIndex={0}
                aria-label={`Which ${critter.one} to work out`}
                aria-valuemin={1}
                aria-valuemax={n}
                aria-valuenow={selected + 1}
                aria-valuetext={`${critter.one} ${selected + 1}: ${fixed(values[selected] ?? 0, critter.digits)} ${critter.unit}, ${squared ? `squared deviation ${label(selected)} ${squareUnit(critter.unit)}` : `deviation ${unit((values[selected] ?? 0) - mean)}`}`}
                onKeyDown={onKeyDown}
                className="sr-only focus:not-sr-only focus:block focus:text-center focus:font-mono focus:text-xs focus:text-ink-2"
            >
                {critter.one} {selected + 1}:{' '}
                {squared
                    ? `squared deviation ${label(selected)} ${squareUnit(critter.unit)}`
                    : `deviation ${unit((values[selected] ?? 0) - mean)}`}
            </div>
        </div>
    );
}
