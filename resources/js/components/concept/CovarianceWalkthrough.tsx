import { useMemo, useState } from 'react';

import { Choices } from '@/components/controls/Choices';
import { Field } from '@/components/controls/Field';
import { NumberControl } from '@/components/controls/NumberControl';
import { Select } from '@/components/controls/Select';
import { Derivation } from '@/components/math/Derivation';
import { Tex } from '@/components/math/Tex';
import { CritterIcon } from '@/components/viz/Critters';
import { type Column, DataFrame, columnName } from '@/components/viz/DataFrame';
import { PairPlot } from '@/components/viz/PairPlot';
import { type CovarianceState, PAIR_SIZES, SCATTER, axesOf, covarianceOf, meanOf, pairsOf } from '@/lib/covariance';
import { type Critter, type CritterId, SUBJECTS, fixed } from '@/lib/spread';

import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: CovarianceState;
    update: (change: Partial<CovarianceState>) => void;
}

type Pair = { x: number; y: number };

// What covariance is, built from pairs of measures on the same critters: their
// two means, the product of each critter's two deviations, and the average of
// those products.
export function CovarianceWalkthrough({ state, update }: Props) {
    const [xAxis, yAxis] = axesOf(state.critter);
    const pairs = useMemo(() => pairsOf(state), [state]);
    const n = pairs.length;
    const mx = meanOf(pairs.map((pair) => pair.x));
    const my = meanOf(pairs.map((pair) => pair.y));
    const covariance = covarianceOf(pairs);
    const sdx = Math.sqrt(pairs.reduce((sum, pair) => sum + (pair.x - mx) ** 2, 0) / n);
    const sdy = Math.sqrt(pairs.reduce((sum, pair) => sum + (pair.y - my) ** 2, 0) / n);
    const correlation = sdx > 0 && sdy > 0 ? covariance / (sdx * sdy) : 0;
    const xPlaces = xAxis.digits + 1;
    const yPlaces = yAxis.digits + 1;
    const productPlaces = xPlaces + yPlaces;
    const productUnit = `${xAxis.unit}·${yAxis.unit}`;
    const name = n === 1 ? xAxis.one : xAxis.many;
    const [selected, setSelected] = useState(0);
    const chosen = Math.min(selected, n - 1);

    const drawAgain = () => update({ seed: (state.seed + 1) % 1_000_000 });
    const line = { left: state.left, right: state.right };
    const description = `${n} ${name} plotted by ${xAxis.measure} (${xAxis.unit}) across and ${yAxis.measure} (${yAxis.unit}) up`;

    const idColumn: Column<Pair> = {
        name: columnName(xAxis.one, 'id'),
        value: (_, i) => i + 1,
        muted: true,
        sortBy: (_, i) => i,
    };
    const valueColumns: Column<Pair>[] = [
        {
            name: columnName(xAxis.measure, xAxis.unit),
            value: (pair) => fixed(pair.x, xAxis.digits),
            align: 'right',
            sortBy: (pair) => pair.x,
        },
        {
            name: columnName(yAxis.measure, yAxis.unit),
            value: (pair) => fixed(pair.y, yAxis.digits),
            align: 'right',
            sortBy: (pair) => pair.y,
        },
    ];

    const maker = (
        <div className="flex flex-col gap-5">
            <Field heading="Pick a subject">
                <Choices
                    label="Subject"
                    options={SUBJECTS.map((option) => ({
                        key: option.id,
                        label: option.many[0].toUpperCase() + option.many.slice(1),
                        icon: <CritterIcon id={option.id} size={24} />,
                    }))}
                    selected={state.critter}
                    onSelect={(key) => update({ critter: key as CritterId })}
                />
            </Field>
            <Field heading="How many?">
                <Choices
                    label="How many"
                    options={PAIR_SIZES.map((size) => ({ key: String(size), label: String(size) }))}
                    selected={String(n)}
                    onSelect={(key) => update({ n: Number(key) })}
                />
            </Field>
            <Field heading="Draw a relationship" hint="Press and drag across the plot to draw a line.">
                <PairPlot
                    xAxis={xAxis}
                    yAxis={yAxis}
                    pairs={pairs}
                    line={line}
                    onDraw={(next) => update(next)}
                    description={`${description}, scattered around a drawn line.`}
                />
            </Field>
            <div className="flex flex-wrap items-center justify-center gap-3">
                <NumberControl
                    label="Scatter"
                    value={state.scatter}
                    min={SCATTER.min}
                    max={SCATTER.max}
                    step={SCATTER.step}
                    format={(value) => `${Math.round(value * 100)}%`}
                    onChange={(scatter) => update({ scatter })}
                />
                <button type="button" className="btn" onClick={drawAgain}>
                    Draw again
                </button>
            </div>
            <Field heading="Your data">
                <DataFrame
                    caption={`${n} ${name}, each with a ${xAxis.measure} and a ${yAxis.measure}`}
                    rows={pairs}
                    columns={[idColumn, ...valueColumns]}
                />
            </Field>
        </div>
    );

    const steps: Step[] = [
        {
            label: 'Make paired data',
            title: 'Make paired data',
            body: (
                <>
                    <p>
                        The <strong>covariance</strong> describes how two measures of the same things vary together. To
                        see it, we need two measures on each {xAxis.one}: here, its {xAxis.measure} and its{' '}
                        {yAxis.measure}.
                    </p>
                    <p>
                        The {name} scatter around the line we draw. A steeper line or less scatter makes the two
                        measures move together more closely.
                    </p>
                </>
            ),
            figure: maker,
        },
        {
            label: 'Find both centers',
            title: 'Find both centers',
            body: (
                <p>
                    We find the mean of each measure, as on the standard deviation page. The two means split the plot
                    into four quadrants.
                </p>
            ),
            figure: (
                <div className="flex flex-col gap-6">
                    <PairPlot
                        xAxis={xAxis}
                        yAxis={yAxis}
                        pairs={pairs}
                        means
                        description={`${description}, with both means marked.`}
                    />
                    <Field heading="Both means">
                        <Derivation
                            lines={[
                                `\\bar{x} &= \\frac{1}{n}\\sum_{i=1}^{n} x_i = ${tex(mx, xPlaces)}\\text{ ${xAxis.unit}}`,
                                `\\bar{y} &= \\frac{1}{n}\\sum_{i=1}^{n} y_i = ${tex(my, yPlaces)}\\text{ ${yAxis.unit}}`,
                            ]}
                        />
                    </Field>
                </div>
            ),
        },
        {
            label: 'Multiply the deviations',
            title: 'Multiply the deviations',
            body: (
                <>
                    <p>
                        Each {xAxis.one} has a deviation in each measure. Multiplying the two gives one number per{' '}
                        {xAxis.one}, drawn as the area of a rectangle from the {xAxis.one} to the two means.
                    </p>
                    <p>
                        The product is positive when both values are above their means or both are below. It is negative
                        when one is above and the other below.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start">
                        <Field
                            heading="Products of deviations"
                            hint={`Select any ${xAxis.one} to multiply its deviations.`}
                        >
                            <PairPlot
                                xAxis={xAxis}
                                yAxis={yAxis}
                                pairs={pairs}
                                means
                                rectangles
                                selected={chosen}
                                onSelect={setSelected}
                                description={`${description}, each with a rectangle from the ${xAxis.one} to the two means.`}
                            />
                        </Field>
                        <Field heading={`Product for ${xAxis.one} ${chosen + 1}`}>
                            <Derivation lines={productLines(xAxis, yAxis, pairs[chosen], mx, my, chosen)} />
                        </Field>
                    </div>
                    <Field heading="Dataset with products added">
                        <DataFrame
                            caption={`Each ${xAxis.one}'s deviations and their product`}
                            rows={pairs}
                            columns={[
                                idColumn,
                                ...valueColumns,
                                {
                                    name: `${columnName(xAxis.measure)}_deviation`,
                                    value: (pair) => fixed(pair.x - mx, xPlaces),
                                    align: 'right',
                                },
                                {
                                    name: `${columnName(yAxis.measure)}_deviation`,
                                    value: (pair) => fixed(pair.y - my, yPlaces),
                                    align: 'right',
                                },
                                {
                                    name: 'product',
                                    value: (pair) => fixed((pair.x - mx) * (pair.y - my), productPlaces),
                                    align: 'right',
                                    sortBy: (pair) => (pair.x - mx) * (pair.y - my),
                                },
                            ]}
                        />
                    </Field>
                </div>
            ),
        },
        {
            label: 'Average the products',
            title: 'Average the products',
            body: (
                <>
                    <p>The average of the products is the covariance:</p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`\text{Cov}(x, y) = \frac{1}{n} \sum_{i=1}^{n} (x_i - \bar{x})(y_i - \bar{y})`}
                    </Tex>
                    <p>
                        When the positive products outweigh the negative ones, the covariance is positive and the two
                        measures tend to rise together. When they balance, it is near zero. The covariance of a measure
                        with itself is its variance.
                    </p>
                    <p>
                        Covariance is in the two units multiplied together (here, {productUnit}), so its size is hard to
                        judge. Dividing it by both standard deviations gives the <strong>correlation</strong>, which
                        runs from −1 to 1.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-6">
                    <PairPlot
                        xAxis={xAxis}
                        yAxis={yAxis}
                        pairs={pairs}
                        means
                        rectangles
                        description={`${description}, with each ${xAxis.one}'s rectangle of deviations.`}
                    />
                    <Field heading="Full calculation">
                        <Derivation
                            lines={[
                                `\\textstyle\\sum_{i=1}^{${n}} (x_i - \\bar{x})(y_i - \\bar{y})`,
                                `&= ${tex(covariance * n, productPlaces)}\\text{ ${productUnit}}`,
                                `\\text{Cov}(x, y) &= \\frac{${tex(covariance * n, productPlaces)}}{${n}}`,
                                `&= ${tex(covariance, productPlaces)}\\text{ ${productUnit}}`,
                                `r &= \\frac{\\text{Cov}(x, y)}{\\text{SD}_x\\,\\text{SD}_y}`,
                                `&= \\frac{${tex(covariance, productPlaces)}}{${tex(sdx, xPlaces)} \\times ${tex(sdy, yPlaces)}}`,
                                `&= ${tex(correlation, 2)}`,
                            ]}
                        />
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
            bar={
                state.step > 0 ? (
                    <PairStrip state={state} update={update} drawAgain={drawAgain} onEdit={() => update({ step: 0 })} />
                ) : undefined
            }
        />
    );
}

// A number for TeX: hyphen-minus is typeset as a minus sign there.
function tex(value: number, places: number): string {
    const text = value.toFixed(places);

    return Number(text) === 0 ? text.replace('-', '') : text;
}

// One critter's two deviations and their product.
function productLines(xAxis: Critter, yAxis: Critter, pair: Pair, mx: number, my: number, index: number): string[] {
    const i = index + 1;
    const dx = pair.x - mx;
    const dy = pair.y - my;
    const xPlaces = xAxis.digits + 1;
    const yPlaces = yAxis.digits + 1;
    const paren = (value: string) => (value.startsWith('-') ? `(${value})` : value);

    return [
        `x_{${i}} - \\bar{x} &= ${tex(pair.x, xAxis.digits)} - ${tex(mx, xPlaces)}`,
        `&= ${tex(dx, xPlaces)}\\text{ ${xAxis.unit}}`,
        `y_{${i}} - \\bar{y} &= ${tex(pair.y, yAxis.digits)} - ${tex(my, yPlaces)}`,
        `&= ${tex(dy, yPlaces)}\\text{ ${yAxis.unit}}`,
        `\\text{product} &= ${paren(tex(dx, xPlaces))} \\times ${paren(tex(dy, yPlaces))}`,
        `&= ${tex(dx * dy, xPlaces + yPlaces)}\\text{ ${xAxis.unit}·${yAxis.unit}}`,
    ];
}

interface StripProps {
    state: CovarianceState;
    update: (change: Partial<CovarianceState>) => void;
    drawAgain: () => void;
    onEdit: () => void;
}

// The paired-data controls, pinned over the later steps.
function PairStrip({ state, update, drawAgain, onEdit }: StripProps) {
    return (
        <div
            role="group"
            aria-label="Data"
            className="sticky top-3 z-10 -mx-1 mt-2 flex items-center gap-2 rounded-2xl border-2 border-ink bg-card px-3 py-2.5 shadow-[2px_2px_0_var(--color-ink)] max-lg:top-14 sm:flex-wrap"
        >
            <span
                aria-hidden="true"
                className="absolute -top-3 left-5 rounded-full border-2 border-ink bg-card px-2.5 py-px text-xs font-bold text-ink"
            >
                Data
            </span>
            <CritterIcon id={state.critter} size={28} />
            <Select
                className="max-sm:hidden"
                label="Subject"
                value={state.critter}
                options={SUBJECTS.map((option) => ({
                    value: option.id,
                    label: option.many[0].toUpperCase() + option.many.slice(1),
                }))}
                onChange={(value) => update({ critter: value as CritterId })}
            />
            <Select
                label="How many"
                mono
                value={String(state.n)}
                options={PAIR_SIZES.map((size) => ({ value: String(size), label: `n = ${size}` }))}
                onChange={(value) => update({ n: Number(value) })}
            />
            <div className="ml-auto flex shrink-0 gap-2">
                <button type="button" className="btn btn-sm" onClick={drawAgain}>
                    Draw again
                </button>
                <button type="button" className="btn btn-sm" onClick={onEdit}>
                    Edit data
                </button>
            </div>
        </div>
    );
}
