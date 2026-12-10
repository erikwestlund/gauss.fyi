import { useMemo } from 'react';

import { posteriorAt } from '@/lib/bayes';

import { Sketch, sketch } from './rough';

interface Props {
    // The current prior and likelihoods, each from 0 to 1.
    prior: number;
    likelihoodLibrarians: number;
    likelihoodFarmers: number;
}

const WIDTH = 320;
const HEIGHT = 286;
const LEFT = 52;
const RIGHT = 14;
const TOP = 14;
const BOTTOM = 46;
const TICKS = [0, 0.5, 1];

const x = (prior: number) => LEFT + prior * (WIDTH - LEFT - RIGHT);
const y = (posterior: number) => HEIGHT - BOTTOM - posterior * (HEIGHT - TOP - BOTTOM);
const percent = (value: number) => `${Math.round(value * 100)}%`;

// The posterior as a function of the prior, for fixed likelihoods, with the
// current prior marked. The dashed diagonal is where the posterior equals the
// prior, which is the curve when both likelihoods are equal.
export function PosteriorCurve({ prior, likelihoodLibrarians, likelihoodFarmers }: Props) {
    const posterior = posteriorAt(prior, likelihoodLibrarians, likelihoodFarmers);
    const curve = useMemo(() => {
        const points = Array.from({ length: 41 }, (_, i) => {
            const p = i / 40;
            return [x(p), y(posteriorAt(p, likelihoodLibrarians, likelihoodFarmers))] as [number, number];
        });

        return sketch.curve(points, { roughness: 0.5, strokeWidth: 2.4, seed: 5 });
    }, [likelihoodLibrarians, likelihoodFarmers]);

    return (
        <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-auto w-full max-w-[320px]"
            role="img"
            aria-label={`The posterior plotted against the prior. At the current prior of ${(prior * 100).toFixed(1)}%, the posterior is ${(posterior * 100).toFixed(1)}%.`}
        >
            <Sketch drawable={AXES.x} />
            <Sketch drawable={AXES.y} />
            {TICKS.map((tick) => (
                <g key={tick} className="fill-ink-2 font-mono text-[11px]">
                    <text x={x(tick)} y={HEIGHT - BOTTOM + 16} textAnchor="middle">
                        {percent(tick)}
                    </text>
                    <text x={LEFT - 8} y={y(tick) + 4} textAnchor="end">
                        {percent(tick)}
                    </text>
                </g>
            ))}
            <text x={x(0.5)} y={HEIGHT - 8} textAnchor="middle" className="fill-ink-2 text-[12px] font-semibold">
                Prior
            </text>
            <text
                transform={`translate(13 ${y(0.5)}) rotate(-90)`}
                textAnchor="middle"
                className="fill-ink-2 text-[12px] font-semibold"
            >
                Posterior
            </text>

            <line
                x1={x(0)}
                y1={y(0)}
                x2={x(1)}
                y2={y(1)}
                strokeWidth={1.4}
                strokeDasharray="5 5"
                className="stroke-ink-3"
            />
            <Sketch drawable={curve} />

            <line
                x1={x(prior)}
                y1={y(0)}
                x2={x(prior)}
                y2={y(posterior)}
                strokeWidth={1.2}
                strokeDasharray="2 4"
                className="stroke-ink-2"
            />
            <line
                x1={x(0)}
                y1={y(posterior)}
                x2={x(prior)}
                y2={y(posterior)}
                strokeWidth={1.2}
                strokeDasharray="2 4"
                className="stroke-ink-2"
            />
            <circle cx={x(prior)} cy={y(posterior)} r={6.5} strokeWidth={2} className="fill-gold stroke-ink" />
        </svg>
    );
}

const AXES = {
    x: sketch.line(x(0), y(0), x(1) + 6, y(0), { roughness: 0.6, strokeWidth: 1.6, seed: 2 }),
    y: sketch.line(x(0), y(0), x(0), y(1) - 6, { roughness: 0.6, strokeWidth: 1.6, seed: 4 }),
};
