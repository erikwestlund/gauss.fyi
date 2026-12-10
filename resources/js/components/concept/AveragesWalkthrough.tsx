import { Link } from '@inertiajs/react';
import { type ReactNode, useMemo, useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { PopulationChart } from '@/components/viz/PopulationChart';
import { type SampleRow, SampleRows } from '@/components/viz/SampleRows';
import type { Moments } from '@/lib/examples';
import {
    POPULATIONS,
    type Population,
    type PopulationId,
    QUADRUPLING_PRESETS,
    SAMPLE_SIZE,
    SAMPLE_SIZE_PRESETS,
    SAMPLES,
    SHAPES,
    type SamplingState,
    heightsOf,
    population as findPopulation,
    shapeHeights,
} from '@/lib/populations';

import {
    CountControl,
    HAND_SIZING,
    HandControls,
    KControl,
    type PileExample,
    PileFigure,
    PlayControls,
    usePileSteps,
} from './pile';
import { type SamplingRun, momentsOf } from './useSamplingRun';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: SamplingState;
    update: (change: Partial<SamplingState>) => void;
    run: SamplingRun;
    reducedMotion: boolean;
    speed: number;
    setSpeed: (speed: number) => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

// Samples shown side by side in the "Several samples" step.
const ROWS = 6;
const POLL_SIZES = [100, 400, 1000, 4000];
// Half the width of the central 95% of a normal distribution, in standard deviations.
const Z_95 = 1.96;

// The sampling distribution of the mean, one idea per step: a population the
// reader can redraw, one sample, several samples, a pile of sample averages
// added by hand, thousands of them, the sample size, the square-root rule,
// and a poll's margin of error.
export function AveragesWalkthrough(props: Props) {
    const { state, update, run, actions } = props;
    const [sample, setSample] = useState(0);

    // Step 1 follows every stroke of a drag. The later steps use the run's
    // population, which settles a moment after the drag stops.
    const drawn = findPopulation(state.population);
    const drawnHeights = heightsOf(state);
    const drawnMoments = useMemo(() => momentsOf(run.stats, drawn, drawnHeights), [run.stats, drawn, drawnHeights]);
    const edited = state.heights !== null;

    const { population, heights, populationMoments: moments, theory } = run;
    const { member, quantity } = population;
    const size = state.k;
    const show = (value: number, extra = 0) => population.format(value, population.digits + extra);
    const members = (count: number) => `${count.toLocaleString()} ${count === 1 ? member.one : member.many}`;

    const example: PileExample = {
        center: moments?.mean ?? 0,
        unit: '',
        digits: population.digits,
        format: population.format,
        item: { one: 'sample average', many: 'sample averages' },
        k: { ...SAMPLE_SIZE, presets: SAMPLE_SIZE_PRESETS },
        n: SAMPLES,
    };
    const pile = { ...props, example };
    const go = usePileSteps(example, run, state, update, { hand: 3, play: 4 });

    const rows: SampleRow[] = Array.from({ length: ROWS }, (_, i) => {
        const values = run.sampleOf(sample + i) ?? new Float64Array(0);
        return { number: sample + i + 1, values, average: mean(values) };
    });
    const current = rows[0];

    const description = `${run.shown.toLocaleString()} sample averages stacked by value, with the normal curve that has the same mean and standard deviation.`;
    const populationDescription = (of: Population, m: Moments | undefined) =>
        `The distribution of ${of.quantity.many} in the population.${m ? ` The mean is ${of.format(m.mean, of.digits)} and the standard deviation is ${of.format(m.sd, of.digits)}.` : ''}`;

    // The population over the pile of averages, on one x axis.
    const stacked = (options: { total?: number; plain?: boolean } = {}) => (
        <div className="flex flex-col gap-1">
            <ChartLabel>
                Population: {quantity.many}
                {edited && ', edited'}
            </ChartLabel>
            <PopulationChart
                population={population}
                heights={heights}
                moments={moments}
                align={theory && { total: options.total ?? state.n, sd: theory.sd }}
                height={150}
                description={populationDescription(population, moments)}
            />
            <ChartLabel>
                Averages of samples of {size.toLocaleString()} {size === 1 ? member.one : member.many}
            </ChartLabel>
            <PileFigure {...pile} total={options.total} plain={options.plain} description={description} />
        </div>
    );

    const picker = <PopulationPicker state={state} update={update} />;

    const steps: Step[] = [
        {
            label: 'The population',
            title: 'A population can have any shape',
            body: (
                <>
                    <p>
                        A population is the full set of values in question, such as the commute time of every worker in
                        the United States. The chart below shows how one population's values are distributed. Its mean,
                        standard deviation (SD), and skewness are listed under it. Skewness measures asymmetry. It is 0
                        for a symmetric distribution and positive when the longer tail is on the right.
                    </p>
                    <PopulationCaption id={drawn.id} edited={edited} />
                    <p>
                        Click and drag on the chart to reshape the population. Any shape works, including spikes, gaps,
                        and a single tall tail. Click “Restore the data” below to return to the original data.
                    </p>
                </>
            ),
            sources: [drawn.source],
            figure: (
                <PopulationChart
                    population={drawn}
                    heights={drawnHeights}
                    moments={drawnMoments}
                    stats
                    onChange={(next) => update({ heights: next })}
                    height={280}
                    description={populationDescription(drawn, drawnMoments)}
                />
            ),
            controls: picker,
        },
        {
            label: 'One sample',
            title: "A sample's average differs from the population's mean",
            body: (
                <p>
                    A sample is a set of values drawn at random from the population. Sample {current.number} below has{' '}
                    {members(size)}. Each dot represents one value. The sample's average is {show(current.average)}. The
                    population's mean is {moments ? show(moments.mean) : '…'}. This simulation draws each value
                    independently from the population's distribution. Click “Take another sample” below to see how each
                    sample's average differs.
                </p>
            ),
            figure: (
                <PopulationChart
                    population={population}
                    heights={heights}
                    moments={moments}
                    sample={current}
                    description={`Sample ${current.number} of ${members(size)} against the population. The sample's average is ${show(current.average)}.`}
                />
            ),
            controls: (
                <button type="button" className="btn btn-primary" onClick={() => setSample((n) => n + 1)}>
                    Take another sample
                </button>
            ),
        },
        {
            label: 'Several samples',
            title: 'The average varies from sample to sample',
            body: (
                <p>
                    Each row below is a separate sample of {members(size)}. The dots are its values and the bar marks
                    its average. Every sample has a different average. The averages vary less than the single values do
                    because each one combines high and low values. Click “Take {ROWS} more samples” below to see another
                    set.
                </p>
            ),
            figure: (
                <div className="flex flex-col gap-1">
                    <PopulationChart
                        population={population}
                        heights={heights}
                        moments={moments}
                        height={150}
                        description={populationDescription(population, moments)}
                    />
                    <SampleRows population={population} samples={rows} mean={moments?.mean ?? 0} />
                </div>
            ),
            controls: (
                <button type="button" className="btn btn-primary" onClick={() => setSample((n) => n + ROWS)}>
                    Take {ROWS} more samples
                </button>
            ),
        },
        {
            label: 'Add sample averages',
            title: 'Add sample averages to see their distribution',
            body: (
                <p>
                    Each dot below represents the average of one sample of {members(size)}. Click “Add 1” or “Add 5”
                    below to add several at a time. Then use the larger buttons to add more and see how the averages are
                    distributed. The distribution of the averages of all possible samples is called the sampling
                    distribution of the mean.
                </p>
            ),
            figure: stacked({ total: Math.max(HAND_SIZING, run.shown) }),
            controls: <HandControls {...pile} />,
        },
        {
            label: 'Watch averages accumulate',
            title: `Watch the averages of ${state.n.toLocaleString()} samples accumulate`,
            body: (
                <p>
                    Click “Play” below to watch the sample averages accumulate. Their distribution is centered on the
                    population's mean. It is narrower than the population's distribution and closer to a normal curve
                    even when the population is far from normal. An average far from the population's mean needs most of
                    a sample's values to be high or most to be low, which is rare. Use “Population” below to switch
                    populations or go back to the first step to draw one.
                </p>
            ),
            figure: stacked(),
            controls: (
                <div className="flex w-full flex-col gap-3">
                    <PlayControls {...pile} />
                    {picker}
                </div>
            ),
        },
        {
            label: 'Sample size',
            title: 'Larger samples make the averages vary less and follow a normal distribution more closely',
            body: (
                <>
                    <p>
                        With a sample size of 1, each average is a single value. The averages then follow the
                        population's own distribution. As the sample size increases, the distribution of the averages
                        narrows and its shape converges to a normal distribution. The convergence of the shape is the
                        central limit theorem. Use “Sample size” below to change the number of values in each sample.
                    </p>
                    <p>
                        The SD of the sample averages measures how far a typical sample's average is from the
                        population's mean. It equals the population's SD divided by the square root of the sample size.
                        This quantity is called the standard error of the mean.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    {stacked()}
                    <StandardErrorCard run={run} size={size} show={show} />
                </div>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <KControl {...pile} />
                    <CountControl {...pile} />
                    {picker}
                    <div>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ k: SAMPLE_SIZE.default, n: SAMPLES.default })}
                        >
                            Reset
                        </button>
                    </div>
                </div>
            ),
        },
        {
            label: 'Square-root rule',
            title: 'Four times the sample size halves the standard error',
            body: (
                <>
                    <p>
                        The standard error decreases with the square root of the sample size. A sample four times as
                        large has half the standard error.{' '}
                        {moments &&
                            `With this population the standard error is ${show(moments.sd / 2, 1)} at a sample size of 4, ${show(moments.sd / 4, 1)} at 16, and ${show(moments.sd / 8, 1)} at 64. `}
                        Click the 4, 16, and 64 presets under “Sample size” below and compare the SD in the corner of
                        the chart.
                    </p>
                    <p>
                        The same square-root relationship holds in the{' '}
                        <Link
                            href="/concepts/normal-distributions-in-nature/diffusion#rate-of-spread"
                            className="text-series-1 underline underline-offset-2"
                        >
                            diffusion simulation
                        </Link>
                        . The SD of the ink particles' positions increases with the square root of time.
                    </p>
                </>
            ),
            figure: stacked(),
            controls: (
                <NumberControl
                    label={SAMPLE_SIZE.label}
                    value={size}
                    min={SAMPLE_SIZE.min}
                    max={SAMPLE_SIZE.max}
                    log
                    presets={QUADRUPLING_PRESETS}
                    onChange={(k) => update({ k })}
                />
            ),
        },
        {
            label: 'Polls',
            title: "A poll's margin of error comes from the standard error",
            body: (
                <>
                    <p>
                        A poll is a sample. Each answer counts as 1 if it supports a candidate and 0 if it does not. The
                        candidate's share in the poll is the average of those values. The margin of sampling error
                        describes how close a poll's result is expected to be to the value in the full population. At
                        the 95% confidence level, about 95 of 100 polls run the same way would be within the margin{' '}
                        <Cite id="mercer2016" />.
                    </p>
                    <p>
                        In a normal distribution 95% of values are within {Z_95} SDs of the mean. The margin of error is
                        therefore {Z_95} standard errors. When support is near 50%, a single answer has an SD of 0.5. A
                        poll of 1,000 people then has a standard error of 0.5 / √1,000, or{' '}
                        {(100 * standardErrorOfShare(1000)).toFixed(1)} percentage points. Its margin of error is{' '}
                        {marginOfError(1000)} points. This calculation assumes a simple random sample.
                    </p>
                    <PollMargins />
                </>
            ),
            sources: ['mercer2016'],
            figure: stacked({ plain: true }),
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={go} actions={actions} />;
}

