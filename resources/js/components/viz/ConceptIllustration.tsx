import { Critter } from './Critters';
import { Sketch, sketch } from './rough';

// Hand-drawn pictures for topic cards, one per topic, each showing the page's
// central idea. Every shape is fixed, so a picture is the same on every load.
// An unknown topic gets the pile of dots under a normal curve.
export function ConceptIllustration({ slug }: { slug?: string }) {
    const Picture = PICTURES[slug ?? ''] ?? Bell;

    return (
        <svg viewBox="0 0 220 120" className="h-32 w-full" aria-hidden="true">
            <Picture />
        </svg>
    );
}

const BASE = 112;
const normal = (z: number) => Math.exp((-z * z) / 2);
const axis = (seed: number) => (
    <Sketch drawable={sketch.line(6, BASE + 1, 214, BASE + 1, { strokeWidth: 1.6, seed })} />
);
const dot = (x: number, y: number, size: number, tone: string, seed: number) => (
    <Sketch
        key={`${x}-${y}`}
        drawable={sketch.circle(x, y, size, { fill: tone, fillStyle: 'solid', strokeWidth: 0.8, roughness: 0.6, seed })}
        stroke={tone}
        fill={tone}
    />
);

// Normal distributions in nature: a pile of dots under a normal curve.
function Bell() {
    const columns = 23;
    const step = 8.4;
    const left = 18;
    const size = 7;
    const heights = Array.from({ length: columns }, (_, i) => Math.round(11 * normal((i - (columns - 1) / 2) / 3.6)));
    const curve = Array.from({ length: 49 }, (_, i) => {
        const x = left - 6 + (i * (step * (columns - 1) + 12)) / 48;
        const z = (x - left - (step * (columns - 1)) / 2) / (3.6 * step);
        return [x, BASE - 4 - 11 * (size + 0.4) * normal(z)] as [number, number];
    });

    return (
        <>
            {heights.flatMap((count, i) =>
                Array.from({ length: count }, (_, j) =>
                    dot(left + i * step, BASE - 4 - j * (size + 0.4), size - 1.2, 'series-1', i * 31 + j + 1),
                ),
            )}
            <Sketch drawable={sketch.curve(curve, { strokeWidth: 2.2, roughness: 0.7, seed: 7 })} stroke="series-2" />
            {axis(3)}
        </>
    );
}

// Sampling distributions: a skewed population on the left, and a narrow pile
// of sample means on the right.
function Sampling() {
    const bars = [34, 52, 44, 30, 20, 13, 9, 6, 4, 3];
    const means = [1, 3, 6, 8, 6, 3, 1];

    return (
        <>
            {bars.map((height, i) => (
                <Sketch
                    key={i}
                    drawable={sketch.rectangle(12 + i * 9, BASE - height, 9, height, {
                        fill: 'series-1',
                        fillStyle: 'hachure',
                        hachureGap: 3,
                        strokeWidth: 1.2,
                        seed: 40 + i,
                    })}
                    stroke="series-1"
                    fill="series-1"
                />
            ))}
            <Sketch
                drawable={sketch.curve(
                    [
                        [110, 62],
                        [124, 56],
                        [136, 62],
                    ],
                    { strokeWidth: 1.8, roughness: 0.8, seed: 5 },
                )}
                stroke="ink-3"
            />
            <Sketch drawable={sketch.line(134, 58, 138, 63, { strokeWidth: 1.8, seed: 6 })} stroke="ink-3" />
            {means.flatMap((count, i) =>
                Array.from({ length: count }, (_, j) =>
                    dot(160 + i * 7.5, BASE - 4 - j * 7.4, 5.8, 'series-1', 70 + i * 9 + j),
                ),
            )}
            <Sketch
                drawable={sketch.curve(
                    Array.from({ length: 25 }, (_, i) => {
                        const x = 150 + (i * 65) / 24;
                        return [x, BASE - 4 - 60 * normal((x - 182.5) / 9.5)] as [number, number];
                    }),
                    { strokeWidth: 2, roughness: 0.7, seed: 8 },
                )}
                stroke="series-2"
            />
            {axis(9)}
        </>
    );
}

