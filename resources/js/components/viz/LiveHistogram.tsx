import type { ScaleLinear } from 'd3-scale';
import { useLayoutEffect, useRef } from 'react';

import type { Histogram } from '@/lib/additive';

interface Props {
    histogram: Histogram;
    x: ScaleLinear<number, number>;
    y: ScaleLinear<number, number>;
    width: number;
    height: number;
    // Changes whenever the bars should be redrawn (new draws, a new color scheme).
    version: string;
}

// Bars on Canvas: the bin count is small, but this component redraws every
// animation frame while draws stream in, which Canvas handles cheaply.
export function LiveHistogram({ histogram, x, y, width, height, version }: Props) {
    const ref = useRef<HTMLCanvasElement>(null);

    useLayoutEffect(() => {
        const canvas = ref.current;
        const context = canvas?.getContext('2d');
        if (!canvas || !context) return;

        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);

        context.fillStyle = getComputedStyle(canvas).getPropertyValue('--color-series-1').trim();
        const baseline = y(0);

        for (let bin = 0; bin < histogram.bins; bin++) {
            const density = histogram.density(bin);
            if (density === 0) continue;

            const left = x(histogram.lo + bin * histogram.width);
            const right = x(histogram.lo + (bin + 1) * histogram.width);
            const top = Math.max(y(density), y.range()[1]);
            // A 1px surface gap on each side separates adjacent bars.
            drawBar(context, left + 1, top, Math.max(1, right - left - 2), baseline - top);
        }
    }, [histogram, x, y, width, height, version]);

    return <canvas ref={ref} style={{ width, height }} className="absolute inset-0" aria-hidden="true" />;
}

// Rounded at the data end only, square at the baseline.
function drawBar(context: CanvasRenderingContext2D, left: number, top: number, width: number, height: number) {
    const radius = Math.min(3, width / 2, height);

    context.beginPath();
    context.moveTo(left, top + height);
    context.lineTo(left, top + radius);
    context.arcTo(left, top, left + radius, top, radius);
    context.lineTo(left + width - radius, top);
    context.arcTo(left + width, top, left + width, top + radius, radius);
    context.lineTo(left + width, top + height);
    context.closePath();
    context.fill();
}
