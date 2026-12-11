import { type KeyboardEvent, type PointerEvent, useId, useRef, useState } from 'react';

import { MIN_HEIGHT, cleanHeight } from '@/lib/populations';
import { fixed } from '@/lib/spread';

import { SIDE } from './CritterLine';
import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

// The number line a shape is drawn over.
export interface Axis {
    domain: [number, number];
    digits: number;
    unit: string;
}

interface Props {
    axis: Axis;
    // Bar heights from 0 to 1, one per bin across the number line.
    shape: number[];
    onChange: (shape: number[]) => void;
    // A label inside the shape, such as "Flat: a uniform distribution".
    note?: string;
    // Values to show as bars over the shape, such as a random draw from it.
    // The bars hold the same area as the shape, so the two compare directly.
    data?: number[];
    height?: number;
}

const TOP = 10;
const KEY_STEP = 0.05;
const PAGE_STEP = 0.25;

// A distribution the reader draws: press and drag to set the bars under the
// pointer, or use the arrow keys one bar at a time. It spans the same width as
// the CritterLine under it, so the two line up.
export function ShapePad({ axis, shape, onChange, note, data, height = 140 }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const hint = useId();
    const [cursor, setCursor] = useState(() => Math.floor(shape.length / 2));
    const [focused, setFocused] = useState(false);
    const last = useRef<{ bin: number; height: number }>(undefined);

    const bins = shape.length;
    const left = SIDE;
    const right = width - SIDE;
    const base = height - 2;
    const y = (h: number) => base - h * (base - TOP);
    const xOf = (bin: number) => left + (bin / bins) * (right - left);
    const selected = Math.min(cursor, bins - 1);
    const [lo, hi] = axis.domain;
    const rangeOf = (bin: number) =>
        `${fixed(lo + (bin * (hi - lo)) / bins, axis.digits)} to ${fixed(lo + ((bin + 1) * (hi - lo)) / bins, axis.digits)} ${axis.unit}`;

    const total = shape.reduce((sum, h) => sum + h, 0);
    const counts = Array.from({ length: bins }, () => 0);
    for (const value of data ?? []) {
        counts[Math.min(bins - 1, Math.max(0, Math.floor(((value - lo) / (hi - lo)) * bins)))] += 1;
    }
    const bar = (count: number) => Math.min(1, (count / Math.max(1, data?.length ?? 1)) * total);

    const outline: [number, number][] = [[left, base]];
    shape.forEach((h, bin) => outline.push([xOf(bin), y(h)], [xOf(bin + 1), y(h)]));
    outline.push([right, base]);

    // Never leaves the shape empty: the bar being changed keeps a sliver.
    const commit = (next: number[], bin: number) => {
        if (!next.some((h) => h > 0)) next[bin] = KEY_STEP;
        onChange(next);
    };

    const pointAt = (event: PointerEvent<HTMLDivElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const bin = Math.min(bins - 1, Math.max(0, Math.floor(((event.clientX - bounds.left) / bounds.width) * bins)));

        return { bin, height: cleanHeight(Math.max(0, 1 - (event.clientY - bounds.top) / bounds.height)) };
    };

    // A fast drag skips bars between two pointer events, so the ones in between are filled along a straight line.
    const drawTo = (point: { bin: number; height: number }) => {
        const from = last.current ?? point;
        const next = [...shape];
        const steps = Math.abs(point.bin - from.bin);
        for (let i = 0; i <= steps; i++) {
            const t = steps === 0 ? 1 : i / steps;
            next[Math.round(from.bin + (point.bin - from.bin) * t)] = cleanHeight(
                from.height + (point.height - from.height) * t,
            );
        }
        last.current = point;
        setCursor(point.bin);
        commit(next, point.bin);
    };

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const set = (h: number) => {
            const next = [...shape];
            next[selected] = cleanHeight(h < MIN_HEIGHT ? 0 : h);
            commit(next, selected);
        };
        const keys: Record<string, () => void> = {
            ArrowLeft: () => setCursor(Math.max(0, selected - 1)),
            ArrowRight: () => setCursor(Math.min(bins - 1, selected + 1)),
            Home: () => setCursor(0),
            End: () => setCursor(bins - 1),
            ArrowUp: () => set(shape[selected] + KEY_STEP),
            ArrowDown: () => set(shape[selected] - KEY_STEP),
            PageUp: () => set(shape[selected] + PAGE_STEP),
            PageDown: () => set(shape[selected] - PAGE_STEP),
        };
        const action = keys[event.key];
        if (!action) return;
        event.preventDefault();
        action();
    };

    return (
        <div ref={ref} className="relative" style={{ height }}>
            <svg width={width} height={height} className="absolute inset-0" aria-hidden="true">
                <rect
                    x={left}
                    y={TOP}
                    width={Math.max(0, right - left)}
                    height={base - TOP}
                    rx={10}
                    className="fill-paper-2"
                />
                <path
                    d={`M${outline.map(([px, py]) => `${px},${py}`).join('L')}Z`}
                    className="fill-series-1 opacity-20"
                />
                {data &&
                    counts.map((count, bin) =>
                        count > 0 ? (
                            <rect
                                key={bin}
                                x={xOf(bin) + 1}
                                y={y(bar(count))}
                                width={Math.max(1, xOf(bin + 1) - xOf(bin) - 2)}
                                height={base - y(bar(count))}
                                className="fill-series-2 opacity-70"
                            />
                        ) : null,
                    )}
                <Sketch drawable={sketch.path(outline, { strokeWidth: 1.8, roughness: 0.5 })} stroke="series-1" />
                {focused && (
                    <rect
                        x={xOf(selected)}
                        y={TOP}
                        width={Math.max(2, xOf(selected + 1) - xOf(selected))}
                        height={base - TOP}
                        className="fill-focus/15 stroke-focus"
                        strokeWidth={1.5}
                    />
                )}
                {note && (
                    <text
                        x={(left + right) / 2}
                        y={y(shape[0]) - 10}
                        textAnchor="middle"
                        className="fill-series-1 text-[13px] font-semibold"
                    >
                        {note}
                    </text>
                )}
            </svg>
            <div
                role="slider"
                tabIndex={0}
                aria-label="Shape of the distribution"
                aria-describedby={hint}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(shape[selected] * 100)}
                aria-valuetext={`${rangeOf(selected)}: ${total > 0 ? ((100 * shape[selected]) / total).toFixed(0) : 0}% of the shape`}
                className="absolute cursor-crosshair touch-none rounded-[10px]"
                style={{ left, width: Math.max(0, right - left), top: TOP, height: base - TOP }}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    last.current = undefined;
                    drawTo(pointAt(event));
                }}
                onPointerMove={(event) => {
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) drawTo(pointAt(event));
                }}
                onKeyDown={onKeyDown}
                onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
                onBlur={() => setFocused(false)}
            />
            <span id={hint} className="sr-only">
                Left and right arrows choose a range of values. Up and down arrows make that part of the shape taller or
                shorter.
            </span>
        </div>
    );
}
