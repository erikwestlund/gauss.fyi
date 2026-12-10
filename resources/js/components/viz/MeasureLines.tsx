import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export interface MeasureLine {
    name: string;
    // The value in the biomarker-negative and biomarker-positive subgroups.
    strata: [number, number];
    pooled: number;
    // Ratios are placed on a log scale.
    log: boolean;
    format: (value: number) => string;
}

const ROW = { height: 84, line: 46, side: 28 };
// Subgroup labels closer than this are written once.
const MERGE_WITHIN = 44;

// One number line per measure: the two subgroup values, the range between
// them, and the pooled value. A collapsible measure's pooled value is inside
// the range.
export function MeasureLines({ measures }: { measures: MeasureLine[] }) {
    const [ref, width] = useWidth<HTMLDivElement>();

    return (
        <div ref={ref} className="flex flex-col gap-1">
            <p className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-ink-2">
                <span>
                    <Mark kind="negative" /> biomarker-negative
                </span>
                <span>
                    <Mark kind="positive" /> biomarker-positive
                </span>
                <span>
                    <Mark kind="pooled" /> pooled
                </span>
            </p>
            {measures.map((measure, i) => (
                <Line key={measure.name} measure={measure} width={width} seed={i} />
            ))}
        </div>
    );
}

function Line({ measure, width, seed }: { measure: MeasureLine; width: number; seed: number }) {
    const { name, strata, pooled, log, format } = measure;
    const place = (value: number) => (log ? Math.log(value) : value);
    const values = [...strata, pooled].map(place);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    // A measure whose three values coincide sits in the middle of its line.
    const pad = hi - lo > 1e-9 ? 0.18 * (hi - lo) : 1;
    const x = (value: number) =>
        ROW.side + ((place(value) - (lo - pad)) / (hi - lo + 2 * pad)) * (width - 2 * ROW.side);
    const [negative, positive] = strata.map(x);
    const merged = Math.abs(negative - positive) < MERGE_WITHIN;
    const inside = pooled >= Math.min(...strata) - 1e-9 && pooled <= Math.max(...strata) + 1e-9;

    return (
        <svg
            width={width}
            height={ROW.height}
            role="img"
            aria-label={`${name}: ${format(strata[0])} in the biomarker-negative subgroup, ${format(strata[1])} in the biomarker-positive subgroup, and ${format(pooled)} pooled. The pooled value is ${inside ? 'within' : 'outside'} the range of the subgroup values.`}
        >
            <text x={0} y={12} className="fill-ink font-sans text-[13px] font-bold">
                {name}
            </text>
            <Sketch
                drawable={sketch.line(8, ROW.line, width - 8, ROW.line, {
                    strokeWidth: 1.2,
                    roughness: 0.5,
                    seed: 3 + seed,
                })}
                stroke="ink-3"
            />
            {!merged && (
                <Sketch
                    drawable={sketch.line(
                        Math.min(negative, positive),
                        ROW.line,
                        Math.max(negative, positive),
                        ROW.line,
                        {
                            strokeWidth: 5,
                            roughness: 0.6,
                            seed: 9 + seed,
                        },
                    )}
                    stroke="ink-2"
                />
            )}
            <circle cx={negative} cy={ROW.line} r={6} strokeWidth={2} className="fill-card stroke-ink" />
            <circle cx={positive} cy={ROW.line} r={merged ? 3 : 6} className="fill-ink" />
            {merged ? (
                <text
                    x={(negative + positive) / 2}
                    y={ROW.line - 13}
                    textAnchor="middle"
                    className="fill-ink font-mono text-[11px]"
                >
                    {strata[0] === strata[1] || format(strata[0]) === format(strata[1])
                        ? `${format(strata[0])} in both`
                        : `${format(strata[0])} and ${format(strata[1])}`}
                </text>
            ) : (
                strata.map((value, i) => (
                    <text
                        key={i}
                        x={[negative, positive][i]}
                        y={ROW.line - 13}
                        textAnchor="middle"
                        className="fill-ink font-mono text-[11px]"
                    >
                        {format(value)}
                    </text>
                ))
            )}
            <Diamond x={x(pooled)} y={ROW.line} />
            <text
                x={x(pooled)}
                y={ROW.line + 25}
                textAnchor="middle"
                className="fill-ink font-mono text-[11px] font-bold"
            >
                {format(pooled)}
            </text>
        </svg>
    );
}

function Diamond({ x, y, size = 8 }: { x: number; y: number; size?: number }) {
    return (
        <polygon
            points={`${x},${y - size} ${x + size},${y} ${x},${y + size} ${x - size},${y}`}
            strokeWidth={1.5}
            className="fill-gold stroke-ink"
        />
    );
}

function Mark({ kind }: { kind: 'negative' | 'positive' | 'pooled' }) {
    return (
        <svg width={14} height={14} viewBox="0 0 14 14" className="inline-block align-[-2px]" aria-hidden="true">
            {kind === 'pooled' ? (
                <Diamond x={7} y={7} size={6} />
            ) : (
                <circle
                    cx={7}
                    cy={7}
                    r={5}
                    strokeWidth={2}
                    className={kind === 'negative' ? 'fill-card stroke-ink' : 'fill-ink stroke-ink'}
                />
            )}
        </svg>
    );
}
