import { memo } from 'react';

import { fixed, formatOdds, logistic, logit, oddsOf } from '@/lib/logit';

import { Dot, Track, type TrackKey, stepValue } from './chart';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export type ScaleId = 'probability' | 'odds' | 'logOdds';

interface Props {
    // A probability from 0 to 1.
    p: number;
    onChange: (p: number) => void;
    // Which scales to draw, from top to bottom.
    scales: ScaleId[];
    // Also mark the complementary probability, 1 − p.
    complement?: boolean;
}

// The odds axis stops here. Larger odds are drawn at its right end.
const ODDS_MAX = 10;
const LOG_ODDS_MAX = 7;
const ROW = 122;
const AXIS = 46;
const PAD = 18;
// The probabilities joined across the scales by gray lines.
const LANDMARKS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

interface Scale {
    name: string;
    min: number;
    max: number;
    ticks: number[];
    // Ticks that carry a label when the chart is narrow.
    major: (tick: number) => boolean;
    of: (p: number) => number;
    toP: (value: number) => number;
    format: (value: number) => string;
    step: number;
    page: number;
    // Whether values run past each end of the axis.
    open: [boolean, boolean];
}

const SCALES: Record<ScaleId, Scale> = {
    probability: {
        name: 'probability',
        min: 0,
        max: 1,
        ticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
        major: (tick) => Math.round(tick * 10) % 5 === 0,
        of: (p) => p,
        toP: (value) => Math.round(value * 100) / 100,
        format: formatProbability,
        step: 0.01,
        page: 0.1,
        open: [false, false],
    },
    odds: {
        name: 'odds',
        min: 0,
        max: ODDS_MAX,
        ticks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        major: (tick) => tick % 5 === 0 || tick === 1,
        of: oddsOf,
        toP: (odds) => odds / (1 + odds),
        format: formatOdds,
        step: 0.1,
        page: 1,
        open: [false, true],
    },
    logOdds: {
        name: 'log-odds',
        min: -LOG_ODDS_MAX,
        max: LOG_ODDS_MAX,
        ticks: [-6, -4, -2, 0, 2, 4, 6],
        major: (tick) => tick % 4 === 0,
        of: logit,
        toP: logistic,
        format: (value) => fixed(value, 3),
        step: 0.1,
        page: 1,
        open: [true, true],
    },
};

// Two decimals for a round probability and three for one in between.
export function formatProbability(p: number): string {
    return Math.abs(p * 100 - Math.round(p * 100)) < 1e-9 ? p.toFixed(2) : p.toFixed(3);
}

// One value on up to three linked scales: probability, odds, and log-odds.
// Each scale is a slider, so a drag or the arrow keys on any of them move the
// same value on all of them.
export function LogitScales({ p, onChange, scales, complement = false }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const left = PAD;
    const right = width - PAD;
    const height = scales.length * ROW - 46;
    const narrow = width < 480;

    const place = (scale: Scale, value: number) => {
        const clamped = Math.min(scale.max, Math.max(scale.min, value));

        return left + ((clamped - scale.min) / (scale.max - scale.min)) * (right - left);
    };
    const rowTop = (row: number) => row * ROW;
    const axisY = (row: number) => rowTop(row) + AXIS;

    // A line from one scale to the next for the same probability.
    const connector = (value: number, row: number) => {
        const from = SCALES[scales[row]];
        const to = SCALES[scales[row + 1]];

        return {
            x1: place(from, from.of(value)),
            y1: axisY(row) + 28,
            x2: place(to, to.of(value)),
            y2: axisY(row + 1) - 24,
        };
    };

    const marks = complement && p !== 0.5 ? [1 - p, p] : [p];

    return (
        <div ref={ref} className="relative" style={{ height }}>
            <svg width={width} height={height} className="absolute inset-0" aria-hidden="true">
                {scales.slice(0, -1).map((id, row) => (
                    <g key={id}>
                        {LANDMARKS.map((value) => (
                            <line key={value} {...connector(value, row)} className="stroke-ink-3/45" strokeWidth={1} />
                        ))}
                        {marks.map((value) => (
                            <line
                                key={value === p ? 'value' : 'complement'}
                                {...connector(value, row)}
                                className={value === p ? 'stroke-series-2' : 'stroke-series-1'}
                                strokeWidth={value === p ? 2.2 : 1.6}
                            />
                        ))}
                    </g>
                ))}
                {scales.map((id, row) => {
                    const scale = SCALES[id];
                    const y = axisY(row);
                    const at = place(scale, scale.of(p));
                    const mirror = place(scale, scale.of(1 - p));
                    const showMirror = complement && Math.abs(mirror - at) > 1;

                    return (
                        <g key={id}>
                            <text x={left} y={rowTop(row) + 10} className="fill-ink font-mono text-[12px] font-bold">
                                {scale.name}
                            </text>
                            <AxisLine left={left} right={right} y={y} open={scale.open} />
                            {scale.ticks.map((tick) => (
                                <g key={tick}>
                                    <line
                                        x1={place(scale, tick)}
                                        x2={place(scale, tick)}
                                        y1={y - 4}
                                        y2={y + 5}
                                        className="stroke-ink"
                                        strokeWidth={1.3}
                                    />
                                    {(!narrow || scale.major(tick)) && (
                                        <text
                                            x={place(scale, tick)}
                                            y={y + 20}
                                            textAnchor="middle"
                                            className="fill-ink-2 font-mono text-[11px]"
                                        >
                                            {id === 'logOdds' ? fixed(tick, 0) : tick}
                                        </text>
                                    )}
                                </g>
                            ))}
                            {showMirror && (
                                <>
                                    <Dot x={mirror} y={y} color="series-1" size={12} />
                                    {Math.abs(mirror - at) > 64 && (
                                        <ValueLabel
                                            x={mirror}
                                            y={y - 13}
                                            width={width}
                                            text={scale.format(scale.of(1 - p))}
                                            tone="fill-series-1"
                                        />
                                    )}
                                </>
                            )}
                            <Dot x={at} y={y} />
                            <ValueLabel
                                x={at}
                                y={y - 13}
                                width={width}
                                text={scale.format(scale.of(p))}
                                tone="fill-ink font-bold"
                            />
                        </g>
                    );
                })}
            </svg>
            {scales.map((id, row) => {
                const scale = SCALES[id];
                const value = scale.of(p);
                const onKey = (key: TrackKey) => {
                    const from = Math.min(scale.max, Math.max(scale.min, value));
                    const moved = stepValue(from, key, scale);
                    onChange(Math.min(1, Math.max(0, scale.toP(moved))));
                };

                return (
                    <Track
                        key={id}
                        label={`Value on the ${scale.name} scale`}
                        style={{ left, width: right - left, top: axisY(row) - 22, height: 46 }}
                        value={Number.isFinite(value) ? Math.min(scale.max, value) : scale.max}
                        min={scale.min}
                        max={scale.max}
                        valueText={
                            id === 'probability'
                                ? `probability ${formatProbability(p)}`
                                : `${scale.name} ${scale.format(value)}, probability ${formatProbability(p)}`
                        }
                        onDrag={(fraction) =>
                            onChange(
                                Math.min(1, Math.max(0, scale.toP(scale.min + fraction * (scale.max - scale.min)))),
                            )
                        }
                        onKey={onKey}
                        hint={`The arrow keys change the ${scale.name} by ${scale.step}. Page Up and Page Down change the ${scale.name} by ${scale.page}.`}
                    />
                );
            })}
        </div>
    );
}

