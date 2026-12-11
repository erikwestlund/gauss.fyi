import type { ReactNode } from 'react';

import { Choices } from '@/components/controls/Choices';
import { Field } from '@/components/controls/Field';
import { CritterIcon } from '@/components/viz/Critters';
import { CritterLine } from '@/components/viz/CritterLine';
import { DataFrame, columnName } from '@/components/viz/DataFrame';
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
    normalShape,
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
            <Field heading="Pick a subject">
                <Choices
                    label="Subject"
                    options={SUBJECTS.map((option) => ({
                        key: option.id,
                        label: capitalize(option.many),
                        icon: <CritterIcon id={option.id} size={24} />,
                    }))}
                    selected={critter.id}
                    onSelect={(key) => choose(critterOf(key as CritterId, critter.measureId))}
                />
            </Field>
            <Field heading="Pick a unit">
                <Choices
                    label="Unit"
                    options={subject.measures.map((option) => ({
                        key: option.id,
                        label: `${capitalize(option.measure)} (${option.unit})`,
                    }))}
                    selected={critter.measureId}
                    onSelect={(key) => choose(critterOf(critter.id, key))}
                />
            </Field>
            <Field heading="How many?">
                <Choices
                    label="How many"
                    options={SIZES.map((size) => ({ key: String(size), label: String(size) }))}
                    selected={String(n)}
                    onSelect={(key) => resize(Number(key))}
                />
            </Field>
            <Field
                heading="Draw a distribution"
                hint={`Press and drag in the box to draw its shape. Drag any ${critter.one} to move it.`}
            >
                <div className="flex flex-col">
                    <ShapePad
                        axis={critter}
                        shape={shape}
                        onChange={(next) => update({ shape: next, values: evenValues(critter, next, n), even: true })}
                        note={uniform ? 'Flat: a uniform distribution' : undefined}
                        data={even ? undefined : values}
                    />
                    <CritterLine
                        critter={critter}
                        values={values}
                        onMove={move}
                        description={`${n} ${n === 1 ? critter.one : critter.many} on a number line of ${critter.measure} in ${critter.unit}. Each can be moved with the arrow keys.`}
                    />
                </div>
            </Field>
            <div className="flex flex-wrap items-center justify-center gap-3">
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
                <button
                    type="button"
                    className="btn"
                    onClick={() => {
                        const bell = normalShape();
                        update({ shape: bell, values: evenValues(critter, bell, n), even: true });
                    }}
                    disabled={even && sameShape(shape, normalShape())}
                >
                    Normalify
                </button>
            </div>
            <Field heading="Your data">
                <DataFrame
                    caption={`${n} ${n === 1 ? critter.one : critter.many}, by ${critter.measure} in ${critter.unit}`}
                    rows={values}
                    columns={[
                        {
                            name: columnName(critter.one, 'id'),
                            value: (_, i) => i + 1,
                            muted: true,
                            sortBy: (_, i) => i,
                        },
                        {
                            name: columnName(critter.measure, critter.unit),
                            value: (value) => fixed(value, critter.digits),
                            align: 'right',
                            sortBy: (value) => value,
                        },
                    ]}
                />
            </Field>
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

const sameShape = (a: number[], b: number[]) => a.every((height, bin) => height === b[bin]);

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
