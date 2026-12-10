import { useId } from 'react';

interface Option<T extends string> {
    value: T;
    label: string;
    description?: string;
}

interface Props<T extends string> {
    legend: string;
    options: Option<T>[];
    value: T;
    onChange: (value: T) => void;
}

// A radio group drawn as segments. Native radios give arrow-key movement and
// one tab stop for the group without any extra code.
export function SegmentedControl<T extends string>({ legend, options, value, onChange }: Props<T>) {
    const name = useId();

    return (
        <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium text-ink">{legend}</legend>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-rule bg-raised p-1">
                {options.map((option) => (
                    <label
                        key={option.value}
                        className="cursor-pointer rounded-md px-2 py-1.5 text-center text-sm text-ink-2 has-checked:bg-series-1 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-focus"
                        title={option.description}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={option.value === value}
                            onChange={() => onChange(option.value)}
                            className="sr-only"
                        />
                        {option.label}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
