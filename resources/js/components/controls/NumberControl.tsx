import { useId } from 'react';

interface Props {
    label: string;
    value: number;
    min: number;
    max: number;
    onChange: (value: number) => void;
    step?: number;
    // A log slider for counts that span several powers of ten.
    log?: boolean;
    // One-tap values shown beside the slider, such as 1, 5, 20, 50, 100.
    presets?: number[];
    // − and + buttons that move through 1, 2, 5, 10, 20, 50, …
    stepper?: boolean;
    format?: (value: number) => string;
}

const LOG_STOPS = 1000;

// A labeled slider with optional presets and − and + buttons. The slider is a
// native range input, so keyboard and screen-reader support come with it.
export function NumberControl(props: Props) {
    const { label, value, min, max, onChange, step = 1, log = false, presets = [], stepper = false } = props;
    const format = props.format ?? ((v: number) => v.toLocaleString());
    const id = useId();

    const toPosition = (v: number) => (log ? Math.round((LOG_STOPS * Math.log10(v / min)) / Math.log10(max / min)) : v);
    const fromPosition = (position: number) =>
        log ? clamp(Math.round(roundTwo(min * (max / min) ** (position / LOG_STOPS))), min, max) : position;
    const set = (v: number) => onChange(clamp(v, min, max));
    const iconButton =
        'grid size-7 shrink-0 place-items-center rounded-full border-2 border-ink bg-card font-mono text-base leading-none text-ink disabled:cursor-not-allowed disabled:opacity-40';

    return (
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
            <div className="flex max-w-full min-w-0 items-center gap-2 rounded-full bg-paper-2 py-1 pr-1.5 pl-3.5 text-sm font-semibold text-ink-2">
                <label htmlFor={id} className="whitespace-nowrap">
                    {label}
                </label>
                <input
                    id={id}
                    type="range"
                    min={log ? 0 : min}
                    max={log ? LOG_STOPS : max}
                    step={log ? 1 : step}
                    value={toPosition(value)}
                    aria-valuetext={format(value)}
                    onChange={(event) => set(fromPosition(Number(event.target.value)))}
                    className="w-24 min-w-12 shrink sm:w-32"
                />
                {stepper && (
                    <button
                        type="button"
                        className={iconButton}
                        onClick={() => set(nextNice(value, -1))}
                        disabled={value <= min}
                        aria-label={`Decrease ${label}`}
                    >
                        −
                    </button>
                )}
                <output
                    htmlFor={id}
                    className="min-w-[3ch] px-1 text-right font-mono whitespace-nowrap text-ink tabular-nums"
                >
                    {format(value)}
                </output>
                {stepper && (
                    <button
                        type="button"
                        className={iconButton}
                        onClick={() => set(nextNice(value, 1))}
                        disabled={value >= max}
                        aria-label={`Increase ${label}`}
                    >
                        +
                    </button>
                )}
            </div>
            {presets.length > 0 && (
                <div className="flex flex-wrap gap-1" role="group" aria-label={`${label} presets`}>
                    {presets.map((preset) => (
                        <button
                            key={preset}
                            type="button"
                            onClick={() => set(preset)}
                            aria-pressed={preset === value}
                            className={`rounded-full border-2 px-2.5 py-0.5 font-mono text-xs tabular-nums ${preset === value ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3'}`}
                        >
                            {compact(preset)}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

// The next value in the 1, 2, 5 sequence above or below `value`, so each press
// moves further the larger the number already is.
export function nextNice(value: number, direction: 1 | -1): number {
    const power = 10 ** Math.floor(Math.log10(Math.max(1, value)));
    const ladder = [0.5, 1, 2, 5, 10, 20].map((m) => m * power);

    return direction > 0
        ? (ladder.find((v) => v > value * 1.0001) ?? value * 2)
        : ([...ladder].reverse().find((v) => v < value * 0.9999) ?? value / 2);
}

function roundTwo(value: number): number {
    const power = 10 ** (Math.floor(Math.log10(value)) - 1);
    return Math.round(value / power) * power;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

// 1000 → 1K, 2500000 → 2.5M, so preset chips stay short.
function compact(value: number): string {
    if (value >= 1_000_000) return `${value / 1_000_000}M`;
    if (value >= 1_000) return `${value / 1_000}K`;
    return String(value);
}
