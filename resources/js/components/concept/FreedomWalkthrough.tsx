import { Choices } from '@/components/controls/Choices';
import { Field } from '@/components/controls/Field';
import { Select } from '@/components/controls/Select';
import { Derivation } from '@/components/math/Derivation';
import { Tex } from '@/components/math/Tex';
import { CenterMarker } from '@/components/viz/CenterMarker';
import { CritterLine } from '@/components/viz/CritterLine';
import { FREEDOM_SIZES, type FreedomState, drawValues, measureOf, moveFree } from '@/lib/freedom';
import { type Critter, type CritterId, SUBJECTS, fixed, mean } from '@/lib/spread';

import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: FreedomState;
    update: (change: Partial<FreedomState>) => void;
}

// What degrees of freedom are, starting from a mean that pins one value down.
export function FreedomWalkthrough({ state, update }: Props) {
    const critter = measureOf(state.critter);
    const { values, n, locked } = state;
    const center = mean(values);
    const places = meanPlaces(critter, n);
    const k = locked + 1;

    const redraw = (change: Partial<FreedomState>) => {
        const next = { ...state, ...change };
        update({ ...change, values: drawValues(measureOf(next.critter), next.n, next.seed) });
    };

    const steps: Step[] = [
        {
            label: 'Fix the mean',
            title: 'Fix the mean',
            slots: { n, free: n - 1, one: critter.one, many: critter.many },
            body: (
                <>
                    <p>
                        <strong>Degrees of freedom</strong> are the number of values in a calculation that are free to
                        vary.
                    </p>
                    <p>
                        Suppose we know the mean of <Tex>n</Tex> values. We can set any <Tex>n - 1</Tex> of them to
                        whatever we like, but the last one is then forced. The values have to add up to{' '}
                        <Tex>{String.raw`n\bar{x}`}</Tex>, so the last one makes up the difference:
                    </p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`x_n = n\bar{x} - (x_1 + x_2 + \cdots + x_{n-1})`}
                    </Tex>
                    <p>
                        Once the mean is fixed, only <Tex>n - 1</Tex> values are free. It doesn’t matter which value is
                        forced, only that one is.
                    </p>
                    <p>
                        Deviations from the mean behave the same way. They always sum to zero, so the last deviation is
                        the negative of the sum of the others:
                    </p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`d_n = -(d_1 + d_2 + \cdots + d_{n-1})`}
                    </Tex>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <Field heading="A fixed mean" hint="Drag any point but the locked one.">
                        <CritterLine
                            critter={critter}
                            values={values}
                            locked={locked}
                            onMove={(index, value) =>
                                update({ values: moveFree(critter, values, locked, index, value) })
                            }
                            headroom={22}
                            over={(scale) => (
                                <CenterMarker
                                    scale={scale}
                                    value={center}
                                    label={`mean = ${fixed(center, places)} ${critter.unit}`}
                                />
                            )}
                            description={`${n} ${critter.many} on a number line of ${critter.measure} in ${critter.unit}, with their mean fixed at ${fixed(center, places)} ${critter.unit}. ${capitalize(critter.one)} ${k} is locked; the others can be moved with the arrow keys.`}
                        />
                        <div className="flex flex-wrap items-center justify-center gap-3">
                            <Select
                                label="Subject"
                                value={state.critter}
                                options={SUBJECTS.map((subject) => ({
                                    value: subject.id,
                                    label: capitalize(subject.many),
                                }))}
                                onChange={(id) => redraw({ critter: id as CritterId })}
                            />
                            <Select
                                label="How many"
                                value={String(n)}
                                options={FREEDOM_SIZES.map((size) => ({
                                    value: String(size),
                                    label: `${size} ${critter.many}`,
                                }))}
                                onChange={(size) => redraw({ n: Number(size), locked: Number(size) - 1 })}
                            />
                            <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => redraw({ seed: state.seed + 1 })}
                            >
                                Draw again
                            </button>
                        </div>
                    </Field>
                    <Field heading="Locked point">
                        <Choices
                            label="Locked point"
                            options={values.map((_, i) => ({ key: String(i), label: String(i + 1) }))}
                            selected={String(locked)}
                            onSelect={(key) => update({ locked: Number(key) })}
                        />
                    </Field>
                    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
                        <Field heading={`Point ${k}, forced by the mean`}>
                            <Derivation lines={forcedLines(critter, values, locked, places)} />
                        </Field>
                        <Field heading="Its deviation">
                            <Derivation lines={forcedDeviationLines(critter, values, locked, places)} />
                        </Field>
                    </div>
                </div>
            ),
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={(step) => update({ step })} />;
}