const standardErrorOfShare = (size: number) => 0.5 / Math.sqrt(size);
const marginOfError = (size: number) => (100 * Z_95 * standardErrorOfShare(size)).toFixed(1);

function mean(values: ArrayLike<number>): number {
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[i];

    return values.length ? sum / values.length : 0;
}

function ChartLabel({ children }: { children: ReactNode }) {
    return <p className="font-mono text-[12px] text-ink-2">{children}</p>;
}

// What each population is, where it comes from, and how the simulation simplifies it.
function PopulationCaption({ id, edited }: { id: PopulationId; edited: boolean }) {
    const captions: Record<PopulationId, ReactNode> = {
        commute: (
            <>
                The data are the one-way travel times to work of 143.9 million US workers aged 16 and older who did not
                work from home, from the 2025 American Community Survey <Cite id="acsTravelTime2025" />. The survey
                reports counts in brackets. This simulation treats every time within a bracket as equally likely. The
                last bracket is 90 minutes or more. The simulation spreads those workers evenly between 90 and 120
                minutes.
            </>
        ),
        income: (
            <>
                The data are the incomes over the past 12 months of 134.1 million US households, from the 2025 American
                Community Survey <Cite id="acsHouseholdIncome2025" />. The survey reports counts in brackets. This
                simulation treats every income within a bracket as equally likely. The last bracket is $200,000 or more.
                The simulation spreads those households evenly between $200,000 and $500,000.
            </>
        ),
        lead: (
            <>
                The data are the blood lead levels of 7,586 people aged 1 and older, measured in micrograms per
                deciliter (µg/dL) by the National Health and Nutrition Examination Survey from August 2021 to August
                2023 <Cite id="nhanesBloodLead2023" />. This simulation weights each person by the survey's sample
                weight and groups the levels in bins of 0.1 µg/dL. It leaves out the 0.6% of the weighted sample at 5
                µg/dL or more.
            </>
        ),
    };

    return (
        <p>
            {captions[id]}
            {edited && ' The chart below has been edited and no longer shows these data.'}
        </p>
    );
}

