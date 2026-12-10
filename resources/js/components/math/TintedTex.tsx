import 'katex/dist/katex.min.css';

import katex from 'katex';
import { useMemo } from 'react';

// Theme colors a term can take. The classes are spelled out so Tailwind generates them.
const TINTS = { 'series-1': 'text-series-1', 'series-2': 'text-series-2' };

// Wraps TeX so <TintedTex> draws it in a theme color, to match a region of a figure.
export const tint = (color: keyof typeof TINTS, tex: string) => `\\htmlClass{${TINTS[color]}}{${tex}}`;

interface Props {
    children: string;
    className?: string;
}

// Display math whose terms can be colored with `tint`. KaTeX's own \textcolor
// takes a fixed color, which would not follow dark mode, so terms get a class.
export function TintedTex({ children, className }: Props) {
    const html = useMemo(
        () =>
            katex.renderToString(children, {
                displayMode: true,
                throwOnError: false,
                output: 'htmlAndMathml',
                trust: (context) => context.command === '\\htmlClass',
                strict: (code: string) => (code === 'htmlExtension' ? 'ignore' : 'warn'),
            }),
        [children],
    );

    return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