// Linear regression: a cloud of points, the line through their means, and a
// normal curve drawn sideways at one value.
function Regression() {
    const points: [number, number][] = [
        [24, 92],
        [32, 84],
        [38, 95],
        [46, 78],
        [52, 86],
        [60, 74],
        [66, 82],
        [72, 66],
        [80, 76],
        [86, 62],
        [92, 70],
        [100, 58],
        [106, 66],
        [112, 52],
        [120, 60],
        [128, 47],
        [134, 55],
        [142, 42],
        [150, 50],
        [156, 38],
        [164, 45],
        [172, 32],
        [180, 40],
        [188, 28],
        [196, 34],
    ];
    const line = (x: number) => 98 - 0.37 * (x - 20);
    const sliceX = 120;
    const mean = line(sliceX);

    return (
        <>
            {points.map(([x, y], i) => dot(x, y, 5, 'series-1', 100 + i))}
            <Sketch drawable={sketch.line(16, line(16), 204, line(204), { strokeWidth: 2, seed: 11 })} />
            <Sketch
                drawable={sketch.curve(
                    Array.from({ length: 21 }, (_, i) => {
                        const y = mean - 24 + (i * 48) / 20;
                        return [sliceX + 24 * normal((y - mean) / 8), y] as [number, number];
                    }),
                    { strokeWidth: 2, roughness: 0.6, seed: 12 },
                )}
                stroke="red"
            />
            <Sketch
                drawable={sketch.line(sliceX, mean - 26, sliceX, mean + 26, { strokeWidth: 1.4, seed: 13 })}
                stroke="red"
            />
            {axis(14)}
        </>
    );
}

// Interaction effects: two groups whose lines have different slopes.
function Interaction() {
    const blue: [number, number][] = [
        [24, 70],
        [46, 66],
        [70, 64],
        [96, 60],
        [122, 58],
        [150, 54],
        [178, 52],
        [200, 49],
    ];
    const orange: [number, number][] = [
        [24, 96],
        [46, 90],
        [70, 80],
        [96, 74],
        [122, 64],
        [150, 54],
        [178, 44],
        [200, 36],
    ];

    return (
        <>
            {blue.map(([x, y], i) => dot(x, y + (i % 2 ? 5 : -5), 5, 'series-1', 140 + i))}
            {orange.map(([x, y], i) => dot(x, y + (i % 2 ? -5 : 5), 5, 'series-2', 160 + i))}
            <Sketch drawable={sketch.line(16, 71, 206, 48, { strokeWidth: 2, seed: 15 })} stroke="series-1" />
            <Sketch drawable={sketch.line(16, 98, 206, 34, { strokeWidth: 2, seed: 16 })} stroke="series-2" />
            {axis(17)}
        </>
    );
}

// Odds-ratio collapsibility: two subgroup curves and their average, which is flatter.
function Collapsibility() {
    const logistic = (x: number, shift: number) => 1 / (1 + Math.exp(-(x - shift) / 14));
    const y = (p: number) => BASE - 6 - p * 88;
    const curve = (fn: (x: number) => number) =>
        Array.from({ length: 41 }, (_, i) => {
            const x = 14 + (i * 192) / 40;
            return [x, y(fn(x))] as [number, number];
        });

    return (
        <>
            <Sketch
                drawable={sketch.curve(
                    curve((x) => logistic(x, 70)),
                    { strokeWidth: 2, roughness: 0.6, seed: 21 },
                )}
                stroke="series-3"
            />
            <Sketch
                drawable={sketch.curve(
                    curve((x) => logistic(x, 150)),
                    { strokeWidth: 2, roughness: 0.6, seed: 22 },
                )}
                stroke="series-3"
            />
            <Sketch
                drawable={sketch.curve(
                    curve((x) => (logistic(x, 70) + logistic(x, 150)) / 2),
                    {
                        strokeWidth: 2.4,
                        roughness: 0.6,
                        seed: 23,
                    },
                )}
                stroke="gold"
                dashed
            />
            {axis(24)}
        </>
    );
}

