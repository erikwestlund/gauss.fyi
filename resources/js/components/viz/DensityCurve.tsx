import type { ScaleLinear } from 'd3-scale';
import { line } from 'd3-shape';

interface Props {
    xs: ArrayLike<number>;
    ys: ArrayLike<number>;
    x: ScaleLinear<number, number>;
    y: ScaleLinear<number, number>;
    className?: string;
}

// A density as one SVG path. A few hundred points is plenty for a smooth curve.
export function DensityCurve({ xs, ys, x, y, className }: Props) {
    const points = Array.from({ length: xs.length }, (_, i) => [x(xs[i]), y(ys[i])] as [number, number]);
    const path = line()(points) ?? '';

    return <path d={path} fill="none" strokeWidth={2} strokeLinejoin="round" className={className} />;
}