interface AxisLineProps {
    left: number;
    right: number;
    y: number;
    open: [boolean, boolean];
}

// An axis, with an arrowhead at each end where the values continue.
function AxisLine({ left, right, y, open }: AxisLineProps) {
    const head = (x: number, direction: 1 | -1) => (
        <path
            d={`M${x - direction * 7},${y - 5}L${x + direction * 3},${y}L${x - direction * 7},${y + 5}`}
            className="fill-none stroke-ink"
            strokeWidth={1.6}
            strokeLinecap="round"
        />
    );

    return (
        <g>
            <Sketch
                drawable={sketch.line(left - (open[0] ? 10 : 0), y, right + (open[1] ? 10 : 0), y, {
                    strokeWidth: 1.8,
                    roughness: 0.6,
                })}
            />
            {open[0] && head(left - 11, -1)}
            {open[1] && head(right + 11, 1)}
        </g>
    );
}

interface ValueLabelProps {
    x: number;
    y: number;
    width: number;
    text: string;
    tone: string;
}

// A value above its point, kept inside the chart at both ends.
function ValueLabel({ x, y, width, text, tone }: ValueLabelProps) {
    const half = text.length * 3.8 + 2;
    const at = Math.min(width - half, Math.max(half, x));

    return (
        <text x={at} y={y} textAnchor="middle" className={`${tone} font-mono text-[12px]`}>
            {text}
        </text>
    );
}

const GRID_DOT = 15;

interface HundredProps {
    // How many of the 100 dots are filled.
    filled: number;
}

// 100 dots, the first `filled` of them colored: a probability as a share of 100 trials.
export function Hundred({ filled }: HundredProps) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const columns = width < 420 ? 10 : 20;
    const rows = 100 / columns;
    const gap = Math.min(26, (width - 2 * PAD) / columns);
    const size = Math.min(GRID_DOT, gap - 5);
    const height = rows * gap + 6;
    const offset = (width - columns * gap) / 2;

    return (
        <div ref={ref} className="relative" style={{ height }}>
            <svg
                width={width}
                height={height}
                className="absolute inset-0"
                role="img"
                aria-label={`${filled} of 100 dots are filled and ${100 - filled} are empty.`}
            >
                {Array.from({ length: 100 }, (_, i) => (
                    <GridDot
                        key={i}
                        x={offset + ((i % columns) + 0.5) * gap}
                        y={3 + (Math.floor(i / columns) + 0.5) * gap}
                        size={size}
                        filled={i < filled}
                        seed={i + 1}
                    />
                ))}
            </svg>
        </div>
    );
}

interface GridDotProps {
    x: number;
    y: number;
    size: number;
    filled: boolean;
    seed: number;
}

// Memoized so a drag redraws only the dots that change.
const GridDot = memo(function GridDot({ x, y, size, filled, seed }: GridDotProps) {
    return (
        <Sketch
            drawable={sketch.circle(x, y, size, {
                fill: filled ? 'fill' : undefined,
                fillStyle: 'solid',
                strokeWidth: 1.2,
                roughness: 0.6,
                seed,
            })}
            stroke={filled ? 'ink' : 'ink-3'}
            fill="series-2"
        />
    );
});
