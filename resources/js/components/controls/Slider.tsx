import { useId } from 'react';

interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    onChange: (value: number) => void;
    format?: (value: number) => string;
}

// A native range input in a pill: keyboard, touch, and screen-reader support come with it.
export function Slider({ label, value, min, max, step = 1, onChange, format = String }: Props) {
    const id = useId();

    return (
        <div className="flex items-center gap-2 rounded-full bg-paper-2 px-3.5 py-1.5 text-sm font-semibold text-ink-2">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                aria-valuetext={format(value)}
                onChange={(event) => onChange(Number(event.target.value))}
                className="w-28 sm:w-32"
            />
            <output htmlFor={id} className="min-w-[3ch] text-right font-mono text-ink tabular-nums">
                {format(value)}
            </output>
        </div>
    );
}
