import { Sketch, sketch } from './rough';
import { useWidth } from './useWidth';

export interface Interval {
    center: number;
    half: number;
}

interface Props {
    intervals: Interval[];
    // The population's mean, which each interval either contains or misses.
    mu: number;
    // The value axis: the chart shows mu ± span.
    span: number;
    format: (value: number) => string;
    description: string;
}

const HEIGHT = 280;
const MARGIN = { top: 12, right: 10, bottom: 12, left: 10 };

// One vertical bar per sample: its interval, with a dot at the sample average.
// A dashed line marks μ. Intervals that miss μ are drawn in red.
export function IntervalLadder({ intervals, mu, span, format, description }: Props) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const slot = plotWidth / Math.max(1, intervals.length);
    const top = MARGIN.top;
    const bottom = HEIGHT - MARGIN.bottom;
    const y = (value: number) => {
        const position = bottom - ((value - (mu - span)) / (2 * span)) * (bottom - top);
        return Math.min(bottom, Math.max(top, position));
    };

    return (
        <div ref={ref} className="relative" style={{ height: HEIGHT }}>
            <svg width={width} height={HEIGHT} className="absolute inset-0" role="img" aria-label={description}>
                {intervals.map(({ center, half }, i) => {
                    const at = MARGIN.left + (i + 0.5) * slot;
                    const misses = Math.abs(center - mu) > half;

                    return (
                        <g key={i} className={misses ? 'stroke-red' : 'stroke-series-1'}>
                            <line
                                x1={at}
                                x2={at}
                                y1={y(center - half)}
                                y2={y(center + half)}
                                strokeWidth={Math.max(1.5, Math.min(4, slot * 0.45))}
                                strokeLinecap="round"
                                opacity={misses ? 1 : 0.65}
                            />
                            <circle
                                cx={at}
                                cy={y(center)}
                                r={Math.max(1.5, Math.min(3.2, slot * 0.4))}
                                className={misses ? 'fill-red stroke-none' : 'fill-ink stroke-none'}
                            />
                        </g>
                    );
                })}
                <Sketch
                    drawable={sketch.line(MARGIN.left, y(mu), width - MARGIN.right, y(mu), {
                        strokeWidth: 2,
                        strokeLineDash: [6, 5],
                    })}
                    stroke="gold"
                />
            </svg>
            <span className="absolute top-0 left-0 rounded-md bg-card/85 px-1 font-mono text-[11px] text-ink-2">
                {format(mu + span)}
            </span>
            <span className="absolute bottom-0 left-0 rounded-md bg-card/85 px-1 font-mono text-[11px] text-ink-2">
                {format(mu - span)}
            </span>
            <span
                className="absolute right-0 rounded-md bg-card/85 px-1 font-mono text-[12px] text-gold"
                style={{ top: y(mu) - 22 }}
            >
                μ = {format(mu)}
            </span>
        </div>
    );
}
