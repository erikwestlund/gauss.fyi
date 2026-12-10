import { type Axis as D3Axis, axisBottom, axisLeft } from 'd3-axis';
import type { ScaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import { useLayoutEffect, useRef } from 'react';

interface Props {
    scale: ScaleLinear<number, number>;
    orient: 'bottom' | 'left';
    transform?: string;
    ticks?: number;
    format?: (value: number) => string;
}

// D3 draws the axis into a group that React owns but never renders into.
export function Axis({ scale, orient, transform, ticks = 6, format }: Props) {
    const ref = useRef<SVGGElement>(null);

    useLayoutEffect(() => {
        if (!ref.current) return;

        const axis: D3Axis<number> = (orient === 'bottom' ? axisBottom<number>(scale) : axisLeft<number>(scale))
            .ticks(ticks)
            .tickSizeOuter(0);
        if (format) axis.tickFormat(format);

        select(ref.current).call(axis);
    }, [scale, orient, ticks, format]);

    return <g ref={ref} className="axis" transform={transform} aria-hidden="true" />;
}
