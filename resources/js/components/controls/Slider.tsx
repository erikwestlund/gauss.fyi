import { useId } from 'react';

interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    onChange: (value: number) => void;
    format?: (value: number) => string;
    help?: string;
}

// A native range input: keyboard, touch, and screen-reader support come with it.
export function Slider({ label, value, min, max, step = 1, onChange, format = String, help }: Props) {
    const id = useId();

    return (
        <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={id} className="text-sm font-medium text-ink">
                    {label}
                </label>
                <output htmlFor={id} className="text-sm text-ink-2 tabular-nums">
                    {format(value)}
                </output>
            </div>
            <input
                id={id}
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                aria-valuetext={format(value)}
                aria-describedby={help ? `${id}-help` : undefined}
                onChange={(event) => onChange(Number(event.target.value))}
                className="w-full"
            />
            {help && (
                <p id={`${id}-help`} className="text-xs text-ink-3">
                    {help}
                </p>
            )}
        </div>
    );
}