// Marginalization: a table of shares, summed down each column into a margin row.
function Marginalization() {
    const left = 46;
    const top = 10;
    const cell = 32;
    const shares = [
        [0.9, 0.5, 0.2],
        [0.6, 0.35, 0.15],
        [0.3, 0.2, 0.1],
    ];

    return (
        <>
            {shares.flatMap((row, r) =>
                row.map((share, c) => (
                    <Sketch
                        key={`${r}-${c}`}
                        drawable={sketch.rectangle(left + c * cell, top + r * (cell - 8), cell - 4, cell - 12, {
                            fill: 'series-1',
                            fillStyle: share > 0.5 ? 'solid' : 'hachure',
                            hachureGap: 6 - share * 4,
                            strokeWidth: 1.2,
                            seed: 30 + r * 3 + c,
                        })}
                        stroke="series-1"
                        fill="series-1"
                    />
                )),
            )}
            <Sketch drawable={sketch.line(left - 6, 88, left + 3 * cell + 2, 88, { strokeWidth: 2, seed: 40 })} />
            {[0, 1, 2].map((c) => (
                <Sketch
                    key={c}
                    drawable={sketch.rectangle(left + c * cell, 93, cell - 4, 16, {
                        fill: 'gold',
                        fillStyle: 'solid',
                        strokeWidth: 1.4,
                        seed: 41 + c,
                    })}
                    stroke="ink"
                    fill="gold"
                />
            ))}
            <Sketch
                drawable={sketch.curve(
                    [
                        [160, 28],
                        [178, 58],
                        [162, 96],
                    ],
                    { strokeWidth: 1.8, roughness: 0.8, seed: 45 },
                )}
                stroke="ink-3"
            />
            <Sketch drawable={sketch.line(162, 96, 170, 92, { strokeWidth: 1.8, seed: 46 })} stroke="ink-3" />
            <Sketch drawable={sketch.line(162, 96, 166, 87, { strokeWidth: 1.8, seed: 47 })} stroke="ink-3" />
        </>
    );
}

// Bayes' rule: a grid of people split by the prior. Filled figures fit the evidence.
function Bayes() {
    const columns = 21;
    const rows = 6;

    return (
        <>
            {Array.from({ length: columns }, (_, c) =>
                Array.from({ length: rows }, (_, r) => {
                    const librarian = c === 0;
                    const fits = librarian ? r >= 3 : r === rows - 1 && c % 2 === 0;
                    const tone = librarian ? 'series-1' : 'series-2';
                    const x = 16 + c * 9.4 + (librarian ? 0 : 6);
                    const y = 22 + r * 14;
                    return (
                        <Sketch
                            key={`${c}-${r}`}
                            drawable={sketch.circle(x, y, 6.5, {
                                fill: fits ? tone : undefined,
                                fillStyle: 'solid',
                                strokeWidth: 1,
                                roughness: 0.5,
                                seed: 60 + c * rows + r,
                            })}
                            stroke={tone}
                            fill={tone}
                        />
                    );
                }),
            )}
            <Sketch drawable={sketch.line(24, 10, 24, 104, { strokeWidth: 2, seed: 61 })} />
            {axis(62)}
        </>
    );
}

// Logit: an S-shaped probability curve bounded by 0 and 1, with the midpoint marked.
function Logit() {
    const curve = Array.from({ length: 33 }, (_, i) => {
        const u = i / 32;
        const x = 22 + u * 196;
        const eta = -5 + u * 10;
        const p = 1 / (1 + Math.exp(-eta));
        return [x, 96 - p * 74] as [number, number];
    });

    return (
        <>
            <Sketch
                drawable={sketch.line(22, 22, 218, 22, { strokeWidth: 1.2, strokeLineDash: [4, 4], seed: 70 })}
                stroke="ink-3"
            />
            <Sketch
                drawable={sketch.line(22, 59, 218, 59, { strokeWidth: 1.1, strokeLineDash: [3, 5], seed: 71 })}
                stroke="ink-3"
            />
            <Sketch drawable={sketch.curve(curve, { strokeWidth: 2.6, roughness: 0.7, seed: 72 })} stroke="series-1" />
            <Sketch
                drawable={sketch.circle(120, 59, 9, {
                    fill: 'fill',
                    fillStyle: 'solid',
                    strokeWidth: 1.6,
                    roughness: 0.5,
                    seed: 73,
                })}
                stroke="series-2"
                fill="series-2"
            />
            {axis(74)}
        </>
    );
}

