import type { ReactNode } from 'react';

import { Choices } from '@/components/controls/Choices';
import { Field } from '@/components/controls/Field';
import { Derivation } from '@/components/math/Derivation';
import { CenterMarker } from '@/components/viz/CenterMarker';
import { CritterIcon } from '@/components/viz/Critters';
import { CritterLine } from '@/components/viz/CritterLine';
import { DataFrame, columnName } from '@/components/viz/DataFrame';
import { ShapePad } from '@/components/viz/ShapePad';
import { type Critter, type CritterId, SIZES, SUBJECTS, type SpreadState, critterOf, fixed, mean } from '@/lib/spread';

import { SpreadDataStrip } from './SpreadDataStrip';
import { useSpreadData } from './useSpreadData';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: SpreadState;
    update: (change: Partial<SpreadState>) => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

// What a standard deviation is, built up from a small data set the reader makes.
export function SpreadWalkthrough({ state, update, actions }: Props) {
    const data = useSpreadData(state, update);
    const { critter, subject, shape, values, even, n, uniform, normal, name } = data;
    const center = mean(values);
    // A mean gets one more decimal place than the values it averages.
    const places = critter.digits + 1;
    const lineDescription = `${n} ${name} on a number line of ${critter.measure} in ${critter.unit}`;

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
                    onSelect={(key) => data.choose(critterOf(key as CritterId, critter.measureId))}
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
                    onSelect={(key) => data.choose(critterOf(critter.id, key))}
                />
            </Field>
            <Field heading="How many?">
                <Choices
                    label="How many"
                    options={SIZES.map((size) => ({ key: String(size), label: String(size) }))}
                    selected={String(n)}
                    onSelect={(key) => data.resize(Number(key))}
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
                        onChange={data.reshape}
                        note={uniform ? 'Flat: a uniform distribution' : undefined}
                        data={even ? undefined : values}
                    />
                    <CritterLine
                        critter={critter}
                        values={values}
                        onMove={data.move}
                        description={`${lineDescription}. Each can be moved with the arrow keys.`}
                    />
                </div>
            </Field>
            <div className="flex flex-wrap items-center justify-center gap-3">
                <button type="button" className="btn" onClick={data.drawAtRandom}>
                    Draw at random
                </button>
                <button type="button" className="btn" onClick={data.spaceEvenly} disabled={uniform}>
                    Space evenly
                </button>
                <button type="button" className="btn" onClick={data.normalify} disabled={normal}>
                    Normalify
                </button>
            </div>
            <Field heading="Your data">
                <DataFrame
                    caption={`${n} ${name}, by ${critter.measure} in ${critter.unit}`}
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
        {
            label: 'Find the center',
            title: 'Find the center',
            slots: { one: critter.one, mean: fixed(center, places), unit: critter.unit },
            body: (
                <>
                    <p>Spread is a distance from something, so first we need a center for the data to spread around.</p>
                    <p>
                        The most common center is the <em>mean</em>. We add up every value and divide by how many there
                        are.
                    </p>
                    <p>
                        The mean is also the balance point. If each {critter.one} were an equal weight resting on the
                        line, the line would balance on the mean.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-5">
                    <CritterLine
                        critter={critter}
                        values={values}
                        onMove={data.move}
                        headroom={22}
                        over={(scale) => (
                            <CenterMarker
                                scale={scale}
                                value={center}
                                label={`mean ${fixed(center, places)} ${critter.unit}`}
                                fulcrum
                            />
                        )}
                        description={`${lineDescription}, with their mean of ${fixed(center, places)} ${critter.unit} marked. Each can be moved with the arrow keys.`}
                    />
                    <Derivation lines={meanLines(critter, values, places)} />
                </div>
            ),
        },
    ];

    return (
        <Walkthrough
            steps={steps}
            current={state.step}
            onChange={(step) => update({ step })}
            actions={actions}
            bar={state.step > 0 ? <SpreadDataStrip data={data} onEdit={() => update({ step: 0 })} /> : undefined}
        />
    );
}

// The mean worked out: the formula, the values added up, the sum, and the result.
function meanLines(critter: Critter, values: number[], places: number): string[] {
    const n = values.length;
    const shown = (value: number) => value.toFixed(critter.digits);
    // Up to five values are written out; longer sets show the first two and the last.
    const terms =
        n <= 5
            ? values.map(shown).join(' + ')
            : `${values.slice(0, 2).map(shown).join(' + ')} + \\cdots + ${shown(values[n - 1])}`;
    const sum = values.reduce((total, value) => total + value, 0);
    const unit = `\\text{ ${critter.unit}}`;

    if (n === 1) return [`\\bar{x} &= \\frac{x_1}{1} = ${shown(values[0])}${unit}`];

    return [
        `\\bar{x} &= \\frac{x_1 + x_2 + \\cdots + x_n}{n}`,
        `&= \\frac{${terms}}{${n}}`,
        `&= \\frac{${sum.toFixed(critter.digits)}}{${n}}`,
        `&= ${(sum / n).toFixed(places)}${unit}`,
    ];
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
