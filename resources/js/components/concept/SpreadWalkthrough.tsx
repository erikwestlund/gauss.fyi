import type { KeyboardEvent, ReactNode } from 'react';

import { Stepper } from '@/components/controls/Stepper';
import { CritterIcon } from '@/components/viz/Critters';
import { CritterLine } from '@/components/viz/CritterLine';
import {
    CRITTERS,
    type Critter,
    type CritterId,
    SIZE,
    type SpreadState,
    convertValues,
    critterById,
    evenValues,
    fixed,
    randomValue,
} from '@/lib/spread';

import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: SpreadState;
    update: (change: Partial<SpreadState>) => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

// What a standard deviation is, built up from a small data set the reader makes.
export function SpreadWalkthrough({ state, update, actions }: Props) {
    const critter = critterById(state.critter);
    const { values, even } = state;
    const n = values.length;

    const resize = (size: number) => {
        if (even) return update({ values: evenValues(critter, size) });
        update({
            values:
                size > n
                    ? [...values, ...Array.from({ length: size - n }, () => randomValue(critter))]
                    : values.slice(0, size),
        });
    };

    const choose = (next: Critter) => {
        if (next.id === critter.id) return;
        update({
            critter: next.id,
            values: even ? evenValues(next, n) : convertValues(values, critter, next),
        });
    };

    const move = (index: number, value: number) => {
        if (value === values[index]) return;
        update({ values: values.map((current, i) => (i === index ? value : current)), even: false });
    };

    const dataControls = (
        <>
            <CritterPicker selected={critter.id} onSelect={choose} />
            <Stepper
                label={`How many ${critter.many}`}
                value={String(n)}
                onDecrease={() => resize(n - 1)}
                onIncrease={() => resize(n + 1)}
                canDecrease={n > SIZE.min}
                canIncrease={n < SIZE.max}
                decreaseLabel={`One fewer ${critter.one}`}
                increaseLabel={`One more ${critter.one}`}
            />
            <button
                type="button"
                className="btn"
                onClick={() => update({ values: values.map(() => randomValue(critter)), even: false })}
            >
                Draw at random
            </button>
            <button
                type="button"
                className="btn"
                onClick={() => update({ values: evenValues(critter, n), even: true })}
                disabled={even}
            >
                Space evenly
            </button>
        </>
    );

    const listed = values.map((value) => fixed(value, critter.digits)).join(', ');

    const steps: Step[] = [
        {
            label: 'Make some data',
            title: 'Let’s make some data',
            slots: { n, one: critter.one, many: critter.many, measure: critter.measure, unit: critter.unit },
            body: (
                <>
                    <p>
                        A standard deviation is a number that says how spread out a set of values is. To measure spread,
                        you first need some values.
                    </p>
                    <p>
                        Below are {n} {critter.many}, placed on a number line by {critter.measure}. The numbers are made
                        up, but in a believable range. Choose what to measure and how many, from {SIZE.min} to{' '}
                        {SIZE.max}. Drag any of them to a new spot, or draw a fresh set at random.
                    </p>
                    {even && (
                        <p>
                            They start evenly spaced, with the same gap between each pair of neighbors. Values spread
                            out evenly like this follow a <em>uniform distribution</em>.
                        </p>
                    )}
                </>
            ),
            controls: dataControls,
            figure: (
                <div className="flex flex-col gap-3">
                    <CritterLine
                        critter={critter}
                        values={values}
                        onMove={move}
                        note={even ? 'Evenly spaced: a uniform distribution' : undefined}
                        description={`${n} ${critter.many} on a number line of ${critter.measure} in ${critter.unit}. Each can be moved with the arrow keys.`}
                    />
                    <p className="font-mono text-xs text-ink-2">
                        Your {critter.many} ({critter.unit}): <span className="text-ink">{listed}</span>
                    </p>
                </div>
            ),
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={(step) => update({ step })} actions={actions} />;
}

interface PickerProps {
    selected: CritterId;
    onSelect: (critter: Critter) => void;
}

// One button per critter, each with its picture.
function CritterPicker({ selected, onSelect }: PickerProps) {
    // Arrow keys move the choice, as in any radio group.
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const offset = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!offset) return;
        event.preventDefault();
        const index = CRITTERS.findIndex((critter) => critter.id === selected);
        const next = (index + offset + CRITTERS.length) % CRITTERS.length;
        onSelect(CRITTERS[next]);
        event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]')[next]?.focus();
    };

    return (
        <div role="radiogroup" aria-label="What to measure" className="flex flex-wrap gap-1.5" onKeyDown={onKeyDown}>
            {CRITTERS.map((critter) => {
                const checked = critter.id === selected;

                return (
                    <button
                        key={critter.id}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        tabIndex={checked ? 0 : -1}
                        onClick={() => onSelect(critter)}
                        className={`flex items-center gap-1.5 rounded-full border-2 py-1 pr-3 pl-1.5 text-sm font-semibold transition-colors motion-reduce:transition-none ${checked ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3 hover:text-ink'}`}
                    >
                        <span className={`grid place-items-center rounded-full ${checked ? 'bg-card' : ''}`}>
                            <CritterIcon id={critter.id} size={22} />
                        </span>
                        {critter.many[0].toUpperCase() + critter.many.slice(1)}
                    </button>
                );
            })}
        </div>
    );
}
