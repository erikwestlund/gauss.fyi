import { memo, useMemo } from 'react';

import { type PlotMark, type Tone } from './LinePlot';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export interface PersonDot {
    value: number;
    // Which row of the chart the dot sits in, counting from the top.
    lane: number;
    tone: Tone;
    filled: boolean;
}

interface Props {
    // One dot per person, in the order of the data.
    dots: PersonDot[];
    lanes: string[];
    domain: [number, number];
    // Dots whose values fall within one bin stack on each other.
    binWidth: number;
    ticks: number[];
    format?: (value: number) => string;
    xLabel: string;
    selected: number;
    onSelect: (person: number) => void;
    marks?: PlotMark[];
    laneHeight?: number;
    description: string;
}

interface Placed {
    x: number;
    y: number;
    person: number;
    // The dot's row and bin, shared by every dot in its stack.
    key: string;
}

const MARGIN = { right: 14, bottom: 46, left: 14 };
const TEXT: Record<Tone, string> = {
    ink: 'fill-ink',
    'ink-2': 'fill-ink-2',
    'ink-3': 'fill-ink-3',
    'series-1': 'fill-series-1',
    'series-2': 'fill-series-2',
    'series-3': 'fill-series-3',
    gold: 'fill-gold',
};
const CHAR = 7.3;

