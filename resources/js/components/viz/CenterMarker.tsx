import type { LineScale } from './CritterLine';
import { Sketch, sketch } from './rough';

interface Props {
    scale: LineScale;
    value: number;
    // Shown at the top of the line, such as "mean 170.2 cm".
    label: string;
    // Draws a small triangle under the number line, as if the line rested on it.
    fulcrum?: boolean;
}

// A dashed line marking a center on a CritterLine, drawn with its `over` prop.
export function CenterMarker({ scale, value, label, fulcrum = false }: Props) {
    const x = scale.x(value);
    const anchor = x < scale.left + 60 ? 'start' : x > scale.right - 60 ? 'end' : 'middle';

    return (
        <g aria-hidden="true" className="pointer-events-none">
            <Sketch
                drawable={sketch.line(x, scale.top + 6, x, scale.baseline, {
                    strokeWidth: 2.2,
                    roughness: 0.4,
                    disableMultiStroke: true,
                })}
                stroke="series-2"
                dashed
            />
            <text x={x} y={scale.top} textAnchor={anchor} className="fill-series-2 text-[13px] font-semibold">
                {label}
            </text>
            {fulcrum && (
                <Sketch
                    drawable={sketch.polygon(
                        [
                            [x, scale.baseline + 1],
                            [x - 7, scale.baseline + 11],
                            [x + 7, scale.baseline + 11],
                        ],
                        { fill: 'fill', fillStyle: 'solid', strokeWidth: 1.2, roughness: 0.4 },
                    )}
                    stroke="series-2"
                    fill="series-2"
                />
            )}
        </g>
    );
}
