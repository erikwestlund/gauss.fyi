import 'katex/dist/katex.min.css';

import katex from 'katex';
import { useMemo } from 'react';

interface Props {
    children: string;
    display?: boolean;
    className?: string;
}

// Renders TeX with KaTeX. Pass live numbers into the string; the HTML is
// memoized on the string, so unchanged math does not re-render.
export function Tex({ children, display = false, className }: Props) {
    const html = useMemo(
        () => katex.renderToString(children, { displayMode: display, throwOnError: false, output: 'htmlAndMathml' }),
        [children, display],
    );
    const Tag = display ? 'div' : 'span';

    return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
