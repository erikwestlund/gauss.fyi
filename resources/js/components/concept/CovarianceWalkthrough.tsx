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

// What covariance is, built slowly from pairs of measures on the same critters:
// each critter as a point, its place relative to both means, whether its two
// deviations agree, their product, the average of the products, and the
// covariance of a measure with itself, which is its variance.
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
    const one = xAxis.one;
    const many = xAxis.many;
    const [selected, setSelected] = useState(0);
    const chosen = Math.min(selected, n - 1);
    const focus = pairs[chosen];
    const dx = focus.x - mx;
    const dy = focus.y - my;
    const agreeing = pairs.filter((pair) => (pair.x - mx) * (pair.y - my) >= 0).length;

    const drawAgain = () => update({ seed: (state.seed + 1) % 1_000_000 });
    const line = { left: state.left, right: state.right };
    const description = `${n} ${many} plotted by ${xAxis.measure} (${xAxis.unit}) across and ${yAxis.measure} (${yAxis.unit}) up`;
    const plot = (extra: Partial<Parameters<typeof PairPlot>[0]>, what: string) => (
        <PairPlot xAxis={xAxis} yAxis={yAxis} pairs={pairs} description={`${description}, ${what}.`} {...extra} />
    );
    const pick = { selected: chosen, onSelect: setSelected };
    const axes: [string, Critter][] = [
        ['X', xAxis],
        ['Y', yAxis],
    ];

    const idColumn: Column<Pair> = {
        name: columnName(one, 'id'),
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
    const deviationColumns: Column<Pair>[] = [
        {
            name: `${columnName(xAxis.measure)}_deviation`,
            value: (pair) => fixed(pair.x - mx, xPlaces),
            align: 'right',
            sortBy: (pair) => pair.x - mx,
        },
        {
            name: `${columnName(yAxis.measure)}_deviation`,
            value: (pair) => fixed(pair.y - my, yPlaces),
            align: 'right',
            sortBy: (pair) => pair.y - my,
        },
    ];

    // The chosen critter in words: how far it sits from each mean, and which way.
    const placed = (value: number, places: number, axis: Critter) =>
        compared(axis.measure, value >= 0, `${fixed(Math.abs(value), places)} ${axis.unit}`);
    const xWords = placed(dx, xPlaces, xAxis);
    // "is 4.7 cm shorter and 0.26 kg lighter": a second "is" is dropped.
    const yWords = placed(dy, yPlaces, yAxis).replace(/^is /, xWords.startsWith('is ') ? '' : 'is ');

    const steps: Step[] = [
        {
            label: 'Generate data',
            title: 'Generate some data',
            body: (
                <>
                    <p>
                        The <strong>covariance</strong> describes how two measures of the same things{' '}
                        <strong>co-vary</strong>, or move together.
                    </p>
                    <p>
                        Below, you can generate a data set of two measures. You can pick its slope by drawing a line.
                        You can alter the amount of spread around that line by setting its standard deviation.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-5">
                    <Field heading="Pick a subject">
                        <Choices
                            label="Subject"
                            options={SUBJECTS.map((option) => ({
                                key: option.id,
                                label: capitalize(option.many),
                                icon: <CritterIcon id={option.id} size={24} />,
                            }))}
                            selected={state.critter}
                            onSelect={(key) => update({ critter: key as CritterId })}
                        />
                    </Field>
                    <Field heading="Two measures">
                        <dl className="flex flex-wrap gap-2 text-sm">
                            {axes.map(([axis, measure]) => (
                                <div
                                    key={axis}
                                    className="flex items-center gap-2 rounded-full border-2 border-rule bg-card py-1 pr-4 pl-3"
                                >
                                    <dt className="font-mono text-xs text-ink-3">{axis}</dt>
                                    <dd className="font-semibold text-ink">
                                        {capitalize(measure.measure)} ({measure.unit})
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </Field>
                    <Field heading={`How many ${many}?`}>
                        <Choices
                            label="How many"
                            options={PAIR_SIZES.map((size) => ({ key: String(size), label: String(size) }))}
                            selected={String(n)}
                            onSelect={(key) => update({ n: Number(key) })}
                        />
                    </Field>
                    <Field heading="Draw a relationship" hint="Pick two points to draw a line.">
                        {plot({ line, onDraw: (next) => update(next) }, 'scattered around a drawn line')}
                    </Field>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                        <NumberControl
                            label="Spread around the line"
                            value={state.scatter}
                            min={SCATTER.min}
                            max={SCATTER.max}
                            step={SCATTER.step}
                            format={(value) =>
                                `SD ${fixed(value * (yAxis.domain[1] - yAxis.domain[0]), yAxis.digits + 1)} ${yAxis.unit}`
                            }
                            onChange={(scatter) => update({ scatter })}
                        />
                        <button type="button" className="btn" onClick={drawAgain}>
                            Draw again
                        </button>
                    </div>
                    <Field heading="Your data">
                        <DataFrame
                            caption={`${n} ${many}, each with a ${xAxis.measure} and a ${yAxis.measure}`}
                            rows={pairs}
                            columns={[idColumn, ...valueColumns]}
                        />
                    </Field>
                </div>
            ),
        },
        {
            label: 'Two numbers per point',
            title: 'Two numbers per point',
            body: (
                <p>
                    Each {one} is one point with two numbers. Its {xAxis.measure} sets how far across it sits, and its{' '}
                    {yAxis.measure} sets how far up.
                </p>
            ),
            figure: (
                <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start">
                    <Field heading="Every point" hint={`Select any ${one} to read its two numbers.`}>
                        {plot({ ...pick, guides: true }, `with ${one} ${chosen + 1} marked`)}
                    </Field>
                    <Field heading={`${capitalize(one)} ${chosen + 1}`}>
                        <Derivation
                            lines={[
                                `x_{${chosen + 1}} &= ${tex(focus.x, xAxis.digits)}\\text{ ${xAxis.unit}}`,
                                `y_{${chosen + 1}} &= ${tex(focus.y, yAxis.digits)}\\text{ ${yAxis.unit}}`,
                            ]}
                        />
                    </Field>
                </div>
            ),
        },
        {
            label: 'Find both centers',
            title: 'Find both centers',
            body: (
                <p>
                    As with the standard deviation, we start from the center: the mean of each measure. The two means
                    cross at the center of the data and split the plot into four quadrants.
                </p>
            ),
            figure: (
                <div className="flex flex-col gap-6">
                    {plot({ means: true }, 'with both means marked')}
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
            label: 'Compare to the center',
            title: 'Compare each point to the center',
            body: (
                <p>
                    Each {one} has a deviation on each measure: how far it sits from that measure’s mean, and in which
                    direction. A {one} right of the vertical line {compared(xAxis.measure, true)} than average. One
                    above the horizontal line {compared(yAxis.measure, true)} than average.
                </p>
            ),
            figure: (
                <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start">
                    <Field heading="Deviations from both means" hint={`Select any ${one} to see its deviations.`}>
                        {plot(
                            { ...pick, means: true, arrows: true },
                            `with ${one} ${chosen + 1}'s deviations drawn as arrows`,
                        )}
                    </Field>
                    <Field heading={`${capitalize(one)} ${chosen + 1}`}>
                        <p className="text-[15px] text-ink-2">
                            {capitalize(one)} {chosen + 1} {xWords} and {yWords} than average.
                        </p>
                        <Derivation
                            lines={[
                                `x_{${chosen + 1}} - \\bar{x} &= ${tex(dx, xPlaces)}\\text{ ${xAxis.unit}}`,
                                `y_{${chosen + 1}} - \\bar{y} &= ${tex(dy, yPlaces)}\\text{ ${yAxis.unit}}`,
                            ]}
                        />
                    </Field>
                </div>
            ),
        },
        {
            label: 'Do they move together?',
            title: 'Do they move together?',
            body: (
                <>
                    <p>
                        Two measures move together when a {one} above average on one tends to be above average on the
                        other. Points in the upper-right and lower-left quadrants agree: their two deviations have the
                        same sign. Points in the other two quadrants disagree.
                    </p>
                    <p>
                        Here {agreeing} of {n} {many} agree. Counting is a start, but it treats a {one} just off the
                        center the same as one far out on both measures. The far ones say more about how the measures
                        relate.
                    </p>
                </>
            ),
            figure: plot(
                { means: true, quadrants: true },
                `with ${agreeing} points agreeing in sign and ${n - agreeing} disagreeing`,
            ),
        },
        {
            label: 'Multiply the deviations',
            title: 'Multiply the deviations',
            body: (
                <>
                    <p>
                        Multiplying a {one}’s two deviations keeps the sign rule: the product is positive when they
                        agree and negative when they disagree. It also weighs each {one} by how far it sits from the
                        center on both measures.
                    </p>
                    <p>The product is the area of the rectangle from the {one} to where the two means cross.</p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-8">
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start">
                        <Field heading="Products of deviations" hint={`Select any ${one} to multiply its deviations.`}>
                            {plot(
                                { ...pick, means: true, rectangles: true },
                                `with each ${one}'s rectangle of deviations`,
                            )}
                        </Field>
                        <Field heading={`Product for ${one} ${chosen + 1}`}>
                            <Derivation lines={productLines(xAxis, yAxis, focus, mx, my, chosen)} />
                        </Field>
                    </div>
                    <Field heading="Dataset with products added">
                        <DataFrame
                            caption={`Each ${one}'s deviations and their product`}
                            rows={pairs}
                            columns={[
                                idColumn,
                                ...valueColumns,
                                ...deviationColumns,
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
                        When the blue rectangles outweigh the red ones, the covariance is positive: the measures tend to
                        rise together. When red outweighs blue, it is negative. When the two balance, it is near zero.
                    </p>
                    <p>
                        Covariance is in the two units multiplied together (here, {productUnit}), so its size is hard to
                        judge on its own. Dividing it by both standard deviations gives the <strong>correlation</strong>
                        , which runs from −1 to 1.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-6">
                    {plot({ means: true, rectangles: true }, `with each ${one}'s rectangle of deviations`)}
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
        {
            label: 'Covariance with itself',
            title: 'The covariance of a measure with itself is its variance',
            body: (
                <>
                    <p>
                        Pair {xAxis.measure} with itself. Every {one} lands on the diagonal, its two deviations are the
                        same number, and each rectangle becomes a square.
                    </p>
                    <p>
                        The products are now squared deviations, so their average is the variance from the standard
                        deviation question:
                    </p>
                    <Tex display className="overflow-x-auto text-ink">
                        {String.raw`\text{Cov}(x, x) = \frac{1}{n} \sum_{i=1}^{n} (x_i - \bar{x})^2 = \text{Variance}(x)`}
                    </Tex>
                    <p>
                        Covariance extends variance from one measure to two: instead of squaring one deviation, it
                        multiplies two.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-6">
                    <PairPlot
                        xAxis={xAxis}
                        yAxis={xAxis}
                        pairs={pairs.map((pair) => ({ x: pair.x, y: pair.x }))}
                        means
                        rectangles
                        square
                        description={`${n} ${many} plotted by ${xAxis.measure} against itself, with each pair of deviations forming a square.`}
                    />
                    <Field heading="Full calculation">
                        <Derivation
                            lines={[
                                `\\text{Cov}(x, x) &= \\frac{1}{${n}} \\sum_{i=1}^{${n}} (x_i - \\bar{x})^2`,
                                `&= ${tex(sdx ** 2, xPlaces + 1)}\\text{ ${xAxis.unit}}^2`,
                                `\\text{SD}_x &= \\sqrt{${tex(sdx ** 2, xPlaces + 1)}} = ${tex(sdx, xPlaces)}\\text{ ${xAxis.unit}}`,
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
                    <PairStrip
                        state={state}
                        update={update}
                        xAxis={xAxis}
                        yAxis={yAxis}
                        pairs={pairs}
                        drawAgain={drawAgain}
                        onEdit={() => update({ step: 0 })}
                    />
                ) : undefined
            }
        />
    );
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

// A verb phrase placing a critter above or below average on a measure, with
// an optional amount: "is heavier", "is 0.3 kg lighter", "sleeps 1.5 hours more".
function compared(measure: string, more: boolean, amount = ''): string {
    if (measure === 'sleep') return `sleeps ${amount ? `${amount} ` : ''}${more ? 'more' : 'less'}`;
    const words: Record<string, [string, string]> = {
        height: ['taller', 'shorter'],
        length: ['longer', 'shorter'],
        weight: ['heavier', 'lighter'],
        speed: ['faster', 'slower'],
        'shell width': ['wider', 'narrower'],
        age: ['older', 'younger'],
    };
    const [up, down] = words[measure] ?? ['higher', 'lower'];

    return `is ${amount ? `${amount} ` : ''}${more ? up : down}`;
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
        `x_{${i}} - \\bar{x} &= ${tex(dx, xPlaces)}\\text{ ${xAxis.unit}}`,
        `y_{${i}} - \\bar{y} &= ${tex(dy, yPlaces)}\\text{ ${yAxis.unit}}`,
        `\\text{product} &= ${paren(tex(dx, xPlaces))} \\times ${paren(tex(dy, yPlaces))}`,
        `&= ${tex(dx * dy, xPlaces + yPlaces)}\\text{ ${xAxis.unit}·${yAxis.unit}}`,
    ];
}

interface StripProps {
    state: CovarianceState;
    update: (change: Partial<CovarianceState>) => void;
    xAxis: Critter;
    yAxis: Critter;
    pairs: Pair[];
    drawAgain: () => void;
    onEdit: () => void;
}

// The data maker, pinned over the later steps: a small plot to draw on, and
// the subject, size, and scatter.
function PairStrip({ state, update, xAxis, yAxis, pairs, drawAgain, onEdit }: StripProps) {
    return (
        <div
            role="group"
            aria-label="Data"
            className="sticky top-3 z-10 -mx-1 mt-2 flex flex-col gap-1 rounded-2xl border-2 border-ink bg-card px-3 pt-2.5 pb-2.5 shadow-[2px_2px_0_var(--color-ink)] max-lg:top-14"
        >
            <span
                aria-hidden="true"
                className="absolute -top-3 left-5 rounded-full border-2 border-ink bg-card px-2.5 py-px text-xs font-bold text-ink"
            >
                Data
            </span>
            <div className="max-sm:hidden">
                <PairPlot
                    xAxis={xAxis}
                    yAxis={yAxis}
                    pairs={pairs}
                    line={{ left: state.left, right: state.right }}
                    onDraw={(next) => update(next)}
                    compact
                    description={`${pairs.length} ${xAxis.many} plotted by ${xAxis.measure} and ${yAxis.measure}. Pick two points to draw a new line.`}
                />
            </div>
            <div className="flex items-center gap-2 sm:flex-wrap">
                <CritterIcon id={state.critter} size={28} />
                <Select
                    className="max-sm:hidden"
                    label="Subject"
                    value={state.critter}
                    options={SUBJECTS.map((option) => ({ value: option.id, label: capitalize(option.many) }))}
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
        </div>
    );
}
