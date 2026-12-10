import { Sketch, sketch } from './rough';

interface Props {
    height: number;
    average: number;
    // The ruler's range in cm.
    range?: [number, number];
}

const HEIGHT = 240;
const WIDTH = 190;
const TOP = 14;
const BOTTOM = HEIGHT - 16;

// A sketched person beside a height ruler, with the average marked. The ruler
// starts above the floor, so the figure's legs run off the bottom of the scale.
export function PersonFigure({ height, average, range = [140, 190] }: Props) {
    const [lo, hi] = range;
    const y = (cm: number) => BOTTOM - ((cm - lo) / (hi - lo)) * (BOTTOM - TOP);
    const head = Math.max(TOP + 2, y(height));
    const x = 120;
    const ticks = Array.from({ length: Math.floor((hi - lo) / 10) + 1 }, (_, i) => lo + i * 10);

    return (
        <svg
            width={WIDTH}
            height={HEIGHT}
            role="img"
            aria-label={`A person is ${height.toFixed(0)} cm tall. The average is ${average} cm.`}
        >
            <Sketch drawable={sketch.line(40, TOP, 40, BOTTOM, { strokeWidth: 1.6 })} />
            {ticks.map((tick) => (
                <g key={tick}>
                    <Sketch drawable={sketch.line(40, y(tick), 47, y(tick), { strokeWidth: 1.2 })} />
                    <text x={34} y={y(tick) + 4} textAnchor="end" className="fill-ink-2 font-mono text-[10px]">
                        {tick}
                    </text>
                </g>
            ))}
            <Sketch
                drawable={sketch.line(44, y(average), WIDTH - 6, y(average), { strokeWidth: 1.2, roughness: 0.4 })}
                stroke="ink-3"
            />
            <text x={WIDTH - 6} y={y(average) - 4} textAnchor="end" className="fill-ink-3 font-mono text-[10px]">
                average
            </text>

            <Sketch
                drawable={sketch.circle(x, head + 9, 18, { fill: 'pink', fillStyle: 'solid', strokeWidth: 1.6 })}
                fill="pink"
            />
            <Sketch drawable={sketch.line(x, head + 18, x, BOTTOM - 40, { strokeWidth: 2 })} />
            <Sketch drawable={sketch.line(x - 14, head + 34, x + 14, head + 34, { strokeWidth: 2 })} />
            <Sketch drawable={sketch.line(x, BOTTOM - 40, x - 10, BOTTOM, { strokeWidth: 2 })} />
            <Sketch drawable={sketch.line(x, BOTTOM - 40, x + 10, BOTTOM, { strokeWidth: 2 })} />
            <Sketch
                drawable={sketch.line(50, head, x - 12, head, { strokeWidth: 1.2, roughness: 0.4 })}
                stroke="series-2"
            />
            <text x={x + 16} y={head + 4} className="fill-series-2 font-mono text-[12px]">
                {height.toFixed(0)} cm
            </text>
        </svg>
    );
}
