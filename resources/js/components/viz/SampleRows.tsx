import type { Population } from '@/lib/populations';

import { populationScale } from './PopulationChart';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export interface SampleRow {
    // The sample's number, counting from 1.
    number: number;
    values: ArrayLike<number>;
    average: number;
}

interface Props {
    population: Population;
    samples: SampleRow[];
    // The population's mean, drawn through every row.
    mean: number;
}

const ROW = 44;
const TOP = 6;

// Several samples, one per row on the population's axis: each value is a dot
// and each sample's average is a short bar.
export function SampleRows({ population, samples, mean }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const x = populationScale(population, width);
    const height = TOP + samples.length * ROW + 4;
    const show = (value: number) => population.format(value, population.digits);

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={height}
                role="img"
                aria-label={`${samples.length} samples. ${samples
                    .map((sample) => `Sample ${sample.number} has a mean of ${show(sample.average)}.`)
                    .join(' ')} The population's mean is ${show(mean)}.`}
            >
                <Sketch
                    drawable={sketch.line(x(mean), 0, x(mean), height, { strokeWidth: 2, strokeLineDash: [6, 5] })}
                    stroke="gold"
                />
                {samples.map((sample, row) => {
                    const top = TOP + row * ROW;
                    const line = top + 30;

                    return (
                        <g key={sample.number}>
                            <text x={x(population.lo)} y={top + 11} className="fill-ink-2 font-mono text-[12px]">
                                sample {sample.number}: x̄ ={' '}
                                <tspan className="fill-ink font-semibold">{show(sample.average)}</tspan>
                            </text>
                            <line
                                x1={x(population.lo)}
                                x2={x(population.hi)}
                                y1={line}
                                y2={line}
                                className="stroke-rule"
                                strokeWidth={1.5}
                            />
                            {Array.from(sample.values, (value, i) => (
                                <circle
                                    key={i}
                                    cx={x(value)}
                                    cy={line}
                                    r={4.5}
                                    className="fill-series-2 stroke-ink opacity-85"
                                />
                            ))}
                            <Sketch
                                drawable={sketch.line(x(sample.average), line - 12, x(sample.average), line + 12, {
                                    strokeWidth: 3,
                                    roughness: 0.6,
                                })}
                            />
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}
