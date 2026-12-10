import { type ReactNode, useEffect, useRef } from 'react';

import { SourceList } from '@/components/cite/Cite';
import type { ReferenceId } from '@/lib/references';

export interface Step {
    // Short name for the step list, e.g. "One sighting".
    label: string;
    title: string;
    body: ReactNode;
    figure: ReactNode;
    controls?: ReactNode;
    // Sources for the step's claims, listed under Back and Next.
    sources?: ReferenceId[];
}

interface Props {
    steps: Step[];
    current: number;
    onChange: (step: number) => void;
    // Shown at the right of the step indicator, e.g. a Share button.
    actions?: ReactNode;
    // A sticky bar at the top of the step column, such as a ContextBar.
    bar?: ReactNode;
}

// A step's anchor in the URL, from its label: "One sighting" is #one-sighting.
const anchorOf = (step: Step) =>
    step.label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

// One idea at a time: a step's text, its figure, and Back and Next. On wide
// screens a numbered step list on the left jumps to any step; narrow screens
// show a row of dots instead. The URL's anchor names the current step, so a
// reload or a shared link opens the same step. A page with a sticky `bar` at the
// top of the step column sets --walkthrough-scroll-top to where a scrolled-to
// heading should stop, below the bar.
export function Walkthrough({ steps, current, onChange, actions, bar }: Props) {
    const step = steps[Math.min(current, steps.length - 1)];
    const index = steps.indexOf(step);
    const heading = useRef<HTMLHeadingElement>(null);
    const shown = useRef(index);

    const stepAt = (hash: string) => steps.findIndex((s) => `#${anchorOf(s)}` === hash);

    const scrollToStep = () => {
        requestAnimationFrame(() => {
            const top = heading.current?.getBoundingClientRect().top ?? 0;
            if (top < 0 || top > window.innerHeight) heading.current?.scrollIntoView({ block: 'start' });
        });
    };

    const go = (next: number) => {
        onChange(next);
        scrollToStep();
    };

    // Open the step the URL names, and follow later edits to the anchor.
    useEffect(() => {
        const open = () => {
            const named = stepAt(window.location.hash);
            if (named >= 0 && named !== shown.current) go(named);
        };
        open();
        window.addEventListener('hashchange', open);
        return () => window.removeEventListener('hashchange', open);
        // The steps' labels are fixed for a walkthrough.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Keep the anchor on the current step. Replacing the entry keeps Inertia's
    // page state, so Back still leaves the page instead of stepping through it.
    useEffect(() => {
        if (index === shown.current) return;
        shown.current = index;
        window.history.replaceState(window.history.state, '', `#${anchorOf(step)}`);
    }, [index, step]);

    return (
        <div className="lg:grid lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:gap-8">
            <nav aria-label="Steps" className="hidden lg:block">
                <ol className="sticky top-(--walkthrough-top,1.5rem) flex flex-col gap-1 border-r border-rule pr-4">
                    {steps.map((s, i) => (
                        <li key={s.label}>
                            <button
                                type="button"
                                onClick={() => go(i)}
                                aria-current={i === index ? 'step' : undefined}
                                className={`flex w-full items-start gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm transition-colors motion-reduce:transition-none ${i === index ? 'bg-paper-2 font-semibold text-ink' : 'text-ink-2 hover:bg-paper-2/60 hover:text-ink'}`}
                            >
                                <span
                                    className={`mt-px grid size-5 shrink-0 place-items-center rounded-full border-2 font-mono text-[10px] ${i === index ? 'border-ink bg-ink text-card' : i < index ? 'border-ink-3 text-ink-3' : 'border-rule text-ink-3'}`}
                                >
                                    {i + 1}
                                </span>
                                <span className="leading-snug">{s.label}</span>
                            </button>
                        </li>
                    ))}
                </ol>
            </nav>

            <div className="flex min-w-0 flex-col gap-4">
                {bar}
                <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-xs text-ink-3">
                        Step {index + 1} of {steps.length}
                    </span>
                    <div className="flex gap-1.5 lg:hidden" aria-hidden="true">
                        {steps.map((s, i) => (
                            <span
                                key={s.label}
                                className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${i === index ? 'w-6 bg-ink' : i < index ? 'w-3 bg-ink-3' : 'w-3 bg-rule'}`}
                            />
                        ))}
                    </div>
                    {actions && <div className="ml-auto">{actions}</div>}
                </div>
                <div className="flex flex-col gap-2" aria-live="polite">
                    <h2
                        ref={heading}
                        id={anchorOf(step)}
                        className="scroll-mt-(--walkthrough-scroll-top,1.5rem) text-2xl font-bold tracking-tight text-ink"
                    >
                        {step.title}
                    </h2>
                    <div className="flex max-w-2xl flex-col gap-2 text-[16px] leading-relaxed text-ink-2">
                        {step.body}
                    </div>
                </div>
                {step.controls && <div className="flex flex-wrap items-center gap-2.5">{step.controls}</div>}
                {step.figure}
                <div className="flex justify-between gap-3 border-t border-rule pt-4">
                    <button type="button" className="btn" onClick={() => go(index - 1)} disabled={index === 0}>
                        Back
                    </button>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => go(index + 1)}
                        disabled={index === steps.length - 1}
                    >
                        Next
                    </button>
                </div>
                {step.sources && step.sources.length > 0 && (
                    <div className="mt-6">
                        <SourceList ids={step.sources} />
                    </div>
                )}
            </div>
        </div>
    );
}
