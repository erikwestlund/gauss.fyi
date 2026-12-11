import { useState } from 'react';

import { Choices } from '@/components/controls/Choices';
import { Field } from '@/components/controls/Field';
import { Derivation } from '@/components/math/Derivation';
import { Tex } from '@/components/math/Tex';
import { CenterMarker } from '@/components/viz/CenterMarker';
import { SpreadBand } from '@/components/viz/SpreadBand';
import { CritterIcon } from '@/components/viz/Critters';
import { CritterLine } from '@/components/viz/CritterLine';
import { type Column, DataFrame, columnName } from '@/components/viz/DataFrame';
import { DeviationChart, squareUnit } from '@/components/viz/DeviationChart';
import { ShapePad } from '@/components/viz/ShapePad';
import { type Critter, type CritterId, SIZES, SUBJECTS, type SpreadState, critterOf, fixed, mean } from '@/lib/spread';

import { SpreadDataStrip } from './SpreadDataStrip';
import { useSpreadData } from './useSpreadData';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: SpreadState;
    update: (change: Partial<SpreadState>) => void;
}

// What a standard deviation is, built up from a small data set the reader makes.
export function SpreadWalkthrough({ state, update }: Props) {
    const data = useSpreadData(state, update);
    const { critter, subject, shape, values, n, uniform, normal, name } = data;
    const center = mean(values);
    // A mean gets one more decimal place than the values it averages.
    const places = critter.digits + 1;
    // The critter whose deviation is worked out on the deviations step.
    const [selected, setSelected] = useState(0);
    const chosen = Math.min(selected, n - 1);
    // Whether the deviations chart lists critters from smallest to largest.
    const [sortRows, setSortRows] = useState(false);
    // The variance and standard deviation, dividing by n.
    const variance = values.reduce((sum, x) => sum + (x - center) ** 2, 0) / n;
    const sd = Math.sqrt(variance);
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

    // The rows chart shared by the deviations and squared deviations steps,
    // with its sort button.
    const rowsChart = (squared: boolean) => (
        <Field
            heading={squared ? 'Squared deviations' : 'Deviations from the mean'}
            hint={`Select any ${critter.one} to ${squared ? 'square' : 'calculate'} its deviation.`}
        >
            <DeviationChart
                sorted={sortRows}
                squared={squared}
                critter={critter}
                values={values}
                mean={center}
                places={places}
                selected={chosen}
                onSelect={setSelected}
            />
            <button
                type="button"
                className="btn btn-sm self-center"
                aria-pressed={sortRows}
                onClick={() => setSortRows((current) => !current)}
            >
                {sortRows ? 'Original order' : squared ? 'Sort by size' : `Sort by ${critter.measure}`}
            </button>
        </Field>
    );

    const deviationColumns: Column<number>[] = [
        { name: columnName(critter.one, 'id'), value: (_, i) => i + 1, muted: true, sortBy: (_, i) => i },
        {
            name: columnName(critter.measure, critter.unit),
            value: (value) => fixed(value, critter.digits),
            align: 'right',
            sortBy: (value) => value,
        },
        {
            name: 'deviation',
            value: (value) => fixed(value - center, places),
            align: 'right',
            sortBy: (value) => value - center,
        },
    ];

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
            slots: { mean: fixed(center, places), unit: critter.unit },
            body: (
                <>
                    <p>
                        For a set of values, the standard deviation quantifies the typical (“standard”) deviation from
                        the <strong>mean</strong>. Other measures of central tendency include the mode (most common
                        value) and median (middle value).
                    </p>
                    <p>We calculate the mean by adding up every value and dividing by the total number of values.</p>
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
                            />
                        )}
                        description={`${lineDescription}, with their mean of ${fixed(center, places)} ${critter.unit} marked. Each can be moved with the arrow keys.`}
                    />
                    <Derivation lines={meanLines(critter, values, places)} />
                </div>
            ),
        },
        {
            label: 'Calculate deviations',
            title: 'Calculate deviations',
            slots: { one: critter.one, many: critter.many, mean: fixed(center, places), unit: critter.unit },
            body: (
                <>
                    <p>
                        A <strong>deviation</strong> is a value’s distance from the mean of a collection of values:{' '}
                        <Tex>{String.raw`d_i = x_i - \bar{x}`}</Tex>. (<Tex>{String.raw`\bar{x}`}</Tex> is the mean.)
                        Values above the mean have positive deviations, and values below it have negative ones. The
                        deviations always sum to exactly zero.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start">
                        {rowsChart(false)}
                        <Field heading={`Deviation of ${critter.one} ${chosen + 1}`}>
                            <Derivation lines={deviationLines(critter, values, center, chosen, places)} />
                        </Field>
                    </div>
                    <Field heading="Every deviation">
                        <DataFrame
                            caption={`Each ${critter.one}'s ${critter.measure} and its deviation from the mean`}
                            rows={values}
                            columns={deviationColumns}
                        />
                    </Field>
                    <Field heading="Deviations sum to 0">
                        <Derivation lines={deviationSumLines(values, center, places)} />
                    </Field>
                </div>
            ),
        },
        {
            label: 'Square the deviations',
            title: 'Square the deviations',
            slots: { one: critter.one, unit: critter.unit },
            body: (
                <>
                    <p>
                        To keep positive and negative deviations from cancelling out to zero when added, we remove their
                        sign by squaring each one: <Tex>{String.raw`d_i^2 = (x_i - \bar{x})^2`}</Tex>. Squaring a
                        negative number turns it positive.
                    </p>
                    <p>The total of the squared deviations is called the sum of squares.</p>
                    <p>In mathematical notation, the sum of squares is:</p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`\text{SS} = \sum_{i=1}^{n} (x_i - \bar{x})^2`}
                    </Tex>
                    <p>
                        <Tex>i</Tex> denotes the <em className="pr-[0.06em]">i</em>ndex for each record. <Tex>n</Tex> is
                        the total number of values in the dataset.
                    </p>
                    <p>
                        Squaring gives more weight to larger deviations than smaller ones. For example,{' '}
                        <Tex>{String.raw`2^2 = 4`}</Tex>, while <Tex>{String.raw`4^2 = 16`}</Tex>. A deviation that is
                        twice as large contributes four times as much to the sum of squares.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start">
                        {rowsChart(true)}
                        <Field heading={`Squared deviation of ${critter.one} ${chosen + 1}`}>
                            <Derivation lines={squareLines(critter, values, center, chosen, places)} />
                        </Field>
                    </div>
                    <Field heading="Sum of squares">
                        <Derivation lines={sumOfSquaresLines(critter, values, center, places)} />
                    </Field>
                    <Field heading="Dataset with squared deviations added">
                        <DataFrame
                            caption={`Each ${critter.one}'s ${critter.measure}, its deviation, and its squared deviation`}
                            rows={values}
                            columns={[
                                ...deviationColumns,
                                {
                                    name: 'squared_deviation',
                                    value: (value) => fixed((value - center) ** 2, places),
                                    align: 'right',
                                    sortBy: (value) => (value - center) ** 2,
                                },
                            ]}
                        />
                    </Field>
                </div>
            ),
        },
        {
            label: 'Standardize',
            title: 'Standardize',
            slots: { unit: critter.unit, sd: fixed(sd, places), variance: fixed(variance, places + 1) },
            body: (
                <>
                    <p>
                        Dividing the sum of the squares (SS) by the total number of values (<Tex>n</Tex>) gives us the
                        average squared deviation. This has a technical name: the <strong>variance</strong>:
                    </p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`\text{Variance} = \frac{1}{n} \sum_{i=1}^{n} (x_i - \bar{x})^2`}
                    </Tex>
                    <p>The variance is in squared units (here, {squareUnit(critter.unit)}).</p>
                    <p>
                        Taking its square root transforms it back into the natural units of the data. The result is the{' '}
                        <strong>standard deviation</strong>: the typical, or standard, distance of a value from the
                        mean.
                    </p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`\text{SD} = \sqrt{\frac{1}{n} \sum_{i=1}^{n} (x_i - \bar{x})^2}`}
                    </Tex>
                    <p>
                        Many textbooks and statistical programs divide by <Tex>n - 1</Tex> instead of <Tex>n</Tex> when
                        the data are a <strong>sample</strong> of a larger population. <Tex>n - 1</Tex> is the “degrees
                        of freedom” or <em>df</em>. By convention, a population standard deviation is often called{' '}
                        <Tex>\sigma</Tex>, while a sample standard deviation is referred to by its abbreviation, SD.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <Field heading="One standard deviation either side of the mean">
                        <CritterLine
                            critter={critter}
                            values={values}
                            onMove={data.move}
                            headroom={52}
                            under={(scale) => (
                                <SpreadBand
                                    scale={scale}
                                    center={center}
                                    spread={sd}
                                    label={`1 SD = ${fixed(sd, places)} ${critter.unit}`}
                                />
                            )}
                            over={(scale) => (
                                <CenterMarker
                                    scale={scale}
                                    value={center}
                                    label={`mean ${fixed(center, places)} ${critter.unit}`}
                                />
                            )}
                            description={`${lineDescription}, with their mean of ${fixed(center, places)} ${critter.unit} and a band one standard deviation, ${fixed(sd, places)} ${critter.unit}, either side of it. Each can be moved with the arrow keys.`}
                        />
                    </Field>
                    <Field heading="From the sum of squares to the standard deviation">
                        <Derivation lines={standardLines(critter, values, center, places)} />
                    </Field>
                </div>
            ),
        },
    ];

    return (
        <Walkthrough
            steps={steps}
            current={state.step}
            onChange={(step) => update({ step })}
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

// A number for TeX: hyphen-minus is typeset as a minus sign there.
const texNumber = (value: number, places: number) => {
    const text = value.toFixed(places);

    return Number(text) === 0 ? text.replace('-', '') : text;
};

// The mean, then one critter's deviation from it worked out.
function deviationLines(critter: Critter, values: number[], center: number, index: number, places: number): string[] {
    const i = index + 1;
    const value = values[index];
    const unit = `\\text{ ${critter.unit}}`;

    return [
        `\\bar{x} &= ${texNumber(center, places)}${unit}`,
        `d_{${i}} &= x_{${i}} - \\bar{x}`,
        `&= ${texNumber(value, critter.digits)} - ${texNumber(center, places)}`,
        `&= ${texNumber(value - center, places)}${unit}`,
    ];
}

// Every deviation added up, which always comes to zero.
function deviationSumLines(values: number[], center: number, places: number): string[] {
    const n = values.length;
    const term = (d: number) => (d < 0 ? `(${texNumber(d, places)})` : texNumber(d, places));
    const deviations = values.map((x) => x - center);
    // Up to ten deviations are written out; longer sets show the first five and the last five.
    const terms =
        n <= 10
            ? deviations.map(term).join(' + ')
            : `${deviations.slice(0, 5).map(term).join(' + ')} + \\cdots + ${deviations.slice(-5).map(term).join(' + ')}`;

    // Five terms to a line, so the sum fits beside the chart's width.
    const parts = terms.split(' + ');
    const lines = Array.from({ length: Math.ceil(parts.length / 5) }, (_, k) =>
        parts.slice(k * 5, k * 5 + 5).join(' + '),
    );

    return [
        `\\textstyle\\sum_{i=1}^{${n}} d_i &= ${lines[0]}`,
        ...lines.slice(1).map((line) => `&\\quad + ${line}`),
        `&= 0`,
    ];
}

// A unit squared, for TeX: "\\text{ kg}^2", "\\text{ (cm/min)}^2".
const texSquareUnit = (unit: string) => (/[/ ]/.test(unit) ? `\\text{ (${unit})}^2` : `\\text{ ${unit}}^2`);

// One critter's deviation, then its square.
function squareLines(critter: Critter, values: number[], center: number, index: number, places: number): string[] {
    const i = index + 1;
    const d = values[index] - center;
    const shown = texNumber(d, places);

    return [
        `d_{${i}} &= ${texNumber(values[index], critter.digits)} - ${texNumber(center, places)}`,
        `&= ${shown}\\text{ ${critter.unit}}`,
        `d_{${i}}^2 &= (${shown})^2`,
        `&= ${texNumber(d ** 2, places)}${texSquareUnit(critter.unit)}`,
    ];
}

// Every squared deviation added up: the sum of squares.
function sumOfSquaresLines(critter: Critter, values: number[], center: number, places: number): string[] {
    const n = values.length;
    const squares = values.map((x) => texNumber((x - center) ** 2, places));
    const terms = n <= 10 ? squares : [...squares.slice(0, 5), '\\cdots', ...squares.slice(-5)];
    const lines = Array.from({ length: Math.ceil(terms.length / 5) }, (_, k) =>
        terms.slice(k * 5, k * 5 + 5).join(' + '),
    );
    const total = values.reduce((sum, x) => sum + (x - center) ** 2, 0);

    return [
        `\\textstyle\\sum_{i=1}^{${n}} d_i^2 &= ${lines[0]}`,
        ...lines.slice(1).map((line) => `&\\quad + ${line}`),
        `&= ${texNumber(total, places)}${texSquareUnit(critter.unit)}`,
    ];
}

// The sum of squares, divided by n for the variance, then its square root.
function standardLines(critter: Critter, values: number[], center: number, places: number): string[] {
    const n = values.length;
    const ss = values.reduce((sum, x) => sum + (x - center) ** 2, 0);
    const variance = ss / n;
    const squared = texSquareUnit(critter.unit);
    const unit = `\\text{ ${critter.unit}}`;

    return [
        `\\text{SS} &= ${texNumber(ss, places)}${squared}`,
        `\\text{Variance} &= \\frac{\\text{SS}}{n}`,
        `&= \\frac{${texNumber(ss, places)}}{${n}} = ${texNumber(variance, places + 1)}${squared}`,
        `\\text{SD} &= \\sqrt{\\text{Variance}}`,
        `&= \\sqrt{${texNumber(variance, places + 1)}} = ${texNumber(Math.sqrt(variance), places)}${unit}`,
    ];
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
