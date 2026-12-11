import { Choices } from '@/components/controls/Choices';
import { Field } from '@/components/controls/Field';
import { Select } from '@/components/controls/Select';
import { Derivation } from '@/components/math/Derivation';
import { Tex } from '@/components/math/Tex';
import { CenterMarker } from '@/components/viz/CenterMarker';
import { CritterLine } from '@/components/viz/CritterLine';
import { useMemo } from 'react';

import { squareUnit } from '@/components/viz/DeviationChart';
import { Histogram } from '@/components/viz/Histogram';
import { PairPlot } from '@/components/viz/PairPlot';
import { axesOf } from '@/lib/covariance';
import {
    FREEDOM_SIZES,
    type FreedomState,
    SAMPLE_SIZES,
    SAMPLES,
    drawPairs,
    drawValues,
    fitLine,
    lockedPair,
    measureOf,
    moveFree,
    moveOnLine,
    varianceRuns,
} from '@/lib/freedom';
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
        update({
            ...change,
            values: drawValues(measureOf(next.critter), next.n, next.seed),
            heights: drawPairs(next.critter, next.n, next.seed).map((pair) => pair.y),
        });
    };

    // The pairs on the line step: horizontal positions from the seed, heights as dragged.
    const [xAxis, yAxis] = axesOf(state.critter);
    const pairs = drawPairs(state.critter, n, state.seed).map((pair, i) => ({
        x: pair.x,
        y: state.heights[i] ?? pair.y,
    }));
    const pinned = lockedPair(pairs);
    const line = fitLine(pairs);

    // The variance experiment: many samples from a known population.
    const runs = useMemo(() => varianceRuns(critter, state.size, state.seed), [critter, state.size, state.seed]);
    const averageByN = runs.byN.reduce((sum, value) => sum + value, 0) / SAMPLES;
    const averageByDf = runs.byDf.reduce((sum, value) => sum + value, 0) / SAMPLES;
    const squared = squareUnit(critter.unit);
    const varianceDigits = critter.digits + 2;

    const controls = (sized = true) => (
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
            {sized && (
                <Select
                    label="How many"
                    value={String(n)}
                    options={FREEDOM_SIZES.map((size) => ({
                        value: String(size),
                        label: `${size} ${critter.many}`,
                    }))}
                    onChange={(size) => redraw({ n: Number(size), locked: Number(size) - 1 })}
                />
            )}
            <button type="button" className="btn btn-sm" onClick={() => redraw({ seed: state.seed + 1 })}>
                Draw again
            </button>
        </div>
    );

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
                        {controls()}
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
        {
            label: 'More parameters',
            title: 'Estimate more parameters',
            slots: { n, df: n - 2 },
            body: (
                <>
                    <p>
                        Each quantity we estimate from the data uses up one degree of freedom. The mean is one estimate,
                        so it leaves <Tex>n - 1</Tex>.
                    </p>
                    <p>
                        A straight line through the points takes two: an intercept and a slope. Once the line is fixed,
                        two of the points are forced, and <Tex>n - 2</Tex> are free.
                    </p>
                    <p>
                        In general, estimating <Tex>k</Tex> parameters from <Tex>n</Tex> values leaves{' '}
                        <Tex>{String.raw`\text{df} = n - k`}</Tex>.
                    </p>
                    <table className="w-full text-[15px] tabular-nums">
                        <caption className="sr-only">Degrees of freedom left after each estimate</caption>
                        <thead>
                            <tr className="text-left text-ink-3">
                                <th scope="col" className="py-1 font-normal">
                                    Estimate
                                </th>
                                <th scope="col" className="py-1 text-right font-normal">
                                    Parameters
                                </th>
                                <th scope="col" className="py-1 text-right font-normal">
                                    df
                                </th>
                            </tr>
                        </thead>
                        <tbody className="font-mono text-ink">
                            {[
                                ['Nothing', '0', 'n'],
                                ['A mean', '1', 'n − 1'],
                                ['A line', '2', 'n − 2'],
                                ['k parameters', 'k', 'n − k'],
                            ].map(([estimate, k, df]) => (
                                <tr key={estimate} className="border-t border-rule">
                                    <th scope="row" className="py-1 text-left font-sans font-normal text-ink-2">
                                        {estimate}
                                    </th>
                                    <td className="py-1 text-right">{k}</td>
                                    <td className="py-1 text-right">{df}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <Field heading="A fixed line" hint="Drag any point up or down except the locked ones.">
                        <PairPlot
                            xAxis={xAxis}
                            yAxis={yAxis}
                            pairs={pairs}
                            fit
                            fitLabel={`slope = ${fixed(line.slope, 2)}`}
                            locked={pinned}
                            onMove={(index, y) =>
                                update({ heights: moveOnLine(state.critter, pairs, index, y).map((pair) => pair.y) })
                            }
                            description={`${n} ${critter.many} by ${xAxis.measure} and ${yAxis.measure}, with their least-squares line fixed. The leftmost and rightmost are locked; the others can be moved up and down.`}
                        />
                        {controls()}
                    </Field>
                    <Field heading="Degrees of freedom">
                        <Derivation lines={[String.raw`\text{df} &= n - k`, String.raw`&= ${n} - 2 = ${n - 2}`]} />
                    </Field>
                </div>
            ),
        },
        {
            label: 'DF & sampling distribution',
            title: 'Degrees of freedom and sampling',
            slots: { size: state.size },
            body: (
                <>
                    <p>
                        Whether we divide the sum of squares by <Tex>n</Tex> or <Tex>n - 1</Tex> matters when the data
                        are a sample from a larger population.
                    </p>
                    <p>
                        We measure deviations from the sample mean <Tex>{String.raw`\bar{x}`}</Tex>, which sits in the
                        middle of the sample by construction. No other center gives a smaller sum of squares, including
                        the population mean <Tex>\mu</Tex>:
                    </p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`\sum_{i=1}^{n} (x_i - \bar{x})^2 \le \sum_{i=1}^{n} (x_i - \mu)^2`}
                    </Tex>
                    <p>
                        So the sum of squares around <Tex>{String.raw`\bar{x}`}</Tex> runs small, and dividing it by{' '}
                        <Tex>n</Tex> underestimates the population variance <Tex>\sigma^2</Tex>, on average by a factor
                        of <Tex>{String.raw`(n - 1)/n`}</Tex>. Dividing by <Tex>n - 1</Tex>, the degrees of freedom left
                        after estimating the mean, removes the bias. This is called Bessel’s correction.
                    </p>
                    <p>
                        The correction makes the variance unbiased, but not the standard deviation. Its square root
                        still runs slightly low on average.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <Field heading={`How many ${critter.many} per sample?`}>
                        <Choices
                            label="Sample size"
                            options={SAMPLE_SIZES.map((size) => ({ key: String(size), label: String(size) }))}
                            selected={String(state.size)}
                            onSelect={(key) => update({ size: Number(key) })}
                        />
                    </Field>
                    {(
                        [
                            ['Sum of squares ÷ n', runs.byN],
                            ['Sum of squares ÷ (n − 1)', runs.byDf],
                        ] as const
                    ).map(([heading, values], i) => (
                        <Field key={heading} heading={heading}>
                            <Histogram
                                values={values}
                                count={SAMPLES}
                                domain={[0, 3.5 * runs.variance]}
                                bins={42}
                                markers={[
                                    { value: runs.variance, label: `σ² = ${fixed(runs.variance, varianceDigits)}` },
                                    {
                                        value: i === 0 ? averageByN : averageByDf,
                                        label: `average = ${fixed(i === 0 ? averageByN : averageByDf, varianceDigits)}`,
                                        tone: 'series-3',
                                    },
                                ]}
                                label={`variance estimate (${squared})`}
                                format={(tick) => String(Number(tick.toFixed(4)))}
                                description={`${SAMPLES.toLocaleString()} variance estimates from samples of ${state.size} ${critter.many}, each the sum of squares divided by ${heading.includes('− 1') ? 'n − 1' : 'n'}.`}
                            />
                        </Field>
                    ))}
                    <Field heading={`Averages over ${SAMPLES.toLocaleString()} samples`}>
                        <Derivation
                            lines={[
                                String.raw`\sigma^2 &= ${runs.variance.toFixed(varianceDigits)}`,
                                String.raw`\text{average of } \tfrac{\text{SS}}{n} &= ${averageByN.toFixed(varianceDigits)} \approx \tfrac{n-1}{n}\sigma^2 = ${(((state.size - 1) / state.size) * runs.variance).toFixed(varianceDigits)}`,
                                String.raw`\text{average of } \tfrac{\text{SS}}{n-1} &= ${averageByDf.toFixed(varianceDigits)} \approx \sigma^2`,
                            ]}
                        />
                    </Field>
                    {controls(false)}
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