interface PickerProps {
    state: SamplingState;
    update: (change: Partial<SamplingState>) => void;
}

// Chooses the population: one of the real data sets, an abstract shape on the
// same axis, or the original data again after an edit.
function PopulationPicker({ state, update }: PickerProps) {
    const edited = state.heights !== null;
    const bins = findPopulation(state.population).heights.length;
    const chip = (active: boolean) =>
        `rounded-full border-2 px-3 py-0.5 text-sm font-semibold ${active ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3'}`;

    return (
        <div className="flex w-full flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Population">
                <span className="pr-1 text-sm font-semibold text-ink-2">Population</span>
                {POPULATIONS.map((option) => (
                    <button
                        key={option.id}
                        type="button"
                        className={chip(option.id === state.population && !edited)}
                        aria-pressed={option.id === state.population && !edited}
                        onClick={() => update({ population: option.id, heights: null })}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Shape">
                <span className="pr-1 text-sm font-semibold text-ink-2">Shape</span>
                {SHAPES.map((shape) => (
                    <button
                        key={shape.id}
                        type="button"
                        className={chip(false)}
                        onClick={() => update({ heights: shapeHeights(shape.id, bins) })}
                    >
                        {shape.label}
                    </button>
                ))}
                <button type="button" className="btn ml-2" onClick={() => update({ heights: null })} disabled={!edited}>
                    Restore the data
                </button>
            </div>
        </div>
    );
}

interface CardProps {
    run: SamplingRun;
    size: number;
    show: (value: number, extra?: number) => string;
}

// The standard error's formula with this population's numbers, and the
// expected moments of the averages against those of the averages shown.
function StandardErrorCard({ run, size, show }: CardProps) {
    const { populationMoments: moments, theory, sample } = run;
    if (!moments || !theory) return null;

    const rows: [string, keyof Moments][] = [
        ['Mean', 'mean'],
        ['Standard deviation', 'sd'],
        ['Skewness', 'skewness'],
    ];
    const display = (key: keyof Moments, value: number) =>
        key === 'skewness' ? value.toFixed(2).replace('-', '−') : show(value, 1);

    return (
        <div className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">
            <Tex className="text-[17px] leading-relaxed text-ink">
                {String.raw`\text{standard error} = \frac{\text{population SD}}{\sqrt{\text{sample size}}}`}
            </Tex>
            <p>
                The population's SD is {show(moments.sd, 1)} and the sample size is {size.toLocaleString()}. The
                standard error is {show(moments.sd, 1)} / √{size.toLocaleString()} = {show(theory.sd, 1)}.
            </p>
            <table className="mt-1 w-full font-mono text-xs tabular-nums">
                <caption className="sr-only">
                    Expected mean, standard deviation, and skewness of the sample averages compared with the sample
                    averages shown
                </caption>
                <thead>
                    <tr className="text-left text-ink-3">
                        <th scope="col" className="py-0.5 font-normal" />
                        <th scope="col" className="py-0.5 text-right font-normal">
                            expected
                        </th>
                        <th scope="col" className="py-0.5 text-right font-normal">
                            shown
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, key]) => (
                        <tr key={key} className="border-t border-rule">
                            <th scope="row" className="py-0.5 text-left font-normal">
                                {label}
                            </th>
                            <td className="py-0.5 text-right text-ink">{display(key, theory[key])}</td>
                            <td className="py-0.5 text-right text-ink">{sample ? display(key, sample[key]) : '–'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function PollMargins() {
    const cell = 'px-3 py-1.5 text-right font-mono tabular-nums';

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">
                    Margin of error at the 95% confidence level for support near 50%
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th className="py-1.5 pr-3 text-left font-semibold">People polled</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Standard error</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Margin of error</th>
                    </tr>
                </thead>
                <tbody>
                    {POLL_SIZES.map((size) => (
                        <tr key={size} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {size.toLocaleString()}
                            </th>
                            <td className={cell}>{(100 * standardErrorOfShare(size)).toFixed(1)} points</td>
                            <td className={cell}>±{marginOfError(size)} points</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
