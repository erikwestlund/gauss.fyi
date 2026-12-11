import rough from 'roughjs';
import type { Drawable, Options } from 'roughjs/bin/core';

// rough.js as React elements: the generator returns path data, which React
// renders like any other SVG. A fixed seed keeps the sketch from re-jittering
// on every render.
//
// rough.js wants literal colors, but the theme changes with dark mode. So each
// drawable is generated with two marker colors, and <Sketch> swaps them for
// Tailwind classes: solid fills come back as filled paths, hachure fills as
// strokes in the fill color, and outlines as strokes in the stroke color.
const STROKE = '#000001';
const FILL = '#000002';

const generator = rough.generator({ options: { seed: 7, roughness: 1 } });

const marked = (options?: Options): Options => ({ ...options, stroke: STROKE, fill: options?.fill ? FILL : undefined });

export const sketch = {
    line: (x1: number, y1: number, x2: number, y2: number, options?: Options) =>
        generator.line(x1, y1, x2, y2, marked(options)),
    curve: (points: [number, number][], options?: Options) => generator.curve(points, marked(options)),
    // Straight segments between points, for paths that should look jagged.
    path: (points: [number, number][], options?: Options) => generator.linearPath(points, marked(options)),
    circle: (x: number, y: number, diameter: number, options?: Options) =>
        generator.circle(x, y, diameter, marked(options)),
    ellipse: (x: number, y: number, width: number, height: number, options?: Options) =>
        generator.ellipse(x, y, width, height, marked(options)),
    rectangle: (x: number, y: number, width: number, height: number, options?: Options) =>
        generator.rectangle(x, y, width, height, marked(options)),
    polygon: (points: [number, number][], options?: Options) => generator.polygon(points, marked(options)),
};

interface Props {
    drawable: Drawable;
    // Tailwind color names (like `ink` or `series-2`), so colors follow the theme.
    stroke?: string;
    fill?: string;
    hidden?: boolean;
    // A dash pattern for the outline, such as "6 5". rough.js does not carry its own into path data.
    dash?: string;
    // Draws the outline with the default dashes. Give the drawable `disableMultiStroke`, so the dashes stay clean.
    dashed?: boolean;
}

export function Sketch({ drawable, stroke = 'ink', fill = 'ink', dash, dashed = false }: Props) {
    return (
        <g aria-hidden="true">
            {generator.toPaths(drawable).map((path, i) => {
                const className =
                    path.fill === FILL
                        ? `fill-${fill} stroke-none`
                        : path.stroke === FILL
                          ? `stroke-${fill} fill-none`
                          : `stroke-${stroke} fill-none`;

                return (
                    <path
                        key={i}
                        d={path.d}
                        strokeWidth={path.strokeWidth}
                        strokeDasharray={path.fill === FILL ? undefined : (dash ?? (dashed ? '7 6' : undefined))}
                        className={className}
                    />
                );
            })}
        </g>
    );
}

// Every class Sketch can produce, spelled out so Tailwind generates them.
export const SKETCH_COLORS =
    'stroke-ink fill-ink stroke-ink-2 fill-ink-2 stroke-ink-3 fill-ink-3 stroke-series-1 fill-series-1 stroke-series-2 fill-series-2 stroke-series-3 fill-series-3 stroke-gold fill-gold stroke-red fill-red stroke-pink fill-pink stroke-water fill-water stroke-sky fill-sky stroke-sky-ink fill-sky-ink';
