import type { ReactNode } from 'react';

export interface Step {
    title: string;
    body: ReactNode;
    figure: ReactNode;
    controls?: ReactNode;
}

interface Props {
    steps: Step[];
    current: number;
    onChange: (step: number) => void;
    // Shown at the right of the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

// One idea at a time: a step's text, its figure, and Back and Next.
export function Walkthrough({ steps, current, onChange, actions }: Props) {
    const step = steps[Math.min(current, steps.length - 1)];
    const index = steps.indexOf(step);

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-xs text-ink-3">
                    Step {index + 1} of {steps.length}
                </span>
                <div className="flex gap-1.5" aria-hidden="true">
                    {steps.map((s, i) => (
                        <span
                            key={s.title}
                            className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${i === index ? 'w-6 bg-ink' : i < index ? 'w-3 bg-ink-3' : 'w-3 bg-rule'}`}
                        />
                    ))}
                </div>
                {actions && <div className="ml-auto">{actions}</div>}
            </div>
            <div className="flex flex-col gap-2" aria-live="polite">
                <h2 className="text-2xl font-bold tracking-tight text-ink">{step.title}</h2>
                <div className="flex max-w-2xl flex-col gap-2 text-[16px] leading-relaxed text-ink-2">{step.body}</div>
            </div>
            {step.controls && <div className="flex flex-wrap items-center gap-2.5">{step.controls}</div>}
            {step.figure}
            <div className="flex justify-between gap-3 border-t border-rule pt-4">
                <button type="button" className="btn" onClick={() => onChange(index - 1)} disabled={index === 0}>
                    Back
                </button>
                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onChange(index + 1)}
                    disabled={index === steps.length - 1}
                >
                    Next
                </button>
            </div>
        </div>
    );
}
