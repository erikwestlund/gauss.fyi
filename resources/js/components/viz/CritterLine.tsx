import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from 'react';

import { type Critter as CritterInfo, fixed, snap } from '@/lib/spread';

import { Critter } from './Critters';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

// Room at each end of the line, shared with figures drawn above it.
export const SIDE = 26;

export interface LineScale {
    x: (value: number) => number;
    // The number line's height in the SVG, where the critters stand.
    baseline: number;
    top: number;
    left: number;
    right: number;
}

interface Props {
    critter: CritterInfo;
    values: number[];
    // Called with a critter's index and its new value, during a drag or a key press.
    onMove?: (index: number, value: number) => void;
    // A critter that can't be moved, drawn faded inside a dashed outline.
    locked?: number;
    // A note over the data, such as "Evenly spaced".
    note?: string;
    // Extra room above the critters, for labels drawn with `over`.
    headroom?: number;
    // Extra drawing on the same scale, under the critters.
    under?: (scale: LineScale) => ReactNode;
    // Extra drawing on the same scale, over the critters.
    over?: (scale: LineScale) => ReactNode;
    description: string;
}

// Stacks critters that would overlap: each goes on the lowest level with room.
function levelsOf(pixels: number[], room: number): number[] {
    const order = pixels.map((px, i) => [px, i] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const levels = Array.from({ length: pixels.length }, () => 0);
    const placed: [number, number][] = [];

    for (const [px, i] of order) {
        let level = 0;
        while (placed.some(([other, otherLevel]) => otherLevel === level && Math.abs(other - px) < room)) level += 1;
        levels[i] = level;
        placed.push([px, level]);
    }

    return levels;
}

// Tick marks at a round interval, about six across the line.
export function niceTicks([lo, hi]: [number, number]): number[] {
    const raw = (hi - lo) / 6;
    const power = 10 ** Math.floor(Math.log10(raw));
    const interval = [1, 2, 2.5, 5, 10].map((m) => m * power).find((candidate) => candidate >= raw) ?? raw;
    const first = Math.ceil(lo / interval) * interval;

    return Array.from({ length: Math.floor((hi - first) / interval + 1e-9) + 1 }, (_, i) =>
        Number((first + i * interval).toFixed(6)),
    );
}

// A number line with one critter per value, stacked where they crowd. With
// `onMove`, each critter can be dragged or moved with the arrow keys.
export function CritterLine({ critter, values, onMove, locked, note, headroom = 0, under, over, description }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const svg = useRef<SVGSVGElement>(null);
    const [active, setActive] = useState<number | null>(null);

    const [lo, hi] = critter.domain;
    const left = SIDE;
    const right = width - SIDE;
    const x = (value: number) => left + ((value - lo) / (hi - lo)) * (right - left);
    const pixels = values.map(x);

    // Critters are drawn larger on wide screens. The figure is only as tall as
    // its tallest stack, up to a cap for each data size; a stack that would
    // rise past the cap shrinks every critter until it fits.
    const fullSize = width >= 560 ? 1.5 : 1.15;
    const cap = (values.length <= 5 ? 2 : values.length <= 10 ? 4 : values.length <= 25 ? 6 : 8) * 31 * fullSize;
    let size = fullSize;
    let levels = levelsOf(pixels, 26 * size);
    while (size > 0.3 && (Math.max(0, ...levels) + 1) * 31 * size > cap) {
        size *= 0.9;
        levels = levelsOf(pixels, 26 * size);
    }
    const level = 31 * size;
    const tallest = Math.max(0, ...levels) + 1;
    const top = (note ? 40 : 12) + headroom;
    const baseline = top + tallest * level + 8;
    const noteAt = baseline - tallest * level - 12;
    const height = baseline + 44;
    const scale: LineScale = { x, baseline, top, left, right };
    const ticks = niceTicks(critter.domain);
    const label = (value: number) => `${fixed(value, critter.digits)} ${critter.unit}`;

    const valueAt = (event: PointerEvent) => {
        const bounds = svg.current!.getBoundingClientRect();
        const fraction = (event.clientX - bounds.left - left) / (right - left);

        return snap(critter, lo + fraction * (hi - lo));
    };

    const onKeyDown = (index: number) => (event: KeyboardEvent) => {
        if (!onMove || index === locked) return;
        const value = values[index];
        const moved = {
            ArrowLeft: value - critter.step,
            ArrowDown: value - critter.step,
            ArrowRight: value + critter.step,
            ArrowUp: value + critter.step,
            PageDown: value - 10 * critter.step,
            PageUp: value + 10 * critter.step,
            Home: lo,
            End: hi,
        }[event.key];
        if (moved === undefined) return;
        event.preventDefault();
        onMove(index, snap(critter, moved));
    };

    const extent = values.length > 1 ? [Math.min(...pixels), Math.max(...pixels)] : null;

    return (
        <figure ref={ref} className="flex flex-col gap-2">
            <svg
                ref={svg}
                width={width}
                height={height}
                className="overflow-visible select-none"
                role="group"
                aria-label={description}
            >
                {under?.(scale)}

                <Sketch drawable={sketch.line(left - 10, baseline, right + 10, baseline, { strokeWidth: 1.6 })} />
                {ticks.map((tick) => (
                    <g key={tick}>
                        <Sketch
                            drawable={sketch.line(x(tick), baseline, x(tick), baseline + 6, { strokeWidth: 1.2 })}
                        />
                        <text
                            x={x(tick)}
                            y={baseline + 20}
                            textAnchor="middle"
                            className="fill-ink-2 font-mono text-[11px]"
                        >
                            {fixed(tick, Number.isInteger(tick) ? 0 : critter.digits)}
                        </text>
                    </g>
                ))}
                <text
                    x={(left + right) / 2}
                    y={height - 4}
                    textAnchor="middle"
                    className="fill-ink-2 font-mono text-[12px]"
                >
                    {critter.measure} ({critter.unit})
                </text>

                {note && extent && (
                    <g aria-hidden="true">
                        <Sketch
                            drawable={sketch.path(
                                [
                                    [extent[0] - 13 * size, noteAt],
                                    [extent[0] - 13 * size, noteAt - 8],
                                    [extent[1] + 13 * size, noteAt - 8],
                                    [extent[1] + 13 * size, noteAt],
                                ],
                                { strokeWidth: 1.4, roughness: 0.8 },
                            )}
                            stroke="series-1"
                        />
                        <text
                            x={Math.min(Math.max((extent[0] + extent[1]) / 2, left + 90), right - 90)}
                            y={noteAt - 16}
                            textAnchor="middle"
                            className="fill-series-1 text-[13px] font-semibold"
                        >
                            {note}
                        </text>
                    </g>
                )}

                {values.map((value, i) => {
                    const lift = baseline - 2 - levels[i] * level;
                    const isActive = active === i;
                    const isLocked = locked === i;
                    const move = isLocked ? undefined : onMove;

                    return (
                        <g
                            key={i}
                            transform={`translate(${pixels[i]} ${lift})`}
                            role={move ? 'slider' : 'img'}
                            tabIndex={move ? 0 : undefined}
                            aria-label={`${critter.one} ${i + 1}${isLocked ? ', locked' : ''}`}
                            aria-valuemin={move ? lo : undefined}
                            aria-valuemax={move ? hi : undefined}
                            aria-valuenow={move ? value : undefined}
                            aria-valuetext={label(value)}
                            className={`outline-none ${move ? 'cursor-ew-resize touch-none' : ''} [&:focus-visible>rect]:stroke-focus`}
                            onPointerDown={
                                move &&
                                ((event) => {
                                    event.currentTarget.setPointerCapture(event.pointerId);
                                    setActive(i);
                                })
                            }
                            onPointerMove={
                                move &&
                                ((event) => {
                                    if (event.currentTarget.hasPointerCapture(event.pointerId)) move(i, valueAt(event));
                                })
                            }
                            onPointerUp={() => setActive(null)}
                            onPointerCancel={() => setActive(null)}
                            onFocus={() => move && setActive(i)}
                            onBlur={() => setActive(null)}
                            onKeyDown={onKeyDown(i)}
                        >
                            <rect
                                x={-16 * size}
                                y={-34 * size}
                                width={32 * size}
                                height={36 * size}
                                rx={8}
                                strokeDasharray={isLocked ? '4 3' : undefined}
                                className={`fill-transparent stroke-2 ${isActive || isLocked ? 'stroke-ink-3' : 'stroke-transparent'}`}
                            />
                            <g
                                transform={`scale(${isActive ? size * 1.08 : size})`}
                                opacity={isLocked ? 0.45 : undefined}
                            >
                                <Critter id={critter.id} />
                            </g>
                        </g>
                    );
                })}

                {over?.(scale)}

                {active !== null && values[active] !== undefined && (
                    <g aria-hidden="true" className="pointer-events-none">
                        <rect
                            x={pixels[active] - 34}
                            y={baseline - 2 - levels[active] * level - 36 * size - 24}
                            width={68}
                            height={20}
                            rx={10}
                            className="fill-ink"
                        />
                        <text
                            x={pixels[active]}
                            y={baseline - 2 - levels[active] * level - 36 * size - 10}
                            textAnchor="middle"
                            className="fill-card font-mono text-[11px]"
                        >
                            {fixed(values[active], critter.digits)}
                        </text>
                    </g>
                )}
            </svg>
        </figure>
    );
}
