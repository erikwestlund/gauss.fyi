import type { ReactNode } from 'react';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

// A theme color name that both Sketch and the text classes below understand.
export type Tone = 'ink' | 'ink-2' | 'ink-3' | 'series-1' | 'series-2' | 'series-3' | 'gold';

export interface PlotLine {
    points: [number, number][];
    tone: Tone;
    dashed?: boolean;
    width?: number;
    // Straight segments between the points, for outlines with corners.
    straight?: boolean;
}

export interface PlotArea {
    // The outline's points. The area is closed down to the x axis.
    points: [number, number][];
    tone: Tone;
}

export interface PlotMark {
    value: number;
    label: string;
    tone: Tone;
}

export interface PlotPoint {
    x: number;
    y: number;
    tone: Tone;
    label?: string;
}

interface Props {
    xDomain: [number, number];
    yDomain: [number, number];
    xTicks: number[];
    yTicks?: number[];
    xLabel?: string;
    yLabel?: string;
    formatX?: (value: number) => string;
    formatY?: (value: number) => string;
    lines?: PlotLine[];
    areas?: PlotArea[];
    // Dashed vertical and horizontal reference lines with labels.
    verticals?: PlotMark[];
    horizontals?: PlotMark[];
    points?: PlotPoint[];
    // A bracket between two y values at one x, labeled with the gap between them.
    gap?: { x: number; from: number; to: number; label: string };
    height?: number;
    description: string;
    // Extra SVG drawn over the plot, given the two scales.
    children?: (x: (value: number) => number, y: (value: number) => number) => ReactNode;
}

const TEXT: Record<Tone, string> = {
    ink: 'fill-ink',
    'ink-2': 'fill-ink-2',
    'ink-3': 'fill-ink-3',
    'series-1': 'fill-series-1',
    'series-2': 'fill-series-2',
    'series-3': 'fill-series-3',
    gold: 'fill-gold',
};

// Approximate width of a 12px monospace character, for keeping labels inside the chart.
const CHAR = 7.3;

// A hand-drawn chart of lines, filled areas, and labeled reference lines on
// numeric axes. Every chart on the marginalization page that is not made of
// dots is one of these.
export function LinePlot(props: Props) {
    const { xDomain, yDomain, xTicks, yTicks = [], xLabel, yLabel, height = 280, description } = props;
    const { lines = [], areas = [], verticals = [], horizontals = [], points = [], gap } = props;
    const formatX = props.formatX ?? String;
    const formatY = props.formatY ?? String;
    const [ref, width] = useWidth<HTMLDivElement>();

    const margin = {
        top: 14 + verticals.length * 14,
        right: 14,
        bottom: xLabel ? 46 : 30,
        left: yTicks.length ? 44 : 12,
    };
    const base = height - margin.bottom;
    const x = (value: number) =>
        margin.left + ((value - xDomain[0]) / (xDomain[1] - xDomain[0])) * (width - margin.left - margin.right);
    const y = (value: number) => base - ((value - yDomain[0]) / (yDomain[1] - yDomain[0])) * (base - margin.top);
    const px = (list: [number, number][]) => list.map(([a, b]) => [x(a), y(b)] as [number, number]);

    return (
        <div ref={ref}>
            <svg width={width} height={height} role="img" aria-label={description}>
                {areas.map((area, i) => (
                    <polygon
                        key={i}
                        points={[
                            ...px(area.points),
                            [x(area.points[area.points.length - 1][0]), base],
                            [x(area.points[0][0]), base],
                        ]
                            .map((point) => point.join(','))
                            .join(' ')}
                        className={`${TEXT[area.tone]} opacity-20`}
                    />
                ))}
                {yTicks.map((tick) => (
                    <g key={tick}>
                        <line
                            x1={margin.left}
                            x2={width - margin.right}
                            y1={y(tick)}
                            y2={y(tick)}
                            className="stroke-rule"
                            strokeWidth={1}
                        />
                        <text
                            x={margin.left - 7}
                            y={y(tick) + 4}
                            textAnchor="end"
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {formatY(tick)}
                        </text>
                    </g>
                ))}
                {yLabel && (
                    <text x={margin.left} y={margin.top - 5} className="fill-ink-2 font-mono text-[11px]">
                        {yLabel}
                    </text>
                )}
                <Sketch
                    drawable={sketch.line(margin.left, base + 2, width - margin.right, base + 2, { strokeWidth: 1.6 })}
                />
                {xTicks.map((tick) => (
                    <g key={tick}>
                        <Sketch drawable={sketch.line(x(tick), base + 2, x(tick), base + 8, { strokeWidth: 1.2 })} />
                        <text
                            x={x(tick)}
                            y={base + 23}
                            textAnchor="middle"
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {formatX(tick)}
                        </text>
                    </g>
                ))}
                {xLabel && (
                    <text
                        x={(margin.left + width - margin.right) / 2}
                        y={height - 4}
                        textAnchor="middle"
                        className="fill-ink-2 font-mono text-[11px]"
                    >
                        {xLabel}
                    </text>
                )}
                {lines.map((line, i) => {
                    const options = {
                        strokeWidth: line.width ?? 2.2,
                        roughness: 0.45,
                        seed: i + 11,
                        disableMultiStroke: line.dashed,
                    };
                    const drawable = line.straight
                        ? sketch.path(px(line.points), options)
                        : sketch.curve(px(line.points), options);

                    return <Sketch key={i} drawable={drawable} stroke={line.tone} dashed={line.dashed} />;
                })}
                {horizontals.map((mark, i) => (
                    <g key={`h${i}`}>
                        <Sketch
                            drawable={sketch.line(margin.left, y(mark.value), width - margin.right, y(mark.value), {
                                strokeWidth: 1.8,
                                disableMultiStroke: true,
                                seed: i + 3,
                            })}
                            stroke={mark.tone}
                            dashed
                        />
                        <text
                            x={width - margin.right - 4}
                            y={y(mark.value) - 5}
                            textAnchor="end"
                            className={`${TEXT[mark.tone]} font-mono text-[12px]`}
                        >
                            {mark.label}
                        </text>
                    </g>
                ))}
                {verticals.map((mark, i) => {
                    // The label goes to the right of its line unless it would run off the chart or over another mark.
                    const flip =
                        x(mark.value) + 6 + mark.label.length * CHAR > width ||
                        verticals.some((other) => other.value > mark.value);

                    return (
                        <g key={`v${i}`}>
                            <Sketch
                                drawable={sketch.line(x(mark.value), 4 + i * 14, x(mark.value), base + 2, {
                                    strokeWidth: 2,
                                    disableMultiStroke: true,
                                    seed: i + 5,
                                })}
                                stroke={mark.tone}
                                dashed
                            />
                            <text
                                x={x(mark.value) + (flip ? -6 : 6)}
                                y={12 + i * 14}
                                textAnchor={flip ? 'end' : 'start'}
                                className={`${TEXT[mark.tone]} font-mono text-[12px]`}
                            >
                                {mark.label}
                            </text>
                        </g>
                    );
                })}
                {gap && <Gap at={x(gap.x)} from={y(gap.from)} to={y(gap.to)} label={gap.label} width={width} />}
                {points.map((point, i) => {
                    const label = point.label ?? '';
                    const flip = x(point.x) + 10 + label.length * CHAR > width;

                    return (
                        <g key={`p${i}`}>
                            <circle
                                cx={x(point.x)}
                                cy={y(point.y)}
                                r={5.5}
                                className={`${TEXT[point.tone]} stroke-ink`}
                                strokeWidth={1.6}
                            />
                            {label && (
                                <text
                                    x={x(point.x) + (flip ? -10 : 10)}
                                    y={y(point.y) + 4}
                                    textAnchor={flip ? 'end' : 'start'}
                                    className="fill-ink stroke-card font-mono text-[12px] [paint-order:stroke]"
                                    strokeWidth={4}
                                >
                                    {label}
                                </text>
                            )}
                        </g>
                    );
                })}
                {props.children?.(x, y)}
            </svg>
        </div>
    );
}

