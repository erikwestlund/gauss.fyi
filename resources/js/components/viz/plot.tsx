import { scaleLinear } from 'd3-scale';
import type { ReactNode } from 'react';

import { Sketch, sketch } from './rough';

export interface Margin {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

interface FrameOptions {
    width: number;
    height: number;
    margin: Margin;
    x: [number, number];
    y: [number, number];
}

// Linear x and y scales over a plot area, shared by the sketched charts.
export function plotFrame({ width, height, margin, x, y }: FrameOptions) {
    const left = margin.left;
    const right = width - margin.right;
    const top = margin.top;
    const bottom = height - margin.bottom;

    return {
        width,
        height,
        left,
        right,
        top,
        bottom,
        x: scaleLinear().domain(x).range([left, right]),
        y: scaleLinear().domain(y).range([bottom, top]),
    };
}

export type Frame = ReturnType<typeof plotFrame>;

interface AxesProps {
    frame: Frame;
    xLabel?: string;
    yLabel?: string;
    xTicks?: number[];
    yTicks?: number[];
    formatX?: (value: number) => string;
    formatY?: (value: number) => string;
}

// Hand-drawn x and y axes with tick labels and optional axis names.
// Tick labels use a true minus sign.
const plain = (value: number) => String(value).replace('-', '−');

export function Axes({ frame, xLabel, yLabel, xTicks, yTicks, formatX = plain, formatY = plain }: AxesProps) {
    const { left, right, top, bottom, x, y } = frame;
    const columns = xTicks ?? x.ticks(Math.max(2, Math.floor((right - left) / 70)));
    const rows = yTicks ?? y.ticks(Math.max(2, Math.floor((bottom - top) / 50)));

    return (
        <g>
            <Sketch drawable={sketch.line(left, bottom, right, bottom, { strokeWidth: 1.6 })} />
            <Sketch drawable={sketch.line(left, top, left, bottom, { strokeWidth: 1.6 })} />
            {columns.map((tick) => (
                <g key={`x${tick}`}>
                    <Sketch drawable={sketch.line(x(tick), bottom, x(tick), bottom + 6, { strokeWidth: 1.2 })} />
                    <text x={x(tick)} y={bottom + 20} textAnchor="middle" className="fill-ink-2 font-mono text-[11px]">
                        {formatX(tick)}
                    </text>
                </g>
            ))}
            {rows.map((tick) => (
                <g key={`y${tick}`}>
                    <Sketch drawable={sketch.line(left - 6, y(tick), left, y(tick), { strokeWidth: 1.2 })} />
                    <text
                        x={left - 9}
                        y={y(tick) + 4}
                        textAnchor="end"
                        className="fill-ink-2 font-mono text-[11px] tabular-nums"
                    >
                        {formatY(tick)}
                    </text>
                </g>
            ))}
            {xLabel && (
                <text x={right} y={bottom + 36} textAnchor="end" className="fill-ink-2 font-mono text-[11px]">
                    {xLabel}
                </text>
            )}
            {yLabel && (
                <text x={4} y={top - 12} className="fill-ink-2 font-mono text-[11px]">
                    {yLabel}
                </text>
            )}
        </g>
    );
}

interface LabelProps {
    x: number;
    y: number;
    anchor?: 'start' | 'middle' | 'end';
    tone?: string;
    children: ReactNode;
}

// A mono label with a halo in the card color, so it stays readable over lines and dots.
export function PlotLabel({ x, y, anchor = 'start', tone = 'fill-ink', children }: LabelProps) {
    return (
        <text
            x={x}
            y={y}
            textAnchor={anchor}
            className={`${tone} stroke-card font-mono text-[12px] font-semibold [paint-order:stroke] [stroke-linejoin:round] [stroke-width:4px]`}
        >
            {children}
        </text>
    );
}

interface GapProps {
    x: number;
    y1: number;
    y2: number;
    label: string;
    // Which side of the bracket the label sits on.
    side?: 'left' | 'right';
    stroke?: string;
    tone?: string;
}

// A vertical bracket between two heights, labeled with the size of the gap.
export function Gap({ x, y1, y2, label, side = 'left', stroke = 'ink', tone = 'fill-ink' }: GapProps) {
    const direction = side === 'left' ? -1 : 1;

    return (
        <g>
            <Sketch drawable={sketch.line(x, y1, x, y2, { strokeWidth: 2.2, roughness: 0.5 })} stroke={stroke} />
            <Sketch drawable={sketch.line(x - 4, y1, x + 4, y1, { strokeWidth: 2, roughness: 0.4 })} stroke={stroke} />
            <Sketch drawable={sketch.line(x - 4, y2, x + 4, y2, { strokeWidth: 2, roughness: 0.4 })} stroke={stroke} />
            <PlotLabel
                x={x + 8 * direction}
                y={(y1 + y2) / 2 + 4}
                anchor={side === 'left' ? 'end' : 'start'}
                tone={tone}
            >
                {label}
            </PlotLabel>
        </g>
    );
}

interface DashedProps {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    // A Tailwind stroke class, such as `stroke-gold`.
    stroke?: string;
    width?: number;
}

// A plain dashed line. rough.js paths carry no dash pattern, so guides and
// extrapolations are drawn straight.
export function Dashed({ x1, y1, x2, y2, stroke = 'stroke-ink-3', width = 1.5 }: DashedProps) {
    return (
        <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            strokeWidth={width}
            strokeDasharray="6 5"
            strokeLinecap="round"
            className={stroke}
        />
    );
}