// Decimal places that show the mean of `n` values exactly: the values sit on
// a grid of `critter.step`, so the mean sits on a grid of `step / n`.
function meanPlaces(critter: Critter, n: number): number {
    const grain = critter.step / n;
    for (let places = critter.digits; places < critter.digits + 4; places++) {
        const scaled = grain * 10 ** places;
        if (Math.abs(scaled - Math.round(scaled)) < 1e-9) return places;
    }

    return critter.digits + 2;
}

// A number for TeX: hyphen-minus is typeset as a minus sign there, and a
// rounded zero loses its sign.
const texNumber = (value: number, places: number) => {
    const text = value.toFixed(places);

    return Number(text) === 0 ? text.replace('-', '') : text;
};

// Terms joined by `+`, at most four to a line and spread evenly across the
// lines, so a long sum wraps inside its card even on a phone.
function sumLines(head: string, terms: string[]): string[] {
    const count = Math.ceil(terms.length / 4);
    const width = Math.ceil(terms.length / count);
    const lines = Array.from({ length: count }, (_, i) => terms.slice(i * width, i * width + width).join(' + '));

    return [`${head}${lines[0]}`, ...lines.slice(1).map((line) => `&\\quad + ${line}`)];
}

// The locked value worked out from the mean and every other value.
function forcedLines(critter: Critter, values: number[], locked: number, places: number): string[] {
    const n = values.length;
    const k = locked + 1;
    const center = mean(values);
    const others = values.filter((_, i) => i !== locked);
    const rest = others.reduce((sum, value) => sum + value, 0);
    const unit = `\\text{ ${critter.unit}}`;
    const terms = others.map((value) => texNumber(value, critter.digits));
    terms[0] = `(${terms[0]}`;
    terms[terms.length - 1] += ')';

    return [
        `\\bar{x} &= ${texNumber(center, places)}${unit}`,
        `x_{${k}} &= n\\bar{x} - \\textstyle\\sum_{i \\ne ${k}} x_i`,
        ...sumLines(`&= ${n} \\times ${texNumber(center, places)} - `, terms),
        `&= ${texNumber(n * center, critter.digits)} - ${texNumber(rest, critter.digits)}`,
        `&= ${texNumber(values[locked], critter.digits)}${unit}`,
    ];
}

// The locked value's deviation, as the negative of the others' deviations.
function forcedDeviationLines(critter: Critter, values: number[], locked: number, places: number): string[] {
    const k = locked + 1;
    const center = mean(values);
    const others = values.filter((_, i) => i !== locked).map((value) => value - center);
    const rest = others.reduce((sum, d) => sum + d, 0);
    const unit = `\\text{ ${critter.unit}}`;

    return [
        `d_{${k}} &= -\\textstyle\\sum_{i \\ne ${k}} d_i`,
        `&= -(${texNumber(rest, places)})`,
        `&= ${texNumber(-rest, places)}${unit}`,
        `d_{${k}} &= x_{${k}} - \\bar{x}`,
        `&= ${texNumber(values[locked], critter.digits)} - ${texNumber(center, places)} = ${texNumber(values[locked] - center, places)}${unit}`,
    ];
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
