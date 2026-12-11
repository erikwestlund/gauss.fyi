import { Link } from '@inertiajs/react';
import { type CSSProperties, type ReactNode, useMemo, useRef, useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { type Interval, IntervalLadder } from '@/components/viz/IntervalLadder';
import { PopulationChart } from '@/components/viz/PopulationChart';
import { QQPlot } from '@/components/viz/QQPlot';
import { type SampleRow, SampleRows } from '@/components/viz/SampleRows';
import {
    DATA_POPULATIONS,
    type Population,
    type PopulationId,
    QUADRUPLING_PRESETS,
    RunningCoverage,
    SAMPLE_SIZE,
    SAMPLE_SIZE_PRESETS,
    SAMPLES,
    SHAPES,
    type SamplingState,
    type Shape,
    type ShapeId,
    heightsOf,
    population as findPopulation,
    shapeHeights,
} from '@/lib/populations';
import { DistKind } from '@/lib/stats';

import { ContextBar, type ContextFact } from './ContextBar';
import {
    CountControl,
    HAND_SIZING,
    HandControls,
    KControl,
    type PileExample,
    PileFigure,
    type PileRun,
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

// The steps other code needs by position.
const HAND_STEP = 4;
const PLAY_STEP = 5;
const STANDARDIZE_STEP = 8;
// From this step on the page streams each sample's t statistic for the intervals.
export const INTERVAL_STEPS_FROM = 9;
const POLLS_STEP = 12;

// Samples shown side by side in the "Several samples" step.
const ROWS = 10;
// Intervals drawn at a time in the interval steps.
const LADDER = 100;
// The standardized charts use at most this many sample means, so sorting them stays quick.
const Z_CAP = 50_000;
const Z_DOMAIN: [number, number] = [-4.5, 4.5];
const QQ_POINTS = 199;
const POLL_SIZES = [100, 400, 1000, 4000];
// Half the width of the central 95% of a normal distribution, in standard deviations.
const Z_95 = 1.96;

const tex = (source: string) => <Tex>{source}</Tex>;
const MU = tex(String.raw`\mu`);
const SIGMA = tex(String.raw`\sigma`);
const N = tex('n');
const XBAR = tex(String.raw`\bar{x}`);
const S = tex('s');
const SE = tex(String.raw`\sigma/\sqrt{n}`);
const SE_HAT = tex(String.raw`s/\sqrt{n}`);

// The sampling distribution of the mean, one idea per step. First why it is
// normal: a population the reader can redraw, one sample, several samples, the
// mean as a sum, a pile of sample means added by hand, thousands of them, the
// sample size, the square-root rule, and the standardized mean. Then how it
// supports inference: one sample with μ unknown, confidence intervals, their
// coverage in small samples, and a poll's margin of error.
export function AveragesWalkthrough(props: Props) {
    const { state, update, run, actions } = props;
    const [sample, setSample] = useState(0);
    const [batch, setBatch] = useState(0);
    const [useT, setUseT] = useState(false);

    // Step 1 follows every stroke of a drag. The later steps use the run's
    // population, which settles a moment after the drag stops.
    const drawn = findPopulation(state.population);
    const drawnHeights = heightsOf(state);
    const drawnMoments = useMemo(() => momentsOf(run.stats, drawn, drawnHeights), [run.stats, drawn, drawnHeights]);
    const edited = state.heights !== null;

    const { population, heights, populationMoments: moments, theory, stats, intervalSize } = run;
    const { member, quantity, valueOf } = population;
    const size = state.k;
    const show = (value: number, extra = 0) => population.format(value, population.digits + extra);
    const members = (count: number) => `${count.toLocaleString()} ${count === 1 ? member.one : member.many}`;

    const example: PileExample = {
        center: moments?.mean ?? 0,
        unit: '',
        digits: population.digits,
        format: population.format,
        item: { one: 'sample mean', many: 'sample means' },
        k: { ...SAMPLE_SIZE, presets: SAMPLE_SIZE_PRESETS },
        n: SAMPLES,
    };
    const pile = { ...props, example };
    const go = usePileSteps(example, run, state, update, { hand: HAND_STEP, play: PLAY_STEP });

    const rows: SampleRow[] = Array.from({ length: ROWS }, (_, i) => {
        const values = run.sampleOf(sample + i) ?? new Float64Array(0);
        return { number: sample + i + 1, values, average: mean(values) };
    });
    const current = rows[0];

    // One sample as the reader would have it: its values, x̄, and s, with at least two values.
    const lone = useMemo(() => {
        const values = run.sampleOf(sample, intervalSize) ?? new Float64Array(0);
        const summary = run.sampleStats(sample, 1);
        return { values, average: summary?.means[0] ?? 0, sd: summary?.sds[0] ?? 0 };
        // The run's sampling functions change with the values listed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stats, population, heights, intervalSize, sample]);
    const loneError = lone.sd / Math.sqrt(intervalSize);

    // The multiplier for a 95% interval: 1.96, or the t(n − 1) quantile that allows for estimating σ with s.
    const tMultiplier = useMemo(
        () =>
            stats
                ? stats.quantile_grid(DistKind.StudentT, Float64Array.of(intervalSize - 1), Float64Array.of(0.975))[0]
                : Z_95,
        [stats, intervalSize],
    );
    const multiplier = useT ? tMultiplier : Z_95;

    const ladder: Interval[] = useMemo(() => {
        const summary = run.sampleStats(batch * LADDER, LADDER);
        if (!summary) return [];
        const root = Math.sqrt(intervalSize);
        return Array.from(summary.means, (center, i) => ({ center, half: (multiplier * summary.sds[i]) / root }));
        // The run's sampling functions change with the values listed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stats, population, heights, intervalSize, batch, multiplier]);
    const ladderHits = moments
        ? ladder.filter(({ center, half }) => Math.abs(center - moments.mean) <= half).length
        : 0;

    const counters = useRef({ z: new RunningCoverage(), t: new RunningCoverage() });
    const counted = run.tStatistics.received;
    const coverage = useMemo(
        () => ({
            z: counters.current.z.of(run.tStatistics.values, counted, Z_95),
            t: counters.current.t.of(run.tStatistics.values, counted, tMultiplier),
        }),
        [run.tStatistics, counted, tMultiplier],
    );

    // z = (x̄ − μ)/(σ/√n) for the sample means shown, with their moments and quantiles.
    const standardizing = state.step === STANDARDIZE_STEP;
    const standardError = theory?.sd;
    const zCount = standardizing ? Math.min(run.shown, Z_CAP) : 0;
    const standardized = useMemo(() => {
        const values = new Float64Array(zCount);
        if (!standardError) return { values, sample: undefined, quantiles: new Float64Array(0) };
        let [sum, squares] = [0, 0];
        for (let i = 0; i < zCount; i++) {
            const z = run.simulation.values[i] / standardError;
            values[i] = z;
            sum += z;
            squares += z * z;
        }
        const average = zCount ? sum / zCount : 0;
        const sd = zCount > 1 ? Math.sqrt(Math.max(0, (squares - zCount * average * average) / (zCount - 1))) : 0;
        const sorted = Float64Array.from(values).sort();
        const points = Math.min(QQ_POINTS, zCount);
        const quantiles = Float64Array.from(
            { length: points },
            (_, i) => sorted[Math.floor(((i + 0.5) / points) * zCount)],
        );

        return { values, sample: zCount >= 3 ? { mean: average, sd, skewness: 0 } : undefined, quantiles };
    }, [run.simulation, zCount, standardError]);

    const normalQuantiles = useMemo(() => {
        const points = standardized.quantiles.length;
        if (!stats || points === 0) return new Float64Array(0);
        const ps = Float64Array.from({ length: points }, (_, i) => (i + 0.5) / points);
        return stats.quantile_grid(DistKind.Normal, Float64Array.of(0, 1), ps);
    }, [stats, standardized.quantiles.length]);

    const standardCurve = useMemo(() => {
        if (!stats) return undefined;
        const xs = Float64Array.from({ length: 181 }, (_, i) => Z_DOMAIN[0] + (i * (Z_DOMAIN[1] - Z_DOMAIN[0])) / 180);
        return { xs, density: stats.pdf_grid(DistKind.Normal, Float64Array.of(0, 1), xs), mean: 0, sd: 1 };
    }, [stats]);

    const zRun: PileRun = {
        simulation: { values: standardized.values, received: zCount, done: true },
        playback: run.playback,
        shown: zCount,
        axis: { domain: Z_DOMAIN },
        // No corner panel: this pile shares its row with the Q–Q plot, and its label carries the mean and SD.
        theory: undefined,
        curve: standardCurve,
        sample: standardized.sample,
        redrawKey: `${run.redrawKey}:z`,
    };
    const zExample: PileExample = {
        ...example,
        center: 0,
        digits: 2,
        format: (value, places) => value.toFixed(Math.min(places, 3)).replace('-', '−'),
        item: { one: 'standardized sample mean', many: 'standardized sample means' },
    };

    const description = `${run.shown.toLocaleString()} sample means stacked by value, with the normal curve that has mean μ and standard deviation σ/√n.`;
    const populationDescription = (of: Population, m: Shape | undefined) =>
        `The distribution of ${of.quantity.many} in the population.${m ? ` The mean is ${of.format(m.mean, of.digits)} and the standard deviation is ${of.format(m.sd, of.digits)}.` : ''}`;

    // The population over the pile of sample means, on one x axis.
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
                Means of samples of n = {size.toLocaleString()} {size === 1 ? member.one : member.many}
            </ChartLabel>
            <PileFigure {...pile} total={options.total} plain={options.plain} description={description} />
        </div>
    );

    const picker = <PopulationPicker state={state} update={update} />;
    const anotherSample = (
        <button type="button" className="btn btn-primary" onClick={() => setSample((index) => index + 1)}>
            Take another sample
        </button>
    );
    const sizeControl = (min: number, presets = SAMPLE_SIZE_PRESETS) => (
        <NumberControl
            label={SAMPLE_SIZE.label}
            value={Math.max(min, size)}
            min={min}
            max={SAMPLE_SIZE.max}
            log
            stepper
            presets={presets.filter((preset) => preset >= min)}
            onChange={(k) => update({ k })}
        />
    );

    const percent = (count: number) => (counted ? `${((100 * count) / counted).toFixed(1)}%` : '–');
    const intervals = (
        <div className="flex flex-col gap-3">
            <ChartLabel>
                95% intervals from {LADDER} samples of n = {intervalSize.toLocaleString()}: {multiplier.toFixed(3)} ×
                s/√n on each side of x̄
            </ChartLabel>
            {moments && theory && (
                <IntervalLadder
                    intervals={ladder}
                    mu={moments.mean}
                    span={(5 * moments.sd) / Math.sqrt(intervalSize)}
                    format={(value) => show(value)}
                    description={`${LADDER} confidence intervals, one per sample. ${ladderHits} contain the population's mean and ${ladder.length - ladderHits} do not.`}
                />
            )}
            <CoverageTable
                rows={[
                    {
                        label: `These ${LADDER} intervals`,
                        hits: `${ladderHits} of ${ladder.length}`,
                        share: ladder.length ? `${((100 * ladderHits) / ladder.length).toFixed(0)}%` : '–',
                        active: false,
                    },
                    {
                        label: `All samples, multiplier ${Z_95}`,
                        hits: `${coverage.z.toLocaleString()} of ${counted.toLocaleString()}`,
                        share: percent(coverage.z),
                        active: !useT,
                    },
                    {
                        label: `All samples, multiplier t = ${tMultiplier.toFixed(3)}`,
                        hits: `${coverage.t.toLocaleString()} of ${counted.toLocaleString()}`,
                        share: percent(coverage.t),
                        active: useT,
                    },
                ]}
            />
        </div>
    );
    const moreIntervals = (
        <button type="button" className="btn btn-primary" onClick={() => setBatch((index) => index + 1)}>
            Take {LADDER} more samples
        </button>
    );
    const multiplierControl = (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Multiplier">
            <span className="pr-1 text-sm font-semibold text-ink-2">Multiplier</span>
            {[
                { label: `${Z_95}`, t: false },
                { label: `t = ${tMultiplier.toFixed(3)}`, t: true },
            ].map((option) => (
                <button
                    key={option.label}
                    type="button"
                    className={chip(option.t === useT)}
                    aria-pressed={option.t === useT}
                    onClick={() => setUseT(option.t)}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );

    const steps: Step[] = [
        {
            label: 'The population',
            title: 'The population distribution does not have to be normal',
            slots: {
                populationCaption: <PopulationCaption id={drawn.id} edited={edited} />,
            },
            body: (
                <>
                    <p>
                        A population is the entire group a study aims to describe, such as every worker in the United
                        States. The chart below shows how one measurement, such as commute time, is distributed across
                        that group. The population mean is written {MU} and the population standard deviation (SD), a
                        measure of spread around the mean, is written {SIGMA}. Both appear under the chart with the
                        skewness. Skewness measures asymmetry. It is 0 for a symmetric distribution and positive when
                        the tail stretches farther to the right.
                    </p>
                    <PopulationCaption id={drawn.id} edited={edited} />
                    <p>
                        Click and drag on the chart to reshape the distribution. Any shape works, including spikes,
                        gaps, and a long tail. Click “Restore the data” below to return to the original data.
                    </p>
                </>
            ),
            sources: drawn.source ? [drawn.source] : [],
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
            title: "A sample's mean differs from the population's mean",
            slots: {
                sampleNumber: current.number,
                sampleMembers: members(size),
                sampleMean: show(current.average),
                populationMean: moments ? show(moments.mean) : '…',
            },
            body: (
                <p>
                    A sample is a subset drawn at random from the population. The number of values in the sample is the
                    sample size, written {N}. Their mean is the sample mean, written {XBAR}. Sample {current.number}{' '}
                    below has {members(size)}. Each dot represents one value. Its sample mean is {show(current.average)}{' '}
                    and the population mean {MU} is {moments ? show(moments.mean) : '…'}. This simulation draws each
                    value independently from the population's distribution, so one draw does not affect the next. Click
                    “Take another sample” below to see how {XBAR} varies across samples. Use “Sample size” below to
                    change {N}.
                </p>
            ),
            figure: (
                <PopulationChart
                    population={population}
                    heights={heights}
                    moments={moments}
                    sample={current}
                    description={`Sample ${current.number} of ${members(size)} against the population. The sample mean is ${show(current.average)}.`}
                />
            ),
            controls: (
                <div className="flex w-full flex-col gap-2.5">
                    <div>{anotherSample}</div>
                    {sizeControl(1, [...SAMPLE_SIZE_PRESETS, SAMPLE_SIZE.max])}
                </div>
            ),
        },
        {
            label: 'Several samples',
            title: 'The sample mean varies from sample to sample',
            slots: {
                sampleMembers: members(size),
                rowCount: ROWS,
            },
            body: (
                <p>
                    Each row below is a separate sample of {members(size)}. The dots show its values and the bar marks{' '}
                    {XBAR}. Each sample produces its own {XBAR}. The sample means vary less than individual values do
                    because high and low values within a sample tend to offset one another. Click “Take {ROWS} more
                    samples” below to see another set.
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
                <button type="button" className="btn btn-primary" onClick={() => setSample((index) => index + ROWS)}>
                    Take {ROWS} more samples
                </button>
            ),
        },
        {
            label: 'The mean as a sum',
            title: 'A sample mean is a sum of independent values divided by n',
            body: (
                <>
                    <p>
                        The values in a sample are written {tex('X_1, X_2, \\ldots, X_n')}. Each is an independent draw
                        from the same population. The sample mean sums them and divides by {N}. Dividing a sum by a
                        fixed number rescales the horizontal axis without changing the shape of the distribution. The
                        first topic,{' '}
                        <Link
                            href="/concepts/normal-distributions-in-nature"
                            className="text-series-1 underline underline-offset-2"
                        >
                            Why do normal distributions show up in nature?
                        </Link>
                        , shows that adding many independent random contributions produces a distribution close to
                        normal. Because the sample mean is a rescaled sum of independent draws, its distribution
                        approaches a normal distribution as {N} grows.
                    </p>
                    <p>
                        The sum also determines the mean and spread of {XBAR}. Adding {N} draws multiplies the expected
                        value by {N} and dividing by {N} returns the mean of {XBAR} to the population mean. Spread adds
                        in variance, which is the squared standard deviation. Adding {N} independent draws multiplies
                        the variance by {N}. Because variance is in squared units, dividing the sum by {N} divides its
                        variance by {tex('n^2')}, leaving the population variance divided by {N}. Taking the square root
                        to return to standard deviation gives {SE}.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <SumCard values={current.values} average={current.average} show={show} />
                    <PopulationChart
                        population={population}
                        heights={heights}
                        moments={moments}
                        sample={current}
                        height={200}
                        description={`Sample ${current.number} of ${members(size)} against the population. The sample mean is ${show(current.average)}.`}
                    />
                </div>
            ),
            controls: anotherSample,
        },
        {
            label: 'Add sample means',
            title: 'Add sample means to see their distribution',
            slots: {
                sampleMembers: members(size),
            },
            body: (
                <p>
                    Each dot below represents the mean {XBAR} of one entire sample of {members(size)}. Click “Add 1” or
                    “Add 5” below to add one or five sample means at a time. Then use the larger buttons to add more and
                    see how the sample means are distributed. The distribution of {XBAR} across all possible samples is
                    called the sampling distribution of the mean.
                </p>
            ),
            figure: stacked({ total: Math.max(HAND_SIZING, run.shown) }),
            controls: <HandControls {...pile} />,
        },
        {
            label: 'Watch sample means accumulate',
            title: `Watch the means of ${state.n.toLocaleString()} samples accumulate`,
            slots: {
                sampleCount: state.n.toLocaleString(),
            },
            body: (
                <p>
                    Click “Play” below to watch the sample means accumulate. Their distribution is centered on {MU}. It
                    is narrower than the population distribution and closer to a normal curve even when the population
                    is far from normal. A sample mean far from {MU} requires the values in a sample to fall unusually
                    high or unusually low together, which is rare. Use “Population” below to switch datasets or return
                    to step 1 to draw a custom distribution.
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
            title: 'Larger samples make the sample means vary less and follow a normal distribution more closely',
            body: (
                <>
                    <p>
                        With a sample size of 1, each sample mean is a single value. The sample means then follow the
                        population's own distribution. As the sample size increases the distribution of the sample means
                        narrows and its shape converges to a normal distribution. That convergence to a normal shape is
                        the central limit theorem. Use “Sample size” below to change the number of values in each
                        sample.
                    </p>
                    <p>
                        The SD of {XBAR} measures how far a typical sample mean is from {MU}. It equals {SE} and is
                        called the standard error of the mean.
                    </p>
                    <p>
                        The shape converges at a known rate. The skewness of {XBAR} is the population's skewness divided
                        by {tex('\\sqrt{n}')}. Excess kurtosis measures how often extreme values occur in the tails
                        compared with a normal distribution, which has an excess kurtosis of 0. The excess kurtosis of{' '}
                        {XBAR} is the population's excess kurtosis divided by {N}. Both approach 0 as {N} increases.
                        Skewness approaches 0 more slowly. Multiplying the sample size by 4 cuts skewness only in half.
                        The table under the chart compares these theoretical values with the simulated sample means.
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
            slots: {
                quadruplingExample: moments
                    ? `With this population the standard error is ${show(moments.sd / 2, 1)} at n = 4, ${show(moments.sd / 4, 1)} at n = 16, and ${show(moments.sd / 8, 1)} at n = 64.`
                    : '',
            },
            body: (
                <>
                    <p>
                        The standard error {SE} shrinks in proportion to the square root of the sample size. A sample
                        four times as large has half the standard error.{' '}
                        {moments &&
                            `With this population the standard error is ${show(moments.sd / 2, 1)} at n = 4, ${show(moments.sd / 4, 1)} at n = 16, and ${show(moments.sd / 8, 1)} at n = 64. `}{' '}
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
            label: 'Standardized means',
            title: 'Standardized sample means approach the same standard normal distribution for every population',
            slots: {
                zCap: Z_CAP.toLocaleString(),
            },
            body: (
                <>
                    <p>
                        The sampling distribution of {XBAR} has a different center and width for each population and
                        sample size. Standardizing puts every distribution on the same scale so they can be compared
                        directly. Subtracting {MU} from {XBAR} centers the distribution at 0 and dividing by the
                        standard error rescales its SD to 1. The result is the standardized mean {tex('z')}, which has
                        mean 0 and SD 1 for every population and every {N}.
                    </p>
                    <Tex className="text-[17px] text-ink">{String.raw`z = \dfrac{\bar{x} - \mu}{\sigma / \sqrt{n}}`}</Tex>
                    <p>
                        The first chart below shows the distribution of {tex('z')} with the standard normal
                        distribution, {tex('N(0, 1)')}. The second is a normal Q–Q plot. A quantile is the cutoff below
                        which a given share of values falls, such as the median at 50%. Each point pairs a quantile of{' '}
                        {tex('z')} with the matching quantile of {tex('N(0, 1)')}. Points on the diagonal line mean the
                        two distributions agree. With a small {N} and a skewed population the points bend away from the
                        line at the extreme low and high ends (the tails). As {N} increases the points move closer to
                        the line for every population. Use “Sample size” and “Population” below to compare. Both charts
                        use at most the first {Z_CAP.toLocaleString()} sample means.
                    </p>
                </>
            ),
            figure: (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
                    <div className="flex min-w-0 flex-col gap-1">
                        <ChartLabel>
                            z for samples of n = {size.toLocaleString()} {size === 1 ? member.one : member.many}
                            {standardized.sample &&
                                `: mean ${standardized.sample.mean.toFixed(2).replace('-', '−')}, SD ${standardized.sample.sd.toFixed(2)}`}
                        </ChartLabel>
                        <PileFigure
                            example={zExample}
                            run={zRun}
                            state={state}
                            total={Math.min(state.n, Z_CAP)}
                            description={`${zCount.toLocaleString()} standardized sample means stacked by value, with the standard normal curve.`}
                        />
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                        <ChartLabel>Normal Q–Q plot of z</ChartLabel>
                        <QQPlot
                            theoretical={normalQuantiles}
                            observed={standardized.quantiles}
                            description="A normal Q–Q plot of the standardized sample means against the standard normal distribution."
                        />
                    </div>
                </div>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <KControl {...pile} />
                    {picker}
                </div>
            ),
        },
        {
            label: 'One sample, μ unknown',
            title: 'One sample estimates both the mean and the standard error',
            slots: {
                sampleNumber: sample + 1,
                intervalMembers: members(intervalSize),
                loneMean: show(lone.average),
                loneSd: show(lone.sd),
                loneError: show(loneError, 1),
            },
            body: (
                <>
                    <p>
                        The steps so far used {MU} and {SIGMA}, which are known here because the full population is
                        visible. Real studies usually observe only one sample. The sample mean {XBAR} estimates {MU} and
                        the sample standard deviation {S} estimates {SIGMA}.
                    </p>
                    <Tex className="text-[17px] text-ink">
                        {String.raw`s = \sqrt{\dfrac{(X_1 - \bar{x})^2 + \cdots + (X_n - \bar{x})^2}{n - 1}}`}
                    </Tex>
                    <p>
                        Replacing {SIGMA} with {S} gives the estimated standard error {SE_HAT}. The population is hidden
                        below. Sample {sample + 1} of {members(intervalSize)} has a sample mean of {show(lone.average)}{' '}
                        and an {S} of {show(lone.sd)}. Its estimated standard error is {show(loneError, 1)}. The bar
                        marks {XBAR} plus and minus that amount. Click “Take another sample” below to see how the
                        estimates change. A sample needs at least 2 values to compute {S}.
                    </p>
                </>
            ),
            figure: (
                <PopulationChart
                    population={population}
                    heights={heights}
                    hidden
                    sample={lone}
                    interval={{
                        from: lone.average - loneError,
                        to: lone.average + loneError,
                        label: 'x̄ ± s/√n',
                    }}
                    description={`Sample ${sample + 1} of ${members(intervalSize)} with the population hidden. The sample mean is ${show(lone.average)} and its estimated standard error is ${show(loneError, 1)}.`}
                />
            ),
            controls: (
                <div className="flex w-full flex-col gap-2.5">
                    <div>{anotherSample}</div>
                    {sizeControl(2)}
                </div>
            ),
        },
        {
            label: 'Confidence intervals',
            title: 'For large samples about 95% of the intervals x̄ ± 1.96 s/√n contain μ',
            slots: {
                z95: Z_95,
                ladderCount: LADDER,
                sampleCount: state.n.toLocaleString(),
            },
            body: (
                <>
                    <p>
                        For a large enough {N} the sampling distribution of {XBAR} is close to normal with mean {MU} and
                        SD {SE}. In a normal distribution 95% of values fall within {Z_95} SDs of the mean. About 95% of
                        samples therefore have {XBAR} within {Z_95} standard errors of {MU}. Whenever {XBAR} lies within
                        that distance of {MU}, {MU} lies within that same distance of {XBAR}. The interval below extends
                        that distance on each side of {XBAR} using {SE_HAT}. It contains {MU} for about 95% of samples
                        as long as {S} is close to {SIGMA}.
                    </p>
                    <Tex className="text-[17px] text-ink">{String.raw`\bar{x} \pm 1.96 \, \dfrac{s}{\sqrt{n}}`}</Tex>
                    <p>
                        This is a 95% confidence interval. It uses only the sample. Each bar below represents the
                        interval from one sample. Its dot marks {XBAR}. A red bar is an interval that does not contain{' '}
                        {MU}. The 95% describes how often this procedure succeeds across repeated samples. Once a single
                        interval is computed, {MU} is either inside it or outside it. Click “Take {LADDER} more samples”
                        below for another set. The table counts the intervals from all {state.n.toLocaleString()}{' '}
                        samples. With a small {N} the share containing {MU} falls below 95%. It approaches 95% as {N}{' '}
                        increases. Use “Sample size” below to compare 10 with 100.
                    </p>
                </>
            ),
            figure: intervals,
            controls: (
                <div className="flex w-full flex-col gap-2.5">
                    <div>{moreIntervals}</div>
                    {sizeControl(2)}
                    <CountControl {...pile} />
                    {picker}
                </div>
            ),
        },
        {
            label: 'Small samples',
            title: 'Intervals from small samples of a skewed population contain μ less often than 95%',
            slots: {
                z95: Z_95,
                intervalSize: intervalSize.toLocaleString(),
                tMultiplier: tMultiplier.toFixed(3),
            },
            body: (
                <>
                    <p>
                        The interval relies on two approximations: that the sampling distribution of {XBAR} is close to
                        normal and that {S} is close to {SIGMA}. Both fail for a small sample from a skewed population.
                        Click “Household income, n = 5” below. With the multiplier {Z_95} the share of intervals
                        containing {MU} drops well below 95%.
                    </p>
                    <p>
                        A partial fix replaces {Z_95} with a larger multiplier from Student's t distribution with{' '}
                        {tex('n - 1')} degrees of freedom, a symmetric distribution with wider tails than the normal
                        distribution. For samples of {intervalSize.toLocaleString()} the multiplier is{' '}
                        {tMultiplier.toFixed(3)}. Widening the interval accounts for the extra uncertainty from
                        estimating {SIGMA} with {S}. It makes the share of intervals containing {MU} (the coverage)
                        exactly 95% when the population is normal. It does not account for skewness. Use “Multiplier”
                        below to compare the two. Increasing {N} with “Sample size” brings the coverage of both toward
                        95%.
                    </p>
                </>
            ),
            figure: intervals,
            controls: (
                <div className="flex w-full flex-col gap-2.5">
                    <div className="flex flex-wrap gap-2.5">
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => update({ population: 'income', heights: null, k: 5 })}
                        >
                            Household income, n = 5
                        </button>
                        {moreIntervals}
                    </div>
                    {multiplierControl}
                    {sizeControl(2)}
                    {picker}
                </div>
            ),
        },
        {
            label: 'Polls',
            title: "A poll's margin of error is half the width of a 95% confidence interval",
            slots: {
                z95: Z_95,
                pollSe: (100 * standardErrorOfShare(1000)).toFixed(1),
                pollMargin: marginOfError(1000),
            },
            body: (
                <>
                    <p>
                        A poll is a sample of respondents. Each response counts as 1 if it supports a candidate and 0 if
                        it does not. The candidate's share in the poll is the sample mean of those 0s and 1s. The margin
                        of sampling error measures how close a poll's result is expected to be to the share in the full
                        population. At the 95% confidence level about 95 of 100 polls run the same way fall within the
                        margin <Cite id="mercer2016" />.
                    </p>
                    <p>
                        The margin of error is the {Z_95} standard errors on each side of the sample mean in a 95%
                        confidence interval. When support is near 50% every 0 and 1 lies 0.5 from the mean. The answers
                        then have an SD close to 0.5. A poll of 1,000 people then has a standard error of 0.5 / √1,000,
                        or {(100 * standardErrorOfShare(1000)).toFixed(1)} percentage points. Its margin of error is{' '}
                        {marginOfError(1000)} percentage points. This calculation assumes a simple random sample.
                    </p>
                </>
            ),
            sources: ['mercer2016'],
            figure: <PollMargins />,
        },
    ];

    const dot =
        state.step >= POLLS_STEP
            ? undefined
            : state.step > INTERVAL_STEPS_FROM
              ? "bar = one sample's 95% interval"
              : state.step === STANDARDIZE_STEP
                ? 'dot = one standardized sample mean'
                : state.step >= HAND_STEP && state.step < STANDARDIZE_STEP
                  ? `dot = the mean of ${size.toLocaleString()} ${size === 1 ? valueOf.one : valueOf.many}`
                  : `dot = one ${valueOf.one}`;
    const facts: ContextFact[] = [
        { name: 'Population', value: `${population.label}${edited ? ' (edited)' : ''}` },
        { name: 'Unit', value: population.unit },
        {
            name: 'Sample size',
            value: `n = ${(state.step >= INTERVAL_STEPS_FROM ? intervalSize : size).toLocaleString()}`,
        },
        ...(dot ? [{ name: 'Mark', value: dot }] : []),
    ];

    return (
        <div style={WALKTHROUGH_OFFSETS}>
            <Walkthrough
                steps={steps}
                current={state.step}
                onChange={go}
                actions={actions}
                bar={<ContextBar facts={facts} />}
            />
        </div>
    );
}

// A scrolled-to heading stops below the context bar, so the step count and the
// Share button above it stay in view.
const WALKTHROUGH_OFFSETS = { '--walkthrough-scroll-top': '6rem' } as CSSProperties;

const chip = (active: boolean) =>
    `rounded-full border-2 px-3 py-0.5 text-sm font-semibold ${active ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3'}`;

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
            {edited && ' The chart below has been edited and no longer shows this population.'}
        </p>
    );
}

interface PickerProps {
    state: SamplingState;
    update: (change: Partial<SamplingState>) => void;
}

// Chooses the population: one of the real data sets, an abstract shape on the
// same axis, or the original data again after an edit. The population stays
// selected after an edit because its axis and unit still apply.
function PopulationPicker({ state, update }: PickerProps) {
    const { heights } = state;
    const edited = heights !== null;
    const bins = findPopulation(state.population).heights.length;
    const drawnAs = (shape: ShapeId) =>
        heights !== null && shapeHeights(shape, bins).every((height, bin) => height === heights[bin]);

    return (
        <div className="flex w-full flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Population">
                <span className="pr-1 text-sm font-semibold text-ink-2">Population</span>
                {DATA_POPULATIONS.map((option) => (
                    <button
                        key={option.id}
                        type="button"
                        className={chip(option.id === state.population)}
                        aria-pressed={option.id === state.population}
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
                        className={chip(drawnAs(shape.id))}
                        aria-pressed={drawnAs(shape.id)}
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

interface SumCardProps {
    values: ArrayLike<number>;
    average: number;
    show: (value: number, extra?: number) => string;
}

// The sample mean written out as a sum, and what the sum implies for its mean and spread.
function SumCard({ values, average, show }: SumCardProps) {
    const shown = Array.from({ length: Math.min(3, values.length) }, (_, i) => show(values[i]));
    const sum = shown.join(' + ') + (values.length > 3 ? ` + … + ${show(values[values.length - 1])}` : '');
    const lines = [
        String.raw`\bar{x} = \dfrac{X_1 + X_2 + \cdots + X_n}{n}`,
        String.raw`E[\bar{x}] = \dfrac{E[X_1] + \cdots + E[X_n]}{n} = \dfrac{n\mu}{n} = \mu`,
        String.raw`\operatorname{Var}(\bar{x}) = \dfrac{\operatorname{Var}(X_1) + \cdots + \operatorname{Var}(X_n)}{n^2} = \dfrac{n\sigma^2}{n^2} = \dfrac{\sigma^2}{n}`,
        String.raw`\operatorname{SD}(\bar{x}) = \sqrt{\dfrac{\sigma^2}{n}} = \dfrac{\sigma}{\sqrt{n}}`,
    ];

    return (
        <div className="flex flex-col gap-3 rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">
            {lines.map((line) => (
                <div key={line} className="overflow-x-auto overflow-y-hidden py-0.5">
                    <Tex className="text-[16px] text-ink">{line}</Tex>
                </div>
            ))}
            {values.length > 0 && (
                <p className="font-mono text-xs">
                    This sample: ({sum}) / {values.length.toLocaleString()} = {show(average)}
                </p>
            )}
        </div>
    );
}

interface CardProps {
    run: SamplingRun;
    size: number;
    show: (value: number, extra?: number) => string;
}

// The standard error with this population's numbers, and the expected moments
// of the sample mean against those of the simulated sample means.
function StandardErrorCard({ run, size, show }: CardProps) {
    const { populationMoments: moments, theory, sample } = run;
    if (!moments || !theory) return null;

    const number = (value: number) => value.toFixed(2).replace('-', '−');
    const rows: { label: string; formula: string; expected: string; shown: string }[] = [
        {
            label: 'Mean',
            formula: String.raw`\mu`,
            expected: show(theory.mean, 1),
            shown: sample ? show(sample.mean, 1) : '–',
        },
        {
            label: 'SD',
            formula: String.raw`\sigma/\sqrt{n}`,
            expected: show(theory.sd, 1),
            shown: sample ? show(sample.sd, 1) : '–',
        },
        {
            label: 'Skewness',
            formula: String.raw`\text{population's}/\sqrt{n}`,
            expected: number(theory.skewness),
            shown: sample ? number(sample.skewness) : '–',
        },
        {
            label: 'Excess kurtosis',
            formula: String.raw`\text{population's}/n`,
            expected: number(theory.kurtosis),
            shown: sample ? number(sample.kurtosis) : '–',
        },
    ];

    return (
        <div className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">
            <p>
                The population has σ = {show(moments.sd, 1)}, skewness {number(moments.skewness)}, and excess kurtosis{' '}
                {number(moments.kurtosis)}. With n = {size.toLocaleString()} the standard error is {show(moments.sd, 1)}{' '}
                / √{size.toLocaleString()} = {show(theory.sd, 1)}.
            </p>
            <div className="overflow-x-auto">
                <table className="mt-1 w-full font-mono text-xs tabular-nums">
                    <caption className="sr-only">
                        Expected mean, standard deviation, skewness, and excess kurtosis of the sample mean compared
                        with the simulated sample means
                    </caption>
                    <thead>
                        <tr className="text-left text-ink-3">
                            <th scope="col" className="py-0.5 font-normal">
                                sample mean
                            </th>
                            <th scope="col" className="hidden px-2 py-0.5 text-left font-normal sm:table-cell">
                                formula
                            </th>
                            <th scope="col" className="py-0.5 text-right font-normal">
                                expected
                            </th>
                            <th scope="col" className="py-0.5 pl-3 text-right font-normal">
                                simulated
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.label} className="border-t border-rule">
                                <th scope="row" className="py-0.5 text-left font-normal">
                                    {row.label}
                                </th>
                                <td className="hidden px-2 py-0.5 text-ink sm:table-cell">
                                    <Tex>{row.formula}</Tex>
                                </td>
                                <td className="py-0.5 text-right text-ink">{row.expected}</td>
                                <td className="py-0.5 pl-3 text-right text-ink">{row.shown}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

interface CoverageRow {
    label: string;
    hits: string;
    share: string;
    // The row for the multiplier the bars above are drawn with.
    active: boolean;
}

// How many intervals contain μ: among the bars shown, and among every sample under each multiplier.
function CoverageTable({ rows }: { rows: CoverageRow[] }) {
    return (
        <div className="overflow-x-auto">
            <table className="font-mono text-xs text-ink-2 tabular-nums">
                <caption className="sr-only">Intervals that contain the population's mean</caption>
                <thead>
                    <tr className="text-left text-ink-3">
                        <th scope="col" className="py-0.5 pr-4 font-normal" />
                        <th scope="col" className="py-0.5 pr-4 text-right font-normal">
                            contain μ
                        </th>
                        <th scope="col" className="py-0.5 text-right font-normal">
                            share
                        </th>
                    </tr>
                </thead>
                <tbody aria-live="off">
                    {rows.map((row) => (
                        <tr key={row.label} className={`border-t border-rule ${row.active ? 'text-ink' : ''}`}>
                            <th
                                scope="row"
                                className={`py-1 pr-4 text-left ${row.active ? 'font-semibold' : 'font-normal'}`}
                            >
                                {row.label}
                            </th>
                            <td className="py-1 pr-4 text-right">{row.hits}</td>
                            <td className={`py-1 text-right ${row.active ? 'font-semibold' : ''}`}>{row.share}</td>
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
