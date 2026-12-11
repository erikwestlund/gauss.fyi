import type { ReactNode } from 'react';

interface Props {
    heading: string;
    // One short line for a gesture the control can't show, such as "Press and drag to draw".
    hint?: string;
    children: ReactNode;
}

// A control with a plain heading above it, for building a figure's inputs one
// row at a time: "Pick a subject", "How many?", "Draw a distribution".
export function Field({ heading, hint, children }: Props) {
    return (
        <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-baseline gap-x-3">
                <h3 className="text-base font-bold text-ink">{heading}</h3>
                {hint && <p className="text-sm text-ink-3">{hint}</p>}
            </div>
            {children}
        </section>
    );
}
