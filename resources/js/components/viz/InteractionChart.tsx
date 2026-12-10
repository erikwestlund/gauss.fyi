import { type KeyboardEvent, type PointerEvent, useId } from 'react';

import { AGE_MAX, AGE_MIN, B3, DATA, PARTICIPANTS, show, snap } from '@/lib/interaction';

import { Axes, Dashed, Gap, PlotLabel, plotFrame } from './plot';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

// A conditional mean as a line in age: [value at age 0, slope per year].
export type Line = [number, number];

interface Props {
    men?: Line;
    women?: Line;
    // The SD of the normal distribution around each conditional mean.
    sigma?: number;
    age: number;
    // The youngest age on the axis: the youngest participant's, or 0 to show where Z is 0.
    from?: number;
    // Draws the two normal distributions at the marked age.
    slices?: boolean;
    // The normal density at each value, scaled so its peak is about 0.4.
    density?: (values: number[], mean: number, sd: number) => number[];
    // The age at which Z is 0, where the difference between the lines is β₁.
    zeroAt?: { age: number; b1: number };
    // Lets the reader drag the end of the women's line to set β₃.
    handle?: { b3: number; b3At: (systolic: number) => number; onChange: (b3: number) => void };
    description: string;
}

const SYSTOLIC: [number, number] = [80, 180];
const MARGIN = { top: 30, right: 18, bottom: 44, left: 40 };
const SLICE_WIDTH = 150;
const SLICE_STEPS = 24;

// Every fourth participant, in the file's order, is drawn as a dot.
const EVERY = 4;
const DOTS = Array.from({ length: Math.ceil(PARTICIPANTS / EVERY) }, (_, i) => ({
    age: DATA.z[i * EVERY],
    systolic: DATA.y[i * EVERY],
    woman: DATA.x[i * EVERY] === 1,
}));
const VISIBLE = DOTS.filter((dot) => dot.systolic >= SYSTOLIC[0] && dot.systolic <= SYSTOLIC[1]);

const at = (line: Line, age: number) => line[0] + line[1] * age;

