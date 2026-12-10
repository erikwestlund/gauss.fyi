import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export interface Sighting {
    number: number;
    // The individual errors, in arcseconds; they sum to the sighting's miss.
    errors: number[];
}

interface Props {
    sighting?: Sighting;
    // Names for the errors, in order. Errors past the list are labeled by number.
    sources?: string[];
    // Show each error as an arrow in a ledger under the ruler.
    breakdown?: boolean;
}

const SKY = 132;
// Narrow screens stack each source's name over its value.
const NARROW = 480;
const CHAR = 7.2;

// A strip of night sky with the star at its true position and a ruler in
// arcseconds. A sighting is a red cross; with `breakdown`, each error is an
// arrow carrying the running total from the true position to the sighting.
export function SkyRuler({ sighting, sources = [], breakdown = false }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const errors = sighting?.errors ?? [];
    const totals = errors.reduce<number[]>((acc, error) => [...acc, (acc.at(-1) ?? 0) + error], [0]);
    const miss = totals.at(-1) ?? 0;
    const half = Math.max(2, Math.ceil(Math.max(...totals.map(Math.abs)) + 0.25));

    const narrow = width < NARROW;
    const row = narrow ? 36 : 26;
    const labelWidth = breakdown ? (narrow ? 118 : Math.min(190, width * 0.38)) : 0;
    const left = 16 + labelWidth;
    const right = width - 16;
    const x = (value: number) => left + ((value + half) / (2 * half)) * (right - left);
    const rulerY = SKY - 26;
    const height = SKY + (breakdown ? errors.length * row + 34 : 8);
    const sightingText = sighting ? `sighting ${sighting.number}: ${formatSigned(miss)}` : '';
    const sightingX = Math.min(
        Math.max(8, x(miss) - (sightingText.length * CHAR) / 2),
        width - 8 - sightingText.length * CHAR,
    );
    const ticks = Array.from({ length: 2 * half + 1 }, (_, i) => i - half);

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={height}
                role="img"
                aria-label={
                    sighting
                        ? `Sighting ${sighting.number} lands ${formatSigned(miss)} from the star's true position.`
                        : "The star's true position on a ruler marked in arcseconds."
                }
            >
                <rect x={0} y={0} width={width} height={SKY} rx={18} className="fill-sky" />
                {BACKGROUND_STARS.map(([sx, sy], i) => (
                    <circle
                        key={i}
                        cx={sx * width}
                        cy={sy * (rulerY - 20)}
                        r={1.1}
                        className="fill-sky-ink opacity-60"
                    />
                ))}

                <Sketch drawable={sketch.line(left, rulerY, right, rulerY, { strokeWidth: 1.6 })} stroke="sky-ink" />
                {ticks.map((tick) => (
                    <g key={tick}>
                        <Sketch
                            drawable={sketch.line(x(tick), rulerY, x(tick), rulerY + 6, { strokeWidth: 1.2 })}
                            stroke="sky-ink"
                        />
                        <text
                            x={x(tick)}
                            y={rulerY + 19}
                            textAnchor="middle"
                            className="fill-sky-ink font-mono text-[11px] opacity-80"
                        >
                            {tick > 0 ? `+${tick}″` : `${tick}″`}
                        </text>
                    </g>
                ))}

                <Star x={x(0)} y={rulerY - 34} />
                <text x={x(0)} y={16} textAnchor="middle" className="fill-gold font-mono text-[11px]">
                    true position
                </text>

                {sighting && <Cross x={x(miss)} y={rulerY - 12} />}
                {sighting && (
                    <text x={sightingX} y={36} className="fill-red font-mono text-[12px]">
                        {sightingText}
                    </text>
                )}

                {breakdown &&
                    errors.map((error, i) => {
                        const y = SKY + 22 + i * row;
                        const from = x(totals[i]);
                        const to = x(totals[i + 1]);
                        return (
                            <g key={i}>
                                <text x={8} y={narrow ? y - 3 : y + 4} className="fill-ink-2 text-[13px]">
                                    {sources[i] ?? `Source ${i + 1}`}
                                </text>
                                <text
                                    x={narrow ? 8 : labelWidth + 4}
                                    y={narrow ? y + 12 : y + 4}
                                    textAnchor={narrow ? 'start' : 'end'}
                                    className="fill-ink font-mono text-[12px]"
                                >
                                    {formatSigned(error, 2)}
                                </text>
                                <Arrow from={from} to={to} y={y} />
                            </g>
                        );
                    })}
                {breakdown && errors.length > 0 && (
                    <g>
                        <Sketch
                            drawable={sketch.line(x(0), SKY + 8, x(0), height - 10, {
                                strokeWidth: 1,
                                strokeLineDash: [4, 5],
                            })}
                            stroke="gold"
                        />
                        <Sketch
                            drawable={sketch.line(x(miss), SKY + 8, x(miss), height - 10, {
                                strokeWidth: 1,
                                strokeLineDash: [4, 5],
                            })}
                            stroke="red"
                        />
                        <text x={x(miss)} y={height - 0} textAnchor="middle" className="fill-red font-mono text-[11px]">
                            total {formatSigned(miss)}
                        </text>
                    </g>
                )}
            </svg>
        </div>
    );
}

function Arrow({ from, to, y }: { from: number; to: number; y: number }) {
    const direction = Math.sign(to - from) || 1;
    const head = Math.min(6, Math.abs(to - from));

    return (
        <>
            <Sketch drawable={sketch.line(from, y, to, y, { strokeWidth: 2.2, roughness: 0.6 })} stroke="series-1" />
            <Sketch
                drawable={sketch.line(to, y, to - direction * head, y - 4, { strokeWidth: 2, roughness: 0.4 })}
                stroke="series-1"
            />
            <Sketch
                drawable={sketch.line(to, y, to - direction * head, y + 4, { strokeWidth: 2, roughness: 0.4 })}
                stroke="series-1"
            />
        </>
    );
}

function Star({ x, y }: { x: number; y: number }) {
    const points = Array.from({ length: 10 }, (_, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 ? 7 : 16;
        return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)] as [number, number];
    });

    return (
        <Sketch
            drawable={sketch.polygon(points, { fill: 'gold', fillStyle: 'solid', strokeWidth: 1.4 })}
            stroke="sky-ink"
            fill="gold"
        />
    );
}

function Cross({ x, y }: { x: number; y: number }) {
    return (
        <>
            <Sketch drawable={sketch.line(x - 6, y - 6, x + 6, y + 6, { strokeWidth: 2.4 })} stroke="red" />
            <Sketch drawable={sketch.line(x - 6, y + 6, x + 6, y - 6, { strokeWidth: 2.4 })} stroke="red" />
        </>
    );
}

function formatSigned(value: number, digits = 2): string {
    const rounded = value.toFixed(digits);
    return `${value >= 0 ? '+' : '−'}${rounded.replace('-', '')}″`;
}

// Fixed specks for the sky, as fractions of the panel.
const BACKGROUND_STARS: [number, number][] = Array.from({ length: 28 }, (_, i) => {
    const u = (seed: number) => {
        const v = Math.sin(seed) * 43758.5453;
        return v - Math.floor(v);
    };
    return [0.03 + u(i * 1.7) * 0.94, 0.15 + u(i * 3.3) * 0.85];
});
