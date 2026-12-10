import { useEffect, useId, useState } from 'react';

interface Props {
    value: number;
    max: number;
    onChange: (seed: number) => void;
}

// The seed fixes every random number on the page: the same seed replays the same draws.
export function SeedInput({ value, max, onChange }: Props) {
    const id = useId();
    const [text, setText] = useState(String(value));

    useEffect(() => setText(String(value)), [value]);

    const commit = () => {
        const parsed = Number(text);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed <= max) onChange(parsed);
        else setText(String(value));
    };

    return (
        <div className="flex flex-col gap-1">
            <label htmlFor={id} className="text-sm font-medium text-ink">
                Seed
            </label>
            <div className="flex gap-2">
                <input
                    id={id}
                    inputMode="numeric"
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onBlur={commit}
                    onKeyDown={(event) => event.key === 'Enter' && commit()}
                    aria-describedby={`${id}-help`}
                    className="w-full min-w-0 rounded-md border border-rule bg-raised px-2 py-1.5 text-sm text-ink tabular-nums"
                />
                <button
                    type="button"
                    onClick={() => onChange(Math.floor(Math.random() * (max + 1)))}
                    className="shrink-0 rounded-md border border-rule bg-raised px-3 py-1.5 text-sm font-medium text-ink hover:border-ink-3"
                >
                    New seed
                </button>
            </div>
            <p id={`${id}-help`} className="text-xs text-ink-3">
                The same seed replays the same draws.
            </p>
        </div>
    );
}