// Systolic pressure against age: a dot per participant, the two fitted lines,
// and the difference between them at the marked age.
export function InteractionChart(props: Props) {
    const { men, women, sigma, age, from = AGE_MIN, slices = false, density, zeroAt, handle, description } = props;
    const [ref, width] = useWidth<HTMLDivElement>();
    const hint = useId();
    const height = width < 480 ? 320 : 400;
    const frame = plotFrame({ width, height, margin: MARGIN, x: [from, AGE_MAX + 1], y: SYSTOLIC });
    const { x, y } = frame;
    const clampY = (value: number) => Math.min(frame.bottom, Math.max(frame.top, y(value)));

    const lines =
        men && women
            ? ([
                  { name: 'men', line: men, color: 'series-1', text: 'fill-series-1' },
                  { name: 'women', line: women, color: 'series-2', text: 'fill-series-2' },
              ] as const)
            : [];
    const difference = men && women ? at(women, age) - at(men, age) : undefined;
    // Slices open to the right unless they would run off the chart.
    const flip = x(age) + SLICE_WIDTH * 0.42 + 8 > frame.right;

    const setB3 = (value: number) => handle?.onChange(snap(Math.min(B3.max, Math.max(B3.min, value)), B3.step));

    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!handle || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const bounds = ref.current?.getBoundingClientRect();
        if (bounds) setB3(handle.b3At(y.invert(event.clientY - bounds.top)));
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (!handle) return;
        const keys: Record<string, number> = {
            ArrowUp: handle.b3 + B3.step,
            ArrowRight: handle.b3 + B3.step,
            ArrowDown: handle.b3 - B3.step,
            ArrowLeft: handle.b3 - B3.step,
            PageUp: handle.b3 + 10 * B3.step,
            PageDown: handle.b3 - 10 * B3.step,
            Home: B3.min,
            End: B3.max,
        };
        if (!(event.key in keys)) return;
        event.preventDefault();
        setB3(keys[event.key]);
    };

    return (
        <figure className="flex flex-col gap-2">
            <div ref={ref} className="relative" style={{ height }}>
                <svg width={width} height={height} className="absolute inset-0" role="img" aria-label={description}>
                    {from < AGE_MIN && (
                        <g>
                            <rect
                                x={x(from)}
                                y={frame.top}
                                width={x(AGE_MIN) - x(from)}
                                height={frame.bottom - frame.top}
                                className="fill-paper-2"
                            />
                            <text
                                x={(x(from) + x(AGE_MIN)) / 2}
                                y={frame.bottom - 10}
                                textAnchor="middle"
                                className="fill-ink-3 font-mono text-[11px]"
                            >
                                {width < 480 ? 'no data' : 'no participants'}
                            </text>
                        </g>
                    )}
                    <Axes frame={frame} xLabel="age in years (Z)" yLabel="systolic pressure, mmHg (Y)" />
                    <g aria-hidden="true">
                        {VISIBLE.map((dot, i) => (
                            <circle
                                key={i}
                                cx={x(dot.age)}
                                cy={y(dot.systolic)}
                                r={1.8}
                                className={dot.woman ? 'fill-series-2 opacity-30' : 'fill-series-1 opacity-30'}
                            />
                        ))}
                    </g>
                    {zeroAt && men && women && (
                        <g>
                            <Dashed
                                x1={x(zeroAt.age)}
                                y1={frame.top}
                                x2={x(zeroAt.age)}
                                y2={frame.bottom}
                                stroke="stroke-gold"
                                width={2}
                            />
                            <PlotLabel
                                x={x(zeroAt.age) + (zeroAt.age < 10 ? 6 : -6)}
                                y={frame.top + 12}
                                anchor={zeroAt.age < 10 ? 'start' : 'end'}
                                tone="fill-gold"
                            >
                                Z = 0
                            </PlotLabel>
                            <Gap
                                x={x(zeroAt.age)}
                                y1={clampY(at(men, zeroAt.age))}
                                y2={clampY(at(women, zeroAt.age))}
                                label={`β₁ = ${show(zeroAt.b1, 2)}`}
                                side={zeroAt.age < 10 ? 'right' : 'left'}
                                stroke="gold"
                                tone="fill-gold"
                            />
                        </g>
                    )}
                    {lines.map(({ name, line, color, text }) => (
                        <g key={name}>
                            {from < AGE_MIN && (
                                <Dashed
                                    x1={x(from)}
                                    y1={y(at(line, from))}
                                    x2={x(AGE_MIN)}
                                    y2={y(at(line, AGE_MIN))}
                                    stroke={`stroke-${color}`}
                                    width={2.4}
                                />
                            )}
                            <Sketch
                                drawable={sketch.line(
                                    x(AGE_MIN),
                                    y(at(line, AGE_MIN)),
                                    x(AGE_MAX),
                                    y(at(line, AGE_MAX)),
                                    { strokeWidth: 2.8, roughness: 0.8 },
                                )}
                                stroke={color}
                            />
                            <PlotLabel
                                x={x(AGE_MIN + 2)}
                                y={
                                    y(at(line, AGE_MIN + 2)) +
                                    (at(line, AGE_MIN) >= at(name === 'men' ? women! : men!, AGE_MIN) ? -10 : 18)
                                }
                                tone={text}
                            >
                                {name}
                            </PlotLabel>
                        </g>
                    ))}
                    {men && women && (!zeroAt || Math.abs(age - zeroAt.age) > 0.5) && (
                        <g>
                            <Dashed x1={x(age)} y1={frame.top} x2={x(age)} y2={frame.bottom} />
                            <PlotLabel x={x(age)} y={frame.top - 8} anchor="middle" tone="fill-ink-2">
                                age {age}
                            </PlotLabel>
                            {slices &&
                                sigma &&
                                density &&
                                lines.map(({ name, line, color }) => (
                                    <Slice
                                        key={name}
                                        mean={at(line, age)}
                                        sigma={sigma}
                                        density={density}
                                        x0={x(age)}
                                        direction={flip ? -1 : 1}
                                        y={y}
                                        color={color}
                                    />
                                ))}
                            <Gap
                                x={x(age)}
                                y1={clampY(at(men, age))}
                                y2={clampY(at(women, age))}
                                label={show(difference, 1)}
                            />
                            {lines.map(({ name, line, color }) => (
                                <Sketch
                                    key={name}
                                    drawable={sketch.circle(x(age), clampY(at(line, age)), 11, {
                                        fill: 'fill',
                                        fillStyle: 'solid',
                                        strokeWidth: 1.4,
                                        roughness: 0.5,
                                    })}
                                    fill={color}
                                />
                            ))}
                        </g>
                    )}
                    {handle && women && (
                        <circle
                            cx={x(AGE_MAX)}
                            cy={clampY(at(women, AGE_MAX))}
                            r={8}
                            strokeWidth={3}
                            className="fill-card stroke-series-2"
                        />
                    )}
                </svg>
                {handle && women && (
                    <div
                        role="slider"
                        tabIndex={0}
                        aria-label="β₃, the coefficient of the product term"
                        aria-describedby={hint}
                        aria-valuemin={B3.min}
                        aria-valuemax={B3.max}
                        aria-valuenow={handle.b3}
                        aria-valuetext={`β₃ is ${show(handle.b3, 3)}`}
                        className="absolute size-11 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize touch-none rounded-full"
                        style={{ left: x(AGE_MAX), top: clampY(at(women, AGE_MAX)) }}
                        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                        onPointerMove={onPointerMove}
                        onKeyDown={onKeyDown}
                    />
                )}
                {handle && (
                    <span id={hint} className="sr-only">
                        Up and down arrows change β₃ by {B3.step}. The women's line tilts and the other coefficients are
                        refit.
                    </span>
                )}
            </div>
            <figcaption className="font-mono text-[11px] leading-snug text-ink-3">
                Each dot is one participant. Every fourth participant is drawn. {DOTS.length - VISIBLE.length} of those{' '}
                {DOTS.length.toLocaleString('en-US')} have a systolic pressure outside the chart's range of{' '}
                {SYSTOLIC[0]} to {SYSTOLIC[1]} mmHg.
            </figcaption>
        </figure>
    );
}