interface GapProps {
    at: number;
    from: number;
    to: number;
    label: string;
    width: number;
}

// A bracket beside two points, with the size of the gap between them.
function Gap({ at, from, to, label, width }: GapProps) {
    const flip = at + 22 + label.length * CHAR > width;
    const side = flip ? -1 : 1;
    const edge = at + side * 12;

    return (
        <g>
            <Sketch
                drawable={sketch.path(
                    [
                        [edge - side * 4, from],
                        [edge, from],
                        [edge, to],
                        [edge - side * 4, to],
                    ],
                    { strokeWidth: 1.8, roughness: 0.4 },
                )}
            />
            <text
                x={edge + side * 6}
                y={(from + to) / 2 + 4}
                textAnchor={flip ? 'end' : 'start'}
                className="fill-ink stroke-card font-mono text-[12px] font-semibold [paint-order:stroke]"
                strokeWidth={4}
            >
                {label}
            </text>
        </g>
    );
}

interface LegendItem {
    label: string;
    tone: Tone;
    dashed?: boolean;
    // A dot instead of a line: filled, or an outline only.
    dot?: 'filled' | 'hollow';
}

// A row of labeled swatches under a chart.
export function Legend({ items }: { items: LegendItem[] }) {
    return (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12px] text-ink-2">
            {items.map((item) => (
                <li key={item.label} className="flex items-center gap-1.5">
                    <svg width={item.dot ? 12 : 22} height="12" aria-hidden="true">
                        {item.dot ? (
                            <circle
                                cx="6"
                                cy="6"
                                r="4.5"
                                strokeWidth="1.6"
                                className={
                                    item.dot === 'filled'
                                        ? `${TEXT[item.tone]} stroke-ink`
                                        : `fill-card ${STROKE[item.tone]}`
                                }
                            />
                        ) : (
                            <line
                                x1="1"
                                x2="21"
                                y1="6"
                                y2="6"
                                strokeWidth="2.4"
                                strokeDasharray={item.dashed ? '5 4' : undefined}
                                className={STROKE[item.tone]}
                            />
                        )}
                    </svg>
                    {item.label}
                </li>
            ))}
        </ul>
    );
}

const STROKE: Record<Tone, string> = {
    ink: 'stroke-ink',
    'ink-2': 'stroke-ink-2',
    'ink-3': 'stroke-ink-3',
    'series-1': 'stroke-series-1',
    'series-2': 'stroke-series-2',
    'series-3': 'stroke-series-3',
    gold: 'stroke-gold',
};
