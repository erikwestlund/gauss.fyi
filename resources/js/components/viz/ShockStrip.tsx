import { scaleLinear } from 'd3-scale';

import { Axis } from './Axis';
import { useWidth } from './useWidth';

interface Props {
    shocks: Float64Array | undefined;
    drawNumber: number;
    format: (value: number) => string;
}

const HEIGHT = 168;
const MARGIN = { top: 8, right: 16, bottom: 28, left: 16 };

// One draw, built up shock by shock: each row starts where the running total
// stood and ends where the next shock moved it. The last row ends at the sum.
export function ShockStrip({ shocks, drawNumber, format }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>(320);

    if (!shocks || shocks.length === 0) {
        return (
            <div ref={ref} className="flex h-[168px] items-center justify-center text-sm text-ink-3">
                Press Step or Play to draw a sum.
            </div>
        );
    }

    const totals = runningTotals(shocks);
    const values = [0, ...totals];
    const x = scaleLinear()
        .domain([Math.min(...values), Math.max(...values)])
        .nice()
        .range([MARGIN.left, width - MARGIN.right]);
    const rowHeight = (HEIGHT - MARGIN.top - MARGIN.bottom) / shocks.length;
    const barHeight = Math.max(1, Math.min(10, rowHeight - 1));
    const sum = totals[totals.length - 1];

    return (
        <div ref={ref}>
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`Draw ${drawNumber}: ${shocks.length} shocks add up to ${format(sum)}.`}
            >
                <line x1={x(0)} x2={x(0)} y1={MARGIN.top} y2={HEIGHT - MARGIN.bottom} className="stroke-rule" />
                {Array.from(shocks, (_, i) => {
                    const from = i === 0 ? 0 : totals[i - 1];
                    const to = totals[i];
                    const top = MARGIN.top + i * rowHeight + (rowHeight - barHeight) / 2;

                    return (
                        <rect
                            key={i}
                            x={Math.min(x(from), x(to))}
                            y={top}
                            width={Math.max(1, Math.abs(x(to) - x(from)))}
                            height={barHeight}
                            rx={Math.min(2, barHeight / 2)}
                            className="fill-series-1"
                        />
                    );
                })}
                <line
                    x1={x(sum)}
                    x2={x(sum)}
                    y1={MARGIN.top}
                    y2={HEIGHT - MARGIN.bottom}
                    strokeWidth={2}
                    className="stroke-ink"
                />
                <Axis scale={x} orient="bottom" transform={`translate(0, ${HEIGHT - MARGIN.bottom})`} ticks={5} />
            </svg>
        </div>
    );
}

function runningTotals(shocks: Float64Array): number[] {
    const totals: number[] = [];
    let total = 0;
    for (const shock of shocks) {
        total += shock;
        totals.push(total);
    }

    return totals;
}