interface SliceProps {
    mean: number;
    sigma: number;
    density: (values: number[], mean: number, sd: number) => number[];
    x0: number;
    direction: 1 | -1;
    y: (value: number) => number;
    color: string;
}

// A normal distribution drawn sideways: its values run up the y axis and its density runs out from the marked age.
function Slice({ mean, sigma, density, x0, direction, y, color }: SliceProps) {
    const lo = Math.max(SYSTOLIC[0], mean - 3 * sigma);
    const hi = Math.min(SYSTOLIC[1], mean + 3 * sigma);
    if (hi <= lo) return null;
    const values = Array.from({ length: SLICE_STEPS + 1 }, (_, i) => lo + ((hi - lo) * i) / SLICE_STEPS);
    const points = density(values, mean, sigma).map(
        (d, i) => [x0 + direction * d * SLICE_WIDTH, y(values[i])] as [number, number],
    );
    const outline = [[x0, y(lo)] as [number, number], ...points, [x0, y(hi)] as [number, number]];

    return (
        <g>
            <path
                d={`M${outline.map(([px, py]) => `${px},${py}`).join('L')}Z`}
                className={`fill-${color} opacity-20`}
            />
            <Sketch drawable={sketch.curve(points, { strokeWidth: 1.8, roughness: 0.5 })} stroke={color} />
        </g>
    );
}
