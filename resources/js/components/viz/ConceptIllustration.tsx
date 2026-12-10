import { Sketch, sketch } from './rough';

// A hand-drawn pile of dots under a normal curve, for topic cards. Column
// heights follow the curve, so the picture is the same on every load.
const COLUMNS = 23;
const DOT = 7;
const BASE = 112;
const LEFT = 18;
const STEP = 8.4;

const heights = Array.from({ length: COLUMNS }, (_, i) => {
    const z = (i - (COLUMNS - 1) / 2) / 3.6;
    return Math.round(11 * Math.exp((-z * z) / 2));
});

const curve = Array.from({ length: 49 }, (_, i) => {
    const x = LEFT - 6 + (i * (STEP * (COLUMNS - 1) + 12)) / 48;
    const z = (x - LEFT - (STEP * (COLUMNS - 1)) / 2) / (3.6 * STEP);
    return [x, BASE - 4 - 11 * (DOT + 0.4) * Math.exp((-z * z) / 2)] as [number, number];
});

export function ConceptIllustration() {
    return (
        <svg viewBox="0 0 220 120" className="h-32 w-full" aria-hidden="true">
            {heights.flatMap((count, i) =>
                Array.from({ length: count }, (_, j) => (
                    <Sketch
                        key={`${i}-${j}`}
                        drawable={sketch.circle(LEFT + i * STEP, BASE - 4 - j * (DOT + 0.4), DOT - 1.2, {
                            fill: 'series-1',
                            fillStyle: 'solid',
                            strokeWidth: 0.8,
                            roughness: 0.6,
                            seed: i * 31 + j + 1,
                        })}
                        stroke="series-1"
                        fill="series-1"
                    />
                )),
            )}
            <Sketch drawable={sketch.curve(curve, { strokeWidth: 2.2, roughness: 0.7, seed: 7 })} stroke="series-2" />
            <Sketch drawable={sketch.line(6, BASE + 1, 214, BASE + 1, { strokeWidth: 1.6, seed: 3 })} />
        </svg>
    );
}
