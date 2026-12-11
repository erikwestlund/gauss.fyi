import type { LineScale } from './CritterLine';
import { Sketch, sketch } from './rough';

interface Props {
    scale: LineScale;
    center: number;
    // How far the band reaches either side of the center.
    spread: number;
    // Shown over the arrow across one side, such as "1 SD = 0.46 kg".
    label: string;
}

// A shaded band from one spread below a center to one spread above it, drawn
// under a CritterLine with its `under` prop, with a labeled arrow from the
// center to the band's upper edge. Give the line about 50px of headroom. It
// also works on any chart with a horizontal value scale, given a LineScale.
export function SpreadBand({ scale, center, spread, label }: Props) {
    const from = Math.max(scale.left - 10, scale.x(center - spread));
    const to = Math.min(scale.right + 10, scale.x(center + spread));
    const middle = scale.x(center);
    // The arrow and its label sit in the room above the critters and the mean's label.
    const arrowY = scale.top - 22;

    return (
        <g aria-hidden="true" className="pointer-events-none">
            <rect
                x={from}
                y={scale.top - 6}
                width={Math.max(0, to - from)}
                height={scale.baseline - scale.top + 6}
                rx={6}
                className="fill-series-1 opacity-15"
            />
            <Sketch
                drawable={sketch.line(from, scale.top - 6, from, scale.baseline, { strokeWidth: 1.4, roughness: 0.4 })}
                stroke="series-1"
            />
            <Sketch
                drawable={sketch.line(to, scale.top - 6, to, scale.baseline, { strokeWidth: 1.4, roughness: 0.4 })}
                stroke="series-1"
            />
            {to - middle > 24 && (
                <>
                    <Sketch
                        drawable={sketch.line(middle + 4, arrowY, to - 4, arrowY, { strokeWidth: 1.6, roughness: 0.4 })}
                        stroke="series-1"
                    />
                    <Sketch
                        drawable={sketch.path(
                            [
                                [to - 10, arrowY - 5],
                                [to - 4, arrowY],
                                [to - 10, arrowY + 5],
                            ],
                            { strokeWidth: 1.6, roughness: 0.4 },
                        )}
                        stroke="series-1"
                    />
                    <text
                        x={(middle + to) / 2}
                        y={arrowY - 7}
                        textAnchor="middle"
                        paintOrder="stroke"
                        strokeWidth={4}
                        strokeLinejoin="round"
                        className="fill-series-1 stroke-card text-[12px] font-semibold"
                    >
                        {label}
                    </text>
                </>
            )}
        </g>
    );
}
