import type { Example } from '@/lib/examples';

import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

interface Props {
    example: Example;
    // [noise, part₁, …, part_k] for the latest draw, without the center.
    parts: Float64Array | undefined;
    format: (value: number) => string;
}

// The pieces that made up the latest draw: genes as beans, steps and errors
// as the running total they trace.
export function DrawParts({ example, parts, format }: Props) {
    if (!parts) {
        return <p className="text-sm text-ink-3">Add a {example.item.one} to see what it is made of.</p>;
    }

    const shocks = Array.from(parts.subarray(1));
    const total = example.center + parts.reduce((sum, part) => sum + part, 0);

    return (
        <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-ink-2">
                {example.id === 'genetics' ? 'Their' : 'Its'} {shocks.length}{' '}
                {shocks.length === 1 ? example.part.one : example.part.many}
            </h3>
            {example.shock === 'coin' ? <Beans shocks={shocks} /> : <Trace shocks={shocks} format={format} />}
            <p className="font-mono text-[13px] leading-snug text-series-2">
                {caption(example, shocks, total, format)}
            </p>
        </div>
    );
}

function Beans({ shocks }: { shocks: number[] }) {
    return (
        <div className="flex flex-wrap gap-1" role="list" aria-label="Gene variants">
            {shocks.map((shock, i) => (
                <span
                    key={i}
                    role="listitem"
                    aria-label={shock > 0 ? 'taller variant' : 'shorter variant'}
                    className={`grid h-6 w-[18px] place-items-center rounded-[50%_50%_46%_46%] border-2 border-ink font-mono text-[11px] font-semibold ${shock > 0 ? 'bg-series-3 text-white' : 'bg-card text-ink-3'}`}
                >
                    {shock > 0 ? '+' : '−'}
                </span>
            ))}
        </div>
    );
}

const TRACE_HEIGHT = 96;

// The running total after each part, drawn as a hand-sketched path from 0.
function Trace({ shocks, format }: { shocks: number[]; format: (value: number) => string }) {
    const [ref, width] = useWidth<HTMLDivElement>(280);
    const totals = shocks.reduce<number[]>((acc, shock) => [...acc, (acc.at(-1) ?? 0) + shock], [0]);
    const extent = Math.max(1e-9, ...totals.map(Math.abs));
    const x = (i: number) => 4 + (i / Math.max(1, totals.length - 1)) * (width - 8);
    const y = (value: number) => TRACE_HEIGHT / 2 - (value / extent) * (TRACE_HEIGHT / 2 - 8);
    const points = totals.map((total, i) => [x(i), y(total)] as [number, number]);

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={TRACE_HEIGHT}
                role="img"
                aria-label={`Running total ends at ${format(totals.at(-1) ?? 0)}`}
            >
                <Sketch
                    drawable={sketch.line(4, y(0), width - 4, y(0), { strokeWidth: 1, roughness: 0.6 })}
                    stroke="ink-3"
                />
                <Sketch drawable={sketch.curve(points, { strokeWidth: 1.8, roughness: 0.5 })} stroke="series-1" />
                <circle
                    cx={points.at(-1)?.[0]}
                    cy={points.at(-1)?.[1]}
                    r={4}
                    className="fill-series-2 stroke-ink"
                    strokeWidth={1.5}
                />
            </svg>
        </div>
    );
}

function caption(example: Example, shocks: number[], total: number, format: (value: number) => string): string {
    const sum = shocks.reduce((acc, shock) => acc + shock, 0);

    switch (example.id) {
        case 'genetics': {
            const taller = shocks.filter((shock) => shock > 0).length;
            return `${taller} taller ${taller === 1 ? 'variant' : 'variants'}, ${shocks.length - taller} shorter, plus environment: ${format(total)}`;
        }
        case 'diffusion':
            return `Ends ${format(Math.abs(sum))} ${sum >= 0 ? 'right' : 'left'} of where it started.`;
        case 'measurement':
            return `The ${shocks.length} ${shocks.length === 1 ? 'error adds' : 'errors add'} up to ${sum >= 0 ? '+' : '−'}${format(Math.abs(sum))}.`;
    }
}
