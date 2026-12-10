import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    // Quantiles of the standard normal distribution, and the same quantiles of the data.
    theoretical: ArrayLike<number>;
    observed: ArrayLike<number>;
    description: string;
}

const HEIGHT = 300;
const MARGIN = { top: 14, right: 14, bottom: 40, left: 44 };
// Both axes run over the same range, in standard deviations.
const LIMIT = 3.5;
const TICKS = [-3, -2, -1, 0, 1, 2, 3];

// A normal Q–Q plot: each point pairs a quantile of the data with the same
// quantile of N(0, 1). Points on the diagonal mean the data follow N(0, 1).
export function QQPlot({ theoretical, observed, description }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>(360);
    const size = Math.min(width, 420);
    const x = (value: number) => MARGIN.left + ((value + LIMIT) / (2 * LIMIT)) * (size - MARGIN.left - MARGIN.right);
    const y = (value: number) =>
        HEIGHT - MARGIN.bottom - ((value + LIMIT) / (2 * LIMIT)) * (HEIGHT - MARGIN.top - MARGIN.bottom);
    const clamp = (value: number) => Math.min(LIMIT, Math.max(-LIMIT, value));
    const base = HEIGHT - MARGIN.bottom;

    return (
        <div ref={ref}>
            <svg width={size} height={HEIGHT} role="img" aria-label={description}>
                <Sketch drawable={sketch.line(MARGIN.left, base, size - MARGIN.right, base, { strokeWidth: 1.6 })} />
                <Sketch drawable={sketch.line(MARGIN.left, MARGIN.top, MARGIN.left, base, { strokeWidth: 1.6 })} />
                {TICKS.map((tick) => (
                    <g key={tick}>
                        <text
                            x={x(tick)}
                            y={base + 16}
                            textAnchor="middle"
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {String(tick).replace('-', '−')}
                        </text>
                        <text
                            x={MARGIN.left - 8}
                            y={y(tick) + 4}
                            textAnchor="end"
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {String(tick).replace('-', '−')}
                        </text>
                    </g>
                ))}
                <text
                    x={(MARGIN.left + size - MARGIN.right) / 2}
                    y={HEIGHT - 6}
                    textAnchor="middle"
                    className="fill-ink-2 font-mono text-[11px]"
                >
                    quantile of N(0, 1)
                </text>
                <text
                    transform={`translate(12 ${(MARGIN.top + base) / 2}) rotate(-90)`}
                    textAnchor="middle"
                    className="fill-ink-2 font-mono text-[11px]"
                >
                    quantile of z
                </text>
                <Sketch
                    drawable={sketch.line(x(-LIMIT), y(-LIMIT), x(LIMIT), y(LIMIT), {
                        strokeWidth: 2.2,
                        roughness: 0.6,
                    })}
                    stroke="series-2"
                />
                {Array.from(theoretical, (q, i) => (
                    <circle key={i} cx={x(clamp(q))} cy={y(clamp(observed[i]))} r={2.2} className="fill-series-1" />
                ))}
            </svg>
        </div>
    );
}