// Standard deviation: a row of critters, their center, and a band one
// standard deviation either side of it.
function Spread() {
    const critters = [
        [40, 'cats'],
        [78, 'people'],
        [112, 'lobsters'],
        [146, 'snails'],
        [184, 'cacti'],
    ] as const;

    return (
        <>
            <Sketch
                drawable={sketch.rectangle(70, 30, 84, 82, {
                    fill: 'fill',
                    fillStyle: 'hachure',
                    hachureGap: 6,
                    strokeWidth: 0.1,
                    roughness: 0.6,
                    seed: 80,
                })}
                stroke="series-1"
                fill="series-1"
            />
            <Sketch
                drawable={sketch.line(112, 18, 112, BASE, { strokeWidth: 1.8, seed: 81, disableMultiStroke: true })}
                stroke="series-2"
                dashed
            />
            <Sketch drawable={sketch.line(72, 22, 152, 22, { strokeWidth: 1.4, seed: 82 })} stroke="series-1" />
            <Sketch
                drawable={sketch.path(
                    [
                        [78, 17],
                        [72, 22],
                        [78, 27],
                    ],
                    { strokeWidth: 1.4, seed: 83 },
                )}
                stroke="series-1"
            />
            <Sketch
                drawable={sketch.path(
                    [
                        [146, 17],
                        [152, 22],
                        [146, 27],
                    ],
                    { strokeWidth: 1.4, seed: 84 },
                )}
                stroke="series-1"
            />
            {critters.map(([x, id]) => (
                <g key={id} transform={`translate(${x} ${BASE - 1}) scale(1.25)`}>
                    <Critter id={id} />
                </g>
            ))}
            {axis(85)}
        </>
    );
}

// Covariance: points rising together, with dashed lines at both means and a
// deviation rectangle from one point to where they cross.
function Covariance() {
    const points = [
        [34, 92],
        [58, 84],
        [80, 76],
        [100, 62],
        [122, 66],
        [142, 48],
        [164, 40],
        [188, 30],
    ] as const;
    const mx = 111;
    const my = 62;

    return (
        <>
            <Sketch
                drawable={sketch.rectangle(mx, 30, 188 - mx, my - 30, {
                    fill: 'fill',
                    fillStyle: 'hachure',
                    hachureGap: 6,
                    strokeWidth: 0.8,
                    roughness: 0.6,
                    seed: 90,
                })}
                stroke="series-1"
                fill="series-1"
            />
            <Sketch
                drawable={sketch.rectangle(34, my, mx - 34, 92 - my, {
                    fill: 'fill',
                    fillStyle: 'hachure',
                    hachureGap: 6,
                    strokeWidth: 0.8,
                    roughness: 0.6,
                    seed: 91,
                })}
                stroke="series-1"
                fill="series-1"
            />
            <Sketch
                drawable={sketch.line(mx, 14, mx, BASE, { strokeWidth: 1.6, seed: 92, disableMultiStroke: true })}
                stroke="series-3"
                dashed
            />
            <Sketch
                drawable={sketch.line(14, my, 206, my, { strokeWidth: 1.6, seed: 93, disableMultiStroke: true })}
                stroke="series-3"
                dashed
            />
            {points.map(([x, y], i) => dot(x, y, 9, 'series-2', 94 + i))}
            {axis(102)}
        </>
    );
}

// Degrees of freedom: points on a line around a fixed mean, the last one faded
// inside a dashed outline because the mean decides where it goes.
function Freedom() {
    const free = [44, 76, 98, 132, 150];
    const forced = 178;

    return (
        <>
            <Sketch
                drawable={sketch.line(110, 30, 110, BASE, { strokeWidth: 1.8, seed: 101, disableMultiStroke: true })}
                stroke="series-3"
                dashed
            />
            {free.map((x, i) => dot(x, BASE - 12, 15, 'series-1', 102 + i))}
            <Sketch
                drawable={sketch.rectangle(forced - 13, BASE - 26, 26, 26, {
                    strokeWidth: 1.2,
                    roughness: 0.6,
                    seed: 108,
                })}
                stroke="ink-3"
                dashed
            />
            <g opacity={0.45}>{dot(forced, BASE - 12, 15, 'series-1', 109)}</g>
            {axis(110)}
        </>
    );
}

const PICTURES: Record<string, () => React.JSX.Element> = {
    'standard-deviation': Spread,
    covariance: Covariance,
    'degrees-of-freedom': Freedom,
    'normal-distributions-in-nature': Bell,
    'sampling-distributions': Sampling,
    'linear-regression': Regression,
    'interaction-effects': Interaction,
    'odds-ratio-collapsibility': Collapsibility,
    marginalization: Marginalization,
    logit: Logit,
    'bayes-rule': Bayes,
};
