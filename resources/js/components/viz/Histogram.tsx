import { tickValues } from './DotPile';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    // The first `count` values are counted.
    values: ArrayLike<number>;
    count: number;
    domain: [number, number];
    bins: number;
    // A normal curve with this mean and SD, scaled to the histogram's area.
    curve?: { mean: number; sd: number };
    // The standard normal density on a grid of z values, from the engine.
    bell?: { z: ArrayLike<number>; density: ArrayLike<number> };
    // A dashed vertical line at a value, with a label.
    marker?: { value: number; label: string };
    label: string;
    format?: (tick: number) => string;
    height?: number;
    description: string;
}

const MARGIN = { top: 22, right: 12, bottom: 40, left: 12 };

// Counts of values in equal-width bins, with a sketched outline and an optional normal curve.
export function Histogram(props: Props) {
    const { values, count, domain, bins, curve, bell, marker, label, height = 190, description } = props;
    const format = props.format ?? String;
    const [ref, width] = useWidth<HTMLDivElement>();
    const [lo, hi] = domain;
    const binWidth = (hi - lo) / bins;

    const counts = Array.from({ length: bins }, () => 0);
    for (let i = 0; i < count; i++) {
        const bin = Math.floor((values[i] - lo) / binWidth);
        if (bin >= 0 && bin < bins) counts[bin]++;
    }

    // The curve's height in counts: N × bin width × density.
    const expected = (value: number, z: number, density: number) =>
        curve ? [value, (count * binWidth * density) / curve.sd, z] : [value, 0, z];
    const curvePoints =
        curve && bell
            ? Array.from({ length: bell.z.length }, (_, i) =>
                  expected(curve.mean + bell.z[i] * curve.sd, bell.z[i], bell.density[i]),
              )
            : [];
    const tallest = Math.max(1, ...counts, ...curvePoints.map(([, h]) => h));

    const base = height - MARGIN.bottom;
    const x = (value: number) => MARGIN.left + ((value - lo) / (hi - lo)) * (width - MARGIN.left - MARGIN.right);
    const y = (h: number) => base - (h / (tallest * 1.08)) * (base - MARGIN.top);

    const outline: [number, number][] = [[x(lo), base]];
    counts.forEach((h, bin) => outline.push([x(lo + bin * binWidth), y(h)], [x(lo + (bin + 1) * binWidth), y(h)]));
    outline.push([x(hi), base]);

    const ticks = tickValues(domain).filter((_, i, all) => all.length <= width / 60 || i % 2 === 0);

    return (
        <div ref={ref}>
            <svg width={width} height={height} role="img" aria-label={description}>
                <path
                    d={`M${outline.map(([px, py]) => `${px},${py}`).join('L')}Z`}
                    className="fill-series-1 opacity-20"
                />
                {count > 0 && (
                    <Sketch drawable={sketch.path(outline, { strokeWidth: 1.6, roughness: 0.4 })} stroke="series-1" />
                )}
                {curvePoints.length > 0 && count > 0 && (
                    <Sketch
                        drawable={sketch.curve(
                            curvePoints
                                .filter(([value]) => value >= lo && value <= hi)
                                .map(([value, h]) => [x(value), y(h)] as [number, number]),
                            { strokeWidth: 2.2, roughness: 0.4 },
                        )}
                        stroke="series-2"
                    />
                )}
                <Sketch
                    drawable={sketch.line(MARGIN.left, base + 2, width - MARGIN.right, base + 2, { strokeWidth: 1.6 })}
                />
                {ticks.map((tick) => (
                    <g key={tick}>
                        <Sketch drawable={sketch.line(x(tick), base + 2, x(tick), base + 8, { strokeWidth: 1.2 })} />
                        <text
                            x={x(tick)}
                            y={base + 22}
                            textAnchor="middle"
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {format(tick)}
                        </text>
                    </g>
                ))}
                {marker && marker.value >= lo && marker.value <= hi && (
                    <g>
                        <Sketch
                            drawable={sketch.line(x(marker.value), 16, x(marker.value), base + 2, {
                                strokeWidth: 2,
                                disableMultiStroke: true,
                            })}
                            stroke="gold"
                            dash="6 5"
                        />
                        <text
                            x={x(marker.value) + (x(marker.value) > width / 2 ? -6 : 6)}
                            y={12}
                            textAnchor={x(marker.value) > width / 2 ? 'end' : 'start'}
                            className="fill-gold font-mono text-[12px]"
                        >
                            {marker.label}
                        </text>
                    </g>
                )}
                <text x={width / 2} y={base + 37} textAnchor="middle" className="fill-ink-2 font-mono text-[12px]">
                    {label}
                </text>
            </svg>
        </div>
    );
}