// One hand-drawn dot per person, stacked by value in one or more rows. A click
// on a dot selects that person. The page's table and person controls select
// people from the keyboard.
export function PersonDots(props: Props) {
    const { dots, lanes, domain, binWidth, ticks, xLabel, selected, onSelect, marks = [], description } = props;
    const laneHeight = props.laneHeight ?? 120;
    const format = props.format ?? String;
    const [ref, width] = useWidth<HTMLDivElement>();

    const top = 20 + marks.length * 14;
    const height = top + lanes.length * laneHeight + MARGIN.bottom;
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const bins = Math.round((domain[1] - domain[0]) / binWidth) + 1;
    const pitch = plotWidth / bins;
    const x = (value: number) => MARGIN.left + ((value - domain[0]) / binWidth + 0.5) * pitch;
    const baseOf = (lane: number) => top + (lane + 1) * laneHeight - 4;

    const { placed, diameter, tops } = useMemo(() => {
        const counts = new Map<string, number>();
        const levels = dots.map((dot) => {
            const bin = Math.min(bins - 1, Math.max(0, Math.round((dot.value - domain[0]) / binWidth)));
            const key = `${dot.lane}:${bin}`;
            const level = counts.get(key) ?? 0;
            counts.set(key, level + 1);

            return { key, bin, level };
        });
        const tallest = Math.max(1, ...counts.values());
        // The largest dot whose stacks fit the row. A wide bin holds several dots side by side.
        const room = laneHeight - 30;
        const across = (size: number) => Math.max(1, Math.floor((pitch * 0.94) / size));
        let diameter = 11;
        while (diameter > 2.5 && Math.ceil(tallest / across(diameter)) * diameter > room) diameter -= 0.5;
        const perRow = across(diameter);

        const tops = new Map<string, number>();
        const placed: Placed[] = levels.map(({ key, bin, level }, person) => {
            const base = top + (dots[person].lane + 1) * laneHeight - 4;
            const y = base - diameter / 2 - 1 - Math.floor(level / perRow) * diameter;
            tops.set(key, Math.min(tops.get(key) ?? y, y));

            return {
                person,
                key,
                x: MARGIN.left + (bin + 0.5) * pitch + ((level % perRow) - (perRow - 1) / 2) * diameter,
                y,
            };
        });

        return { placed, diameter, tops };
    }, [dots, bins, binWidth, domain, pitch, laneHeight, top]);

    const chosen = placed[selected];
    // The selected person's label sits just above the stack that holds their dot.
    const labelY = chosen ? (tops.get(chosen.key) ?? chosen.y) - diameter / 2 - 9 : 0;

    return (
        <div ref={ref}>
            <svg width={width} height={height} role="img" aria-label={description}>
                {lanes.map((lane, i) => (
                    <g key={lane}>
                        {lane && (
                            <text
                                x={MARGIN.left}
                                y={baseOf(i) - laneHeight + 18}
                                className="fill-ink-2 font-mono text-[12px]"
                            >
                                {lane}
                            </text>
                        )}
                        <Sketch
                            drawable={sketch.line(MARGIN.left, baseOf(i), width - MARGIN.right, baseOf(i), {
                                strokeWidth: i === lanes.length - 1 ? 1.6 : 1,
                                seed: i + 2,
                            })}
                            stroke={i === lanes.length - 1 ? 'ink' : 'ink-3'}
                        />
                    </g>
                ))}
                {ticks.map((tick) => (
                    <g key={tick}>
                        <Sketch
                            drawable={sketch.line(
                                x(tick),
                                baseOf(lanes.length - 1),
                                x(tick),
                                baseOf(lanes.length - 1) + 6,
                                {
                                    strokeWidth: 1.2,
                                },
                            )}
                        />
                        <text
                            x={x(tick)}
                            y={baseOf(lanes.length - 1) + 21}
                            textAnchor="middle"
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {format(tick)}
                        </text>
                    </g>
                ))}
                <text x={width / 2} y={height - 4} textAnchor="middle" className="fill-ink-2 font-mono text-[11px]">
                    {xLabel}
                </text>
                <Dots dots={dots} placed={placed} diameter={diameter} />
                {marks.map((mark, i) => {
                    // The label goes to the right of its line unless it would run off the chart or over another mark.
                    const flip =
                        x(mark.value) + 6 + mark.label.length * CHAR > width ||
                        marks.some((other) => other.value > mark.value);

                    return (
                        <g key={mark.label}>
                            <Sketch
                                drawable={sketch.line(
                                    x(mark.value),
                                    4 + i * 14,
                                    x(mark.value),
                                    baseOf(lanes.length - 1),
                                    {
                                        strokeWidth: 2,
                                        disableMultiStroke: true,
                                        seed: i + 5,
                                    },
                                )}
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
                {chosen && (
                    <g aria-hidden="true">
                        <circle
                            cx={chosen.x}
                            cy={chosen.y}
                            r={diameter / 2 + 4}
                            className="fill-none stroke-ink"
                            strokeWidth={2.5}
                        />
                        <line
                            x1={chosen.x}
                            x2={chosen.x}
                            y1={chosen.y - diameter / 2 - 4}
                            y2={labelY + 4}
                            className="stroke-ink"
                            strokeWidth={1.2}
                        />
                        <text
                            x={Math.min(width - 40, Math.max(40, chosen.x))}
                            y={labelY}
                            textAnchor="middle"
                            className="fill-ink stroke-card font-mono text-[12px] font-semibold [paint-order:stroke]"
                            strokeWidth={4}
                        >
                            person {selected + 1}
                        </text>
                    </g>
                )}
                {placed.map((dot) => (
                    <circle
                        key={dot.person}
                        cx={dot.x}
                        cy={dot.y}
                        r={Math.max(diameter / 2, 5)}
                        className="cursor-pointer fill-transparent"
                        onClick={() => onSelect(dot.person)}
                    >
                        <title>Person {dot.person + 1}</title>
                    </circle>
                ))}
            </svg>
        </div>
    );
}

interface DotsProps {
    dots: PersonDot[];
    placed: Placed[];
    diameter: number;
}

// Drawn apart from the selection ring, so picking a person does not redraw every dot.
const Dots = memo(function Dots({ dots, placed, diameter }: DotsProps) {
    return (
        <>
            {placed.map((dot) => {
                const { tone, filled } = dots[dot.person];

                return (
                    <Sketch
                        key={dot.person}
                        drawable={sketch.circle(dot.x, dot.y, diameter - 1.2, {
                            fill: filled ? 'fill' : undefined,
                            fillStyle: 'solid',
                            strokeWidth: diameter > 6 ? 1.3 : 1,
                            roughness: 0.5,
                            seed: dot.person + 1,
                        })}
                        stroke={tone}
                        fill={tone}
                    />
                );
            })}
        </>
    );
});
