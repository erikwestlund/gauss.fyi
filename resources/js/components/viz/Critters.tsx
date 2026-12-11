import { memo } from 'react';

import type { CritterId } from '@/lib/spread';

import { Sketch, sketch } from './rough';

// Small sketched critters, drawn in a 32 × 32 box whose bottom center is the
// origin, so a critter stands on the point (0, 0). The drawables are built once,
// so dragging a critter only moves it.

const thin = { strokeWidth: 1.3, roughness: 0.7 };
const solid = (extra = {}) => ({ ...thin, fill: 'x', fillStyle: 'solid', ...extra });

const spiral = Array.from({ length: 22 }, (_, i): [number, number] => {
    const angle = i * 0.55;
    const radius = 1 + i * 0.32;

    return [-1 + radius * Math.cos(angle), -12 + radius * Math.sin(angle)];
});

type Part = { drawable: ReturnType<typeof sketch.line>; stroke?: string; fill?: string };

const PARTS: Record<CritterId, Part[]> = {
    people: [
        {
            drawable: sketch.path(
                [
                    [-5, 0],
                    [0, -10],
                    [5, 0],
                ],
                thin,
            ),
        },
        { drawable: sketch.line(0, -10, 0, -21, thin) },
        {
            drawable: sketch.path(
                [
                    [-7, -13],
                    [0, -18],
                    [7, -13],
                ],
                thin,
            ),
        },
        { drawable: sketch.circle(0, -26, 10, solid()), fill: 'pink' },
    ],
    lobsters: [
        { drawable: sketch.line(-1, -22, -4, -32, thin) },
        { drawable: sketch.line(1, -22, 4, -32, thin) },
        {
            drawable: sketch.path(
                [
                    [-3, -19],
                    [-8, -21],
                    [-9, -24],
                ],
                thin,
            ),
        },
        {
            drawable: sketch.path(
                [
                    [3, -19],
                    [8, -21],
                    [9, -24],
                ],
                thin,
            ),
        },
        { drawable: sketch.line(-4, -13, -10, -10, thin) },
        { drawable: sketch.line(4, -13, 10, -10, thin) },
        { drawable: sketch.line(-4, -9, -9, -6, thin) },
        { drawable: sketch.line(4, -9, 9, -6, thin) },
        {
            drawable: sketch.polygon(
                [
                    [-3, -5],
                    [3, -5],
                    [7, 0],
                    [-7, 0],
                ],
                solid(),
            ),
            fill: 'red',
        },
        { drawable: sketch.ellipse(0, -13, 10, 17, solid()), fill: 'red' },
        { drawable: sketch.ellipse(-10, -27, 7, 9, solid()), fill: 'red' },
        { drawable: sketch.ellipse(10, -27, 7, 9, solid()), fill: 'red' },
    ],
    cats: [
        {
            drawable: sketch.curve(
                [
                    [7, -3],
                    [14, -6],
                    [14, -14],
                    [11, -18],
                ],
                thin,
            ),
        },
        { drawable: sketch.ellipse(0, -9, 18, 18, solid()), fill: 'gold' },
        {
            drawable: sketch.polygon(
                [
                    [-7, -24],
                    [-6, -32],
                    [-1, -28],
                ],
                solid(),
            ),
            fill: 'gold',
        },
        {
            drawable: sketch.polygon(
                [
                    [7, -24],
                    [6, -32],
                    [1, -28],
                ],
                solid(),
            ),
            fill: 'gold',
        },
        { drawable: sketch.circle(0, -22, 15, solid()), fill: 'gold' },
        {
            drawable: sketch.curve(
                [
                    [-5, -23],
                    [-3.5, -21.5],
                    [-2, -23],
                ],
                { ...thin, strokeWidth: 1.1 },
            ),
        },
        {
            drawable: sketch.curve(
                [
                    [2, -23],
                    [3.5, -21.5],
                    [5, -23],
                ],
                { ...thin, strokeWidth: 1.1 },
            ),
        },
    ],
    snails: [
        { drawable: sketch.line(10, -3, 11, -12, thin) },
        { drawable: sketch.line(13, -3, 15, -11, thin) },
        { drawable: sketch.circle(11, -12.5, 3, solid()), fill: 'ink' },
        { drawable: sketch.circle(15, -11.5, 3, solid()), fill: 'ink' },
        {
            drawable: sketch.polygon(
                [
                    [-15, 0],
                    [13, 0],
                    [15, -3],
                    [11, -4.5],
                    [-12, -3],
                ],
                solid(),
            ),
            fill: 'ink-3',
        },
        { drawable: sketch.circle(-1, -12, 20, solid()), fill: 'series-2' },
        { drawable: sketch.curve(spiral, { ...thin, strokeWidth: 1.1 }) },
    ],
    cacti: [
        {
            drawable: sketch.path(
                [
                    [-4, -15],
                    [-10, -15],
                    [-10, -23],
                ],
                { ...thin, strokeWidth: 3.5 },
            ),
            stroke: 'series-3',
        },
        {
            drawable: sketch.path(
                [
                    [4, -19],
                    [10, -19],
                    [10, -26],
                ],
                { ...thin, strokeWidth: 3.5 },
            ),
            stroke: 'series-3',
        },
        { drawable: sketch.rectangle(-4, -31, 8, 25, solid()), fill: 'series-3' },
        {
            drawable: sketch.polygon(
                [
                    [-8, 0],
                    [8, 0],
                    [9.5, -7],
                    [-9.5, -7],
                ],
                solid(),
            ),
            fill: 'series-2',
        },
    ],
};

interface Props {
    id: CritterId;
}

// One critter at the origin. Place it with a transform on a parent group.
export const Critter = memo(function Critter({ id }: Props) {
    return (
        <g>
            {PARTS[id].map((part, i) => (
                <Sketch key={i} drawable={part.drawable} stroke={part.stroke} fill={part.fill} />
            ))}
        </g>
    );
});

// A critter as a standalone icon, such as in a button.
export function CritterIcon({ id, size = 24 }: Props & { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="-17 -33 34 34" aria-hidden="true" className="shrink-0">
            <Critter id={id} />
        </svg>
    );
}
