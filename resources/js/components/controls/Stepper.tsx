interface Props {
    label: string;
    value: string;
    onDecrease: () => void;
    onIncrease: () => void;
    canDecrease: boolean;
    canIncrease: boolean;
    decreaseLabel: string;
    increaseLabel: string;
}

// A value with − and + buttons, in the same pill as the sliders.
export function Stepper(props: Props) {
    const { label, value, onDecrease, onIncrease, canDecrease, canIncrease, decreaseLabel, increaseLabel } = props;
    const button =
        'grid size-7 place-items-center rounded-full border-2 border-ink bg-card font-mono text-base leading-none text-ink disabled:cursor-not-allowed disabled:opacity-40';

    return (
        <div
            className={`flex w-fit items-center gap-2 rounded-full bg-paper-2 py-1 pr-1.5 text-sm font-semibold text-ink-2 ${label ? 'pl-3.5' : 'pl-1.5'}`}
        >
            {label && <span>{label}</span>}
            <button
                type="button"
                className={button}
                onClick={onDecrease}
                disabled={!canDecrease}
                aria-label={decreaseLabel}
            >
                −
            </button>
            <output aria-live="polite" className="min-w-[4ch] text-center font-mono text-ink tabular-nums">
                {value}
            </output>
            <button
                type="button"
                className={button}
                onClick={onIncrease}
                disabled={!canIncrease}
                aria-label={increaseLabel}
            >
                +
            </button>
        </div>
    );
}
