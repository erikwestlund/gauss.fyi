import type { KeyboardEvent, ReactNode } from 'react';

import { CritterIcon } from '@/components/viz/Critters';
import { CritterLine } from '@/components/viz/CritterLine';
import { ShapePad } from '@/components/viz/ShapePad';
import {
    type Critter,
    type CritterId,
    SIZES,
    SUBJECTS,
    type SpreadState,
    convertValues,
    critterOf,
    evenValues,
    fixed,
    flatShape,
    isFlat,
    randomValues,
    subjectById,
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
    const critter = critterOf(state.critter, state.measure);
    const subject = subjectById(state.critter);
    const { shape, values, even } = state;
    const n = values.length;
    const flat = isFlat(shape);
    const uniform = flat && even;

    const resize = (size: number) => {
        if (even) return update({ values: evenValues(critter, shape, size) });
        update({
            values: size > n ? [...values, ...randomValues(critter, shape, size - n)] : values.slice(0, size),
        });
    };

    const choose = (next: Critter) => {
        if (next.id === critter.id && next.measureId === critter.measureId) return;
        update({
            critter: next.id,
            measure: next.measureId,
            values: even ? evenValues(next, shape, n) : convertValues(values, critter, next),
        });
    };

    const move = (index: number, value: number) => {
        if (value === values[index]) return;
        update({ values: values.map((current, i) => (i === index ? value : current)), even: false });
    };

    const maker = (
        <div className="flex flex-col gap-5">
            <Row heading="Pick a subject">
                <Choices
                    label="Subject"
                    options={SUBJECTS.map((option) => ({
                        key: option.id,
                        label: capitalize(option.many),
                        icon: <CritterIcon id={option.id} size={22} />,
                    }))}
                    selected={critter.id}
                    onSelect={(key) => choose(critterOf(key as CritterId, critter.measureId))}
                />
            </Row>
            <Row heading="Pick a unit">
                <Choices
                    label="Unit"
                    options={subject.measures.map((option) => ({
                        key: option.id,
                        label: `${capitalize(option.measure)} (${option.unit})`,
                    }))}
                    selected={critter.measureId}
                    onSelect={(key) => choose(critterOf(critter.id, key))}
                />
            </Row>
            <Row heading="How many?">
                <Choices
                    label="How many"
                    options={SIZES.map((size) => ({ key: String(size), label: String(size) }))}
                    selected={String(n)}
                    onSelect={(key) => resize(Number(key))}
                />
            </Row>
            <Row
                heading="Draw a distribution"
                hint={`Press and drag in the box to draw its shape. Drag any ${critter.one} to move it.`}
            >
                <div className="flex flex-col">
                    <ShapePad
                        critter={critter}
                        shape={shape}
                        onChange={(next) => update({ shape: next, values: evenValues(critter, next, n), even: true })}
                        note={flat ? 'Flat: a uniform distribution' : undefined}
                    />
                    <CritterLine
                        critter={critter}
                        values={values}
                        onMove={move}
                        description={`${n} ${n === 1 ? critter.one : critter.many} on a number line of ${critter.measure} in ${critter.unit}. Each can be moved with the arrow keys.`}
                    />
                </div>
            </Row>
            <div className="flex flex-wrap items-center gap-3">
                <button
                    type="button"
                    className="btn"
                    onClick={() => update({ values: randomValues(critter, shape, n), even: false })}
                >
                    Draw at random
                </button>
                <button
                    type="button"
                    className="btn"
                    onClick={() => {
                        const start = flatShape();
                        update({ shape: start, values: evenValues(critter, start, n), even: true });
                    }}
                    disabled={uniform}
                >
                    Space evenly
                </button>
            </div>
            <Row heading="Your data">
                <DataFrame critter={critter} values={values} />
            </Row>
        </div>
    );

    const steps: Step[] = [
        {
            label: 'Make some data',
            title: 'Let’s make some data',
            slots: { n, one: critter.one, many: critter.many, measure: critter.measure, unit: critter.unit },
            body: (
                <>
                    <p>The standard deviation describes how spread out a set of values is.</p>
                    <p>To measure spread, we need some values, so let’s make a small data set.</p>
                    {uniform && (
                        <p>
                            A flat shape is a <em>uniform distribution</em>: every value in its range is equally likely.
                        </p>
                    )}
                </>
            ),
            figure: maker,
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={(step) => update({ step })} actions={actions} />;
}

// A column name in the style of a data frame: "length_cm", "speed_cm_per_min".
const columnName = (...words: string[]) =>
    words
        .join(' ')
        .replace(/\//g, ' per ')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');

// The data set as a table, one row per critter, like a data frame printed in R or pandas.
function DataFrame({ critter, values }: { critter: Critter; values: number[] }) {
    const id = columnName(critter.one, 'id');
    const value = columnName(critter.measure, critter.unit);

    return (
        <div className="max-h-80 w-fit overflow-y-auto rounded-xl border-2 border-ink bg-card shadow-[2px_2px_0_var(--color-ink)]">
            <table className="font-mono text-xs text-ink tabular-nums">
                <caption className="sr-only">
                    {values.length} {values.length === 1 ? critter.one : critter.many}, by {critter.measure} in{' '}
                    {critter.unit}
                </caption>
                <thead className="sticky top-0 bg-paper-2">
                    <tr>
                        <th scope="col" className="px-4 py-1.5 text-left font-semibold">
                            {id}
                        </th>
                        <th scope="col" className="px-4 py-1.5 text-right font-semibold">
                            {value}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {values.map((entry, i) => (
                        <tr key={i} className="border-t border-rule">
                            <td className="px-4 py-1 text-ink-2">{i + 1}</td>
                            <td className="px-4 py-1 text-right">{fixed(entry, critter.digits)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

// One labeled row of the data maker.
function Row({ heading, hint, children }: { heading: string; hint?: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-x-3">
                <h3 className="text-base font-bold text-ink">{heading}</h3>
                {hint && <p className="text-sm text-ink-3">{hint}</p>}
            </div>
            {children}
        </section>
    );
}

interface ChoicesProps {
    label: string;
    options: { key: string; label: string; icon?: ReactNode }[];
    selected: string;
    onSelect: (key: string) => void;
}

// A row of pill buttons that work as a radio group: one is chosen, and the
// arrow keys move the choice.
function Choices({ label, options, selected, onSelect }: ChoicesProps) {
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
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5" onKeyDown={onKeyDown}>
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
                        className={`flex min-w-11 items-center justify-center gap-1.5 rounded-full border-2 py-1 text-sm font-semibold transition-colors motion-reduce:transition-none ${option.icon ? 'pr-3 pl-1.5' : 'px-3'} ${/^\d+$/.test(option.label) ? 'font-mono' : ''} ${checked ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3 hover:text-ink'}`}
                    >
                        {option.icon && (
                            <span className={`grid place-items-center rounded-full ${checked ? 'bg-card' : ''}`}>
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
