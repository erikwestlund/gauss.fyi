import type { ExampleId } from '@/lib/examples';

import { Sketch, sketch } from './rough';

// Small hand-drawn pictures for the example cards. Positions are fixed, so the
// sketches look the same on every load.
export function ExampleIllustration({ id }: { id: ExampleId }) {
    return (
        <svg viewBox="0 0 190 78" className="h-[78px] w-full" aria-hidden="true">
            {id === 'genetics' && <People />}
            {id === 'diffusion' && <Ink />}
            {id === 'measurement' && <Star />}
        </svg>
    );
}

function People() {
    const people: [number, number, string][] = [
        [60, 44, 'pink'],
        [95, 30, 'series-1'],
        [130, 50, 'series-3'],
    ];

    return (
        <>
            {people.map(([x, top, color]) => (
                <g key={x}>
                    <Sketch
                        drawable={sketch.circle(x, top, 13, { fill: color, fillStyle: 'solid', strokeWidth: 1.5 })}
                        fill={color}
                    />
                    <Sketch drawable={sketch.line(x, top + 7, x, 66, { strokeWidth: 2 })} />
                    <Sketch drawable={sketch.line(x, 66, x - 6, 76, { strokeWidth: 2 })} />
                    <Sketch drawable={sketch.line(x, 66, x + 6, 76, { strokeWidth: 2 })} />
                    <Sketch drawable={sketch.line(x - 8, top + 16, x + 8, top + 16, { strokeWidth: 2 })} />
                </g>
            ))}
        </>
    );
}

// Particles placed by a fixed sum of sines, which reads as random and never changes.
const SPECKS = Array.from({ length: 64 }, (_, i) => {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const b = Math.sin(i * 78.233) * 12543.123;
    const c = Math.sin(i * 39.425) * 9573.3;
    const u = (v: number) => v - Math.floor(v) - 0.5;
    return [95 + (u(a) + u(b)) * 62, 41 + (u(b) + u(c)) * 28] as const;
});

function Ink() {
    return (
        <>
            <Sketch
                drawable={sketch.rectangle(30, 8, 130, 66, {
                    fill: 'water',
                    fillStyle: 'hachure',
                    hachureGap: 7,
                    roughness: 1.4,
                    strokeWidth: 1.2,
                })}
                stroke="ink-3"
                fill="water"
            />
            {SPECKS.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={1.7} className="fill-series-1" />
            ))}
        </>
    );
}

const SIGHTINGS = Array.from({ length: 16 }, (_, i) => {
    const u = (seed: number) => {
        const v = Math.sin(seed) * 10000;
        return v - Math.floor(v) - 0.5;
    };
    return [95 + (u(i * 3.1) + u(i * 7.7)) * 44, 38 + (u(i * 5.3) + u(i * 9.1)) * 26] as const;
});

function Star() {
    const points = Array.from({ length: 10 }, (_, i) => {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 ? 8 : 18;
        return [95 + radius * Math.cos(angle), 38 + radius * Math.sin(angle)] as [number, number];
    });

    return (
        <>
            <Sketch
                drawable={sketch.polygon(points, { fill: 'gold', fillStyle: 'solid', strokeWidth: 1.5 })}
                fill="gold"
            />
            {SIGHTINGS.map(([x, y], i) => (
                <g key={i}>
                    <Sketch drawable={sketch.line(x - 4, y - 4, x + 4, y + 4, { strokeWidth: 1.6 })} stroke="red" />
                    <Sketch drawable={sketch.line(x - 4, y + 4, x + 4, y - 4, { strokeWidth: 1.6 })} stroke="red" />
                </g>
            ))}
        </>
    );
}
