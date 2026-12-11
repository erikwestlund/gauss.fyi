import type { KeyboardEvent, ReactNode } from 'react';

export interface Choice {
    key: string;
    label: string;
    // A small picture before the label, such as a critter.
    icon?: ReactNode;
}

interface Props {
    // The group's name, for screen readers.
    label: string;
    options: Choice[];
    selected: string;
    onSelect: (key: string) => void;
}

// A row of pill buttons that work as a radio group: one is chosen, and the
// arrow keys move the choice. Labels that are plain numbers are set in mono.
export function Choices({ label, options, selected, onSelect }: Props) {
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const offset = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!offset) return;
        event.preventDefault();
        const index = options.findIndex((option) => option.key === selected);
        const next = (index + offset + options.length) % options.length;
        onSelect(options[next].key);
        event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]')[next]?.focus();
    };

    return (
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2" onKeyDown={onKeyDown}>
            {options.map((option) => {
                const checked = option.key === selected;

                return (
                    <button
                        key={option.key}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        tabIndex={checked ? 0 : -1}
                        onClick={() => onSelect(option.key)}
                        className={`flex min-h-10 min-w-12 items-center justify-center gap-2 rounded-full border-2 py-1.5 text-sm font-semibold transition-colors motion-reduce:transition-none ${option.icon ? 'pr-4 pl-1.5' : 'px-4'} ${/^\d+$/.test(option.label) ? 'font-mono' : ''} ${checked ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3 hover:text-ink'}`}
                    >
                        {option.icon && (
                            <span className={`grid size-7 place-items-center rounded-full ${checked ? 'bg-card' : ''}`}>
                                {option.icon}
                            </span>
                        )}
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}
