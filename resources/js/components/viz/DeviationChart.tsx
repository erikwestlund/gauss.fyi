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
    height?: number;
}

// Past this many values, the bars drop their labels and pictures.
const LABELED = 25;

const signed = (value: number, places: number) => (value > 0 ? `+${fixed(value, places)}` : fixed(value, places));

// The data turned on its side: each critter in its own column, its value on the
// vertical axis, and a shaded bar from the mean to the value showing its
// deviation. Bars above the mean are blue, bars below it are red.
export function DeviationChart({ critter, values, mean, places, selected, onSelect, height = 340 }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const n = values.length;
    const f = frame(width, height, [0, n], critter.domain, { left: 64, right: 18, top: 26 });
    const band = (f.right - f.left) / n;
    const center = (i: number) => f.left + (i + 0.5) * band;
    const barWidth = Math.max(2, Math.min(18, band * 0.45));
    const labeled = n <= LABELED;
    const idStep = n <= 15 ? 1 : n <= 50 ? 5 : 10;
    const xTicks = Array.from({ length: n }, (_, i) => i).filter((i) => (i + 1) % idStep === 0 || i === 0);
    const unit = (value: number) => `${signed(value, places)} ${critter.unit}`;

    const onKeyDown = (event: KeyboardEvent) => {
        const offset = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
        if (!offset) return;
        event.preventDefault();
        onSelect(Math.min(n - 1, Math.max(0, selected + offset)));
    };

    return (
        <div ref={ref}>
            <svg width={width} height={height} className="overflow-visible select-none" aria-hidden="true">
                <Axes
                    frame={{ ...f, x: (i) => center(i) }}
                    xTicks={xTicks}
                    yTicks={niceTicks(critter.domain)}
                    xLabel={critter.one}
                    yLabel={`${critter.measure} (${critter.unit})`}
                    formatX={(i) => String(i + 1)}
                    formatY={(value) => fixed(value, Number.isInteger(value) ? 0 : critter.digits)}
                />

                {values.map((value, i) => {
                    const deviation = value - mean;
                    const top = Math.min(f.y(value), f.y(mean));
                    const tall = Math.max(1, Math.abs(f.y(value) - f.y(mean)));
                    const tone = deviation >= 0 ? 'series-1' : 'red';
                    const isSelected = i === selected;

                    return (
                        <g key={i} onClick={() => onSelect(i)} className="cursor-pointer">
                            <rect
                                x={center(i) - band / 2}
                                y={f.top}
                                width={band}
                                height={f.bottom - f.top}
                                className={isSelected ? 'fill-paper-2' : 'fill-transparent'}
                            />
                            <rect
                                x={center(i) - barWidth / 2}
                                y={top}
                                width={barWidth}
                                height={tall}
                                className={`fill-${tone} ${isSelected ? 'opacity-70' : 'opacity-35'}`}
                            />
                            <Sketch
                                drawable={sketch.line(center(i), f.y(mean), center(i), f.y(value), {
                                    strokeWidth: isSelected ? 2.4 : 1.6,
                                    roughness: 0.5,
                                })}
                                stroke={tone}
                            />
                            {labeled ? (
                                <g transform={`translate(${center(i)} ${f.y(value) + 4}) scale(0.7)`}>
                                    <Critter id={critter.id} />
                                </g>
                            ) : (
                                <circle cx={center(i)} cy={f.y(value)} r={2.5} className="fill-ink" />
                            )}
                            {labeled && band >= 30 && (
                                <text
                                    x={center(i)}
                                    y={deviation >= 0 ? f.y(value) - 28 : f.y(value) + 16}
                                    textAnchor="middle"
                                    paintOrder="stroke"
                                    strokeWidth={4}
                                    strokeLinejoin="round"
                                    className={`stroke-card font-mono text-[10px] ${isSelected ? 'fill-ink font-bold' : 'fill-ink-2'}`}
                                >
                                    {signed(deviation, places)}
                                </text>
                            )}
                        </g>
                    );
                })}

                <Sketch
                    drawable={sketch.line(f.left, f.y(mean), f.right, f.y(mean), {
                        strokeWidth: 2,
                        roughness: 0.4,
                        disableMultiStroke: true,
                    })}
                    stroke="series-2"
                    dashed
                />
                <text
                    x={f.right}
                    y={f.y(mean) - 6}
                    textAnchor="end"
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
