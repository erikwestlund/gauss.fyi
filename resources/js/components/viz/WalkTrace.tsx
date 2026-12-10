import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    // Signed moves in mm, in order.
    steps: number[];
    // How many of the steps to draw.
    upTo?: number;
    // Vertical half-range in mm; widens to fit the path if needed.
    halfRange?: number;
    format: (value: number) => string;
}

const HEIGHT = 200;
const MARGIN = { top: 12, right: 16, bottom: 30, left: 52 };

// One particle's random walk: time runs left to right, position up and down.
export function WalkTrace({ steps, upTo = steps.length, halfRange = 6, format }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const totals = steps.slice(0, upTo).reduce<number[]>((acc, step) => [...acc, (acc.at(-1) ?? 0) + step], [0]);
    const half = Math.max(halfRange, Math.ceil(Math.max(...totals.map(Math.abs)) + 0.5));
    const x = (i: number) => MARGIN.left + (i / Math.max(1, steps.length)) * (width - MARGIN.left - MARGIN.right);
    const y = (mm: number) => MARGIN.top + ((half - mm) / (2 * half)) * (HEIGHT - MARGIN.top - MARGIN.bottom);
    const points = totals.map((total, i) => [x(i), y(total)] as [number, number]);
    const end = points.at(-1) ?? [x(0), y(0)];

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`After ${upTo} steps the particle is ${format(totals.at(-1) ?? 0)} from where it started.`}
            >
                <Sketch
                    drawable={sketch.line(MARGIN.left, y(0), width - MARGIN.right, y(0), {
                        strokeWidth: 1,
                        roughness: 0.5,
                    })}
                    stroke="ink-3"
                />
                <Sketch
                    drawable={sketch.line(MARGIN.left, MARGIN.top, MARGIN.left, HEIGHT - MARGIN.bottom, {
                        strokeWidth: 1.4,
                    })}
                />
                {[half, 0, -half].map((mm) => (
                    <text
                        key={mm}
                        x={MARGIN.left - 6}
                        y={y(mm) + 4}
                        textAnchor="end"
                        className="fill-ink-2 font-mono text-[10px]"
                    >
                        {mm > 0 ? `+${mm}` : mm} mm
                    </text>
                ))}
                <text
                    x={width - MARGIN.right}
                    y={HEIGHT - 8}
                    textAnchor="end"
                    className="fill-ink-3 font-mono text-[11px]"
                >
                    time →
                </text>
                <text x={MARGIN.left + 4} y={y(0) - 6} className="fill-ink-3 font-mono text-[10px]">
                    start
                </text>
                {points.length > 1 && (
                    <Sketch drawable={sketch.path(points, { strokeWidth: 1.8, roughness: 0.3 })} stroke="series-1" />
                )}
                <circle cx={end[0]} cy={end[1]} r={5} className="fill-series-2 stroke-ink" strokeWidth={1.5} />
            </svg>
        </div>
    );
}
