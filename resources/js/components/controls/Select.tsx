import { useId } from 'react';

interface Props {
    // Read by screen readers; the chosen option shows on screen.
    label: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
    mono?: boolean;
    className?: string;
}

// A compact pill dropdown with its own chevron, set in from the edge.
export function Select({ label, value, options, onChange, mono = false, className = '' }: Props) {
    const id = useId();

    return (
        <div className={`relative ${className}`}>
            <label htmlFor={id} className="sr-only">
                {label}
            </label>
            <select
                id={id}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className={`appearance-none rounded-full border-2 border-rule bg-card py-1 pr-9 pl-3.5 text-sm font-semibold text-ink hover:border-ink-3 ${mono ? 'font-mono' : ''}`}
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
            <svg
                aria-hidden="true"
                viewBox="0 0 12 12"
                className="pointer-events-none absolute top-1/2 right-3.5 size-3 -translate-y-1/2 fill-none stroke-ink-2"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
        </div>
    );
}
