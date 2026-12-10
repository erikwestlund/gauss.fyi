import { Link } from '@inertiajs/react';
import { type ReactNode, useMemo } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { Histogram } from '@/components/viz/Histogram';
import {
    type ChartHandle,
    type ChartLine,
    type ChartPoints,
    type ChartSlice,
    type LegendItem,
    RegressionChart,
} from '@/components/viz/RegressionChart';
import {
    CHILDREN,
    DAUGHTERS,
    FAMILY_COUNT,
    FEMALE_FACTOR,
    MIDPARENT,
    SONS,
    meanOf,
    sdOf,
    sonsNear,
} from '@/lib/galton';
import {
    BAND,
    CHILDREN_Y_DOMAIN,
    DAUGHTER,
    FIT_LINES,
    FIT_SAMPLES,
    INTERCEPT,
    MAX_SLICES,
    type ModelParams,
    type RegressionState,
    SAMPLE_SIZE,
    SIGMA,
    SLICE_X,
    SLOPE,
    SONS_Y_DOMAIN,
    SPREAD_DOUBLING,
    STEP,
    type Slice,
    X_DOMAIN,
    inches,
    meanAt,
    nextSlice,
    sdAt,
    signed,
    withSlope,
} from '@/lib/regression';

import type { RegressionRun } from './useRegressionRun';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: RegressionState;
    update: (change: Partial<RegressionState>) => void;
    run: RegressionRun;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

const X_LABEL = 'Midparent height (in)';
const SONS_POINTS: ChartPoints = { x: SONS.midparent, y: SONS.height };
const CHILDREN_POINTS: ChartPoints = { x: CHILDREN.midparent, y: CHILDREN.height, group: CHILDREN.daughter };
// Where the handles sit, and where the three slices of the last step sit.
const LEVEL_HANDLE_X = 64.5;
const SLOPE_HANDLE_X = 74;
const ASSUMPTION_SLICES = [65.5, 69.5, 73.5];
const round = (value: number, step: number) => Number((Math.round(value / step) * step).toFixed(4));
const clamp = (value: number, range: { min: number; max: number }) => Math.min(range.max, Math.max(range.min, value));

// Linear regression, one idea per step: the sons of parents of one height,
// the conditional mean at every height, the normal distribution the model puts
// around a line, a second predictor, the linear predictor, a least squares
// fit, its variation between samples, residuals, and the equal-spread assumption.
export function RegressionWalkthrough({ state, update, run, actions }: Props) {
    const { groups, estimates, model, bell, sample, fit } = run;
    const { step, slices } = state;
    const edited = state.params !== null;

    const band = useMemo(() => bandOf(state.band), [state.band]);
    const bandMeans = useMemo(() => BAND_CENTERS.map(bandOf).filter((b) => b.count >= MIN_BAND), []);
    const bandSds = bandMeans.filter((b) => b.count >= 20).map((b) => b.sd);

    const setModel = (change: Partial<ModelParams>) => {
        if (!model) return;
        const next = { ...model, ...change };
        update({
            params: {
                intercept: clamp(next.intercept, INTERCEPT),
                slope: clamp(next.slope, SLOPE),
                daughter: clamp(next.daughter, DAUGHTER),
                sigma: clamp(next.sigma, SIGMA),
            },
        });
    };
    const setSlice = (index: number, change: Partial<Slice>) =>
        update({ slices: slices.map((slice, i) => (i === index ? { ...slice, ...change } : slice)) });
    const removeSlice = (index: number) => update({ slices: slices.filter((_, i) => i !== index) });

    const yAxis = {
        domain: groups ? CHILDREN_Y_DOMAIN : SONS_Y_DOMAIN,
        label: groups ? "Child's height (in)" : "Son's height (in)",
    };
    const xAxis = { domain: X_DOMAIN, label: X_LABEL };

    // The model's slices, one per chosen combination of predictors.
    const modelSlices = (of: ModelParams | undefined, options: { bars?: boolean } = {}): ChartSlice[] =>
        of
            ? slices.map((slice, i) => {
                  const daughter = groups && slice.daughter;
                  const mean = meanAt(of, slice.x, daughter);
                  const who = groups ? (daughter ? 'daughters' : 'sons') : 'sons';

                  return {
                      key: String(i),
                      x: slice.x,
                      mean,
                      sd: of.sigma,
                      tone: 'red',
                      caption: [`mean ${mean.toFixed(1)}`, `SD ${of.sigma.toFixed(1)}`],
                      name: `Midparent height of slice ${i + 1}, for ${who}`,
                      valueText: `Midparent height ${inches(slice.x)}. The ${who}' heights have a mean of ${inches(mean)} and an SD of ${inches(of.sigma)}.`,
                      bars: options.bars ? bandOf(slice.x).bars : undefined,
                  };
              })
            : [];

    const modelLines = (of: ModelParams, tone: ChartLine['tone'], dashed = false, name = 'model'): ChartLine[] => [
        { key: `${name}-sons`, intercept: of.intercept, slope: of.slope, tone, dashed },
        ...(groups
            ? [{ key: `${name}-daughters`, intercept: of.intercept + of.daughter, slope: of.slope, tone, dashed }]
            : []),
    ];

    // The least squares line for sons alone, whatever the reader has set since.
    const sonsLine = estimates && { ...estimates.sons, daughter: estimates.children.daughter };

    const handles: ChartHandle[] = model
        ? [
              {
                  key: 'level',
                  x: LEVEL_HANDLE_X,
                  y: meanAt(model, LEVEL_HANDLE_X, false),
                  name: `Height of the sons' line at a midparent height of ${inches(LEVEL_HANDLE_X)}`,
                  valueText: `${inches(meanAt(model, LEVEL_HANDLE_X, false))}. The intercept is ${signed(model.intercept, 2)}.`,
                  step: 0.1,
                  onMove: (y) => setModel({ intercept: round(y - model.slope * LEVEL_HANDLE_X, 0.01) }),
              },
              {
                  key: 'slope',
                  x: SLOPE_HANDLE_X,
                  y: meanAt(model, SLOPE_HANDLE_X, false),
                  name: 'Slope of the line',
                  valueText: `The slope is ${model.slope.toFixed(2)}.`,
                  step: 0.01 * (SLOPE_HANDLE_X - MIDPARENT.mean),
                  onMove: (y) => {
                      const level = meanAt(model, MIDPARENT.mean, false);
                      const slope = round(clamp((y - level) / (SLOPE_HANDLE_X - MIDPARENT.mean), SLOPE), 0.01);
                      setModel(withSlope(model, slope));
                  },
              },
              ...(groups
                  ? [
                        {
                            key: 'daughter',
                            x: LEVEL_HANDLE_X,
                            y: meanAt(model, LEVEL_HANDLE_X, true),
                            name: "Height of the daughters' line",
                            valueText: daughtersLineText(model),
                            step: 0.1,
                            onMove: (y: number) =>
                                setModel({ daughter: round(y - meanAt(model, LEVEL_HANDLE_X, false), 0.1) }),
                        },
                    ]
                  : []),
          ]
        : [];

    const simulated = state.source === 'simulated';
    const shownPoints = simulated ? sample : groups ? CHILDREN_POINTS : SONS_POINTS;
    const pointsLegend: LegendItem[] = groups
        ? [
              { label: simulated ? 'simulated son' : 'son', tone: 'series-1', mark: 'dot' },
              { label: simulated ? 'simulated daughter' : 'daughter', tone: 'series-2', mark: 'dot' },
          ]
        : [{ label: simulated ? 'simulated son' : 'son', tone: 'series-1', mark: 'dot' }];
    const sliceLegend: LegendItem = { label: "model's normal distribution", tone: 'red', mark: 'curve' };
    const lineLegend: LegendItem = { label: 'conditional mean', tone: 'ink', mark: 'line' };

    const moveSlice = (key: string, x: number) => setSlice(Number(key), { x });
    const sliceButtons = (
        <>
            <button
                type="button"
                className="btn btn-primary"
                onClick={() => update({ slices: [...slices, nextSlice(slices, groups)] })}
                disabled={slices.length >= MAX_SLICES}
            >
                Add a slice
            </button>
            <button
                type="button"
                className="btn"
                onClick={() => removeSlice(slices.length - 1)}
                disabled={slices.length === 0}
            >
                Remove a slice
            </button>
        </>
    );
    const restore = (
        <button type="button" className="btn" onClick={() => update({ params: null })} disabled={!edited}>
            Restore the estimates
        </button>
    );
    const sourcePicker = (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Points">
            <span className="pr-1 text-sm font-semibold text-ink-2">Points</span>
            {(
                [
                    ['simulated', 'Simulated'],
                    ['data', "Galton's records"],
                ] as const
            ).map(([source, label]) => (
                <Chip key={source} active={state.source === source} onClick={() => update({ source })}>
                    {label}
                </Chip>
            ))}
            {simulated && (
                <button type="button" className="btn ml-2" onClick={() => update({ sample: state.sample + 1 })}>
                    Draw new points
                </button>
            )}
        </div>
    );
    const modelControls = model && (
        <div className="flex w-full flex-col gap-2">
            <NumberControl
                label={SLOPE.label}
                value={model.slope}
                min={SLOPE.min}
                max={SLOPE.max}
                step={SLOPE.step}
                format={(value) => value.toFixed(2)}
                onChange={(slope) => setModel(withSlope(model, slope))}
            />
            <NumberControl
                label={INTERCEPT.label}
                value={model.intercept}
                min={INTERCEPT.min}
                max={INTERCEPT.max}
                step={INTERCEPT.step}
                format={(value) => signed(value, 1)}
                onChange={(intercept) => setModel({ intercept })}
            />
            {groups && (
                <NumberControl
                    label={DAUGHTER.label}
                    value={model.daughter}
                    min={DAUGHTER.min}
                    max={DAUGHTER.max}
                    step={DAUGHTER.step}
                    format={(value) => signed(value, 1)}
                    onChange={(daughter) => setModel({ daughter })}
                />
            )}
            <NumberControl
                label={SIGMA.label}
                value={model.sigma}
                min={SIGMA.min}
                max={SIGMA.max}
                step={SIGMA.step}
                format={(value) => value.toFixed(1)}
                onChange={(sigma) => setModel({ sigma })}
            />
            <div className="flex flex-wrap items-center gap-2.5">
                {sliceButtons}
                {restore}
            </div>
            {sourcePicker}
        </div>
    );
    const sampleControls = (
        <div className="flex w-full flex-col gap-2">
            <NumberControl
                label={SAMPLE_SIZE.label}
                value={state.n}
                min={SAMPLE_SIZE.min}
                max={SAMPLE_SIZE.max}
                log
                presets={SAMPLE_SIZE.presets}
                onChange={(n) => update({ n })}
            />
            <div>
                <button type="button" className="btn btn-primary" onClick={() => update({ sample: state.sample + 1 })}>
                    Take another sample
                </button>
            </div>
        </div>
    );

    const loading = (
        <div className="h-[440px] animate-pulse rounded-2xl bg-paper-2" aria-label="Loading the simulation" />
    );
    const modelText = model
        ? `The line has an intercept of ${signed(model.intercept, 2)} and a slope of ${model.slope.toFixed(3)}. The SD around it is ${inches(model.sigma, 2)}.`
        : '';

    // The linear predictor of each point and slice, for the step that puts it on the horizontal axis.
    const eta = useMemo(() => {
        if (!model || !shownPoints || step !== STEP.predictor) return undefined;
        const count = shownPoints.x.length;
        const values = Float64Array.from({ length: count }, (_, i) =>
            meanAt(model, shownPoints.x[i], shownPoints.group?.[i] ?? 0),
        );
        const corners = [0, 1].flatMap((daughter) => X_DOMAIN.map((x) => meanAt(model, x, daughter)));

        const low = Math.floor(Math.min(...corners));
        // A slope of 0 with no difference for daughters gives every child one η. The axis keeps a width.
        const high = Math.max(low + 2, Math.ceil(Math.max(...corners)));

        return {
            points: { x: values, y: shownPoints.y, group: shownPoints.group },
            domain: [low, high] as [number, number],
        };
    }, [model, shownPoints, step]);

    const residuals = useMemo(() => {
        if (!sample || !fit) return undefined;

        return Float64Array.from(sample.y, (y, i) => y - meanAt(fit, sample.x[i], sample.group[i]));
    }, [sample, fit]);

    const slopeValues = useMemo(() => {
        const { values, received } = run.slopes;
        const center = model?.slope ?? 0;

        return Float64Array.from({ length: received }, (_, i) => values[i] + center);
    }, [run.slopes, model?.slope]);

    const steps: Step[] = [
        {
            label: 'One midparent height',
            title: 'Sons of parents of one height have a range of heights',
            body: (
                <>
                    <p>
                        In 1886 Francis Galton published a study of the adult heights of parents and their children in{' '}
                        {FAMILY_COUNT} families <Cite id="galton1886" />. His notebook lists 963 children. This page
                        uses the {CHILDREN.height.length} children whose height is recorded as a number. There are{' '}
                        {SONS.height.length} sons and {DAUGHTERS.height.length} daughters{' '}
                        <Cite id="histDataGaltonFamilies" />. Heights are in inches as Galton recorded them. One inch is
                        2.54 cm.
                    </p>
                    <p>
                        Galton described each pair of parents by one number called the midparent height. It is the
                        average of the father's height and {FEMALE_FACTOR} times the mother's height{' '}
                        <Cite id="galton1886" />.
                    </p>
                    <p>
                        Each dot below represents one son. The shaded band contains the {band.count} sons whose
                        midparent height is within half an inch of {inches(state.band)}.{' '}
                        {band.count > 1 &&
                            `Their heights range from ${inches(band.min)} to ${inches(band.max)}. The mean is ${inches(band.mean)} and the standard deviation (SD) is ${inches(band.sd)}. `}
                        The bars beside the band show the number of those sons at each inch of height. Use “Midparent
                        height” below to see the sons at another midparent height.
                    </p>
                </>
            ),
            sources: ['galton1886', 'histDataGaltonFamilies', 'hanleyGalton'],
            controls: <BandControl state={state} update={update} />,
            figure: (
                <RegressionChart
                    x={xAxis}
                    y={yAxis}
                    points={SONS_POINTS}
                    faded
                    band={{ from: state.band - BAND.half, to: state.band + BAND.half }}
                    slices={[bandBars(state.band, band)]}
                    bell={bell}
                    legend={[
                        { label: 'son', tone: 'series-1', mark: 'dot' },
                        { label: 'sons in the band by height', tone: 'ink-3', mark: 'line' },
                    ]}
                    description={`Sons' heights against midparent height for ${SONS.height.length} sons. ${band.count} sons have a midparent height within half an inch of ${inches(state.band)}. ${band.count > 1 ? `Their mean height is ${inches(band.mean)} and the SD is ${inches(band.sd)}.` : ''}`}
                />
            ),
        },
        {
            label: 'Every midparent height',
            title: "Each midparent height has its own distribution of sons' heights",
            body: (
                <>
                    <p>
                        The distribution of sons' heights at one midparent height is called a conditional distribution.
                        Its mean is called a conditional mean.
                    </p>
                    <p>
                        Each gold dot below marks the mean height of the sons in a band one inch wide. These conditional
                        means increase with midparent height and lie close to a straight line. The spread changes little
                        from band to band. Bands with at least 20 sons have an SD between {inches(Math.min(...bandSds))}{' '}
                        and {inches(Math.max(...bandSds))}. Use “Midparent height” below to compare the bars at
                        different midparent heights.
                    </p>
                </>
            ),
            controls: <BandControl state={state} update={update} />,
            figure: (
                <RegressionChart
                    x={xAxis}
                    y={yAxis}
                    points={SONS_POINTS}
                    faded
                    band={{ from: state.band - BAND.half, to: state.band + BAND.half }}
                    means={bandMeans.map((b) => ({ x: b.center, y: b.mean }))}
                    slices={[bandBars(state.band, band)]}
                    bell={bell}
                    legend={[
                        { label: 'son', tone: 'series-1', mark: 'dot' },
                        { label: 'mean height of the sons in a band', tone: 'gold', mark: 'dot' },
                    ]}
                    description={`Sons' heights against midparent height with the mean height of the sons in each one-inch band. ${bandMeans.map((b) => `The mean at ${b.center} in is ${inches(b.mean)}.`).join(' ')}`}
                />
            ),
        },
        {
            label: 'The model',
            title: 'The model puts a normal distribution around a line',
            body: (
                <>
                    <p>
                        Linear regression describes every conditional distribution with three numbers. The conditional
                        mean at a midparent height <Tex>x</Tex> is <Tex>{String.raw`\beta_0 + \beta_1 x`}</Tex>. This is
                        a straight line with intercept <Tex>{String.raw`\beta_0`}</Tex> and slope{' '}
                        <Tex>{String.raw`\beta_1`}</Tex>. Sons' heights at every <Tex>x</Tex> follow a normal
                        distribution with that mean and the same standard deviation <Tex>{String.raw`\sigma`}</Tex>.
                    </p>
                    <p>
                        The line below is the least squares line. It is the line with the smallest sum of squared
                        vertical distances from the points. {estimates && modelTextOf(estimates.sons)}
                    </p>
                    <p>
                        Each curve drawn sideways is the model's normal distribution at one midparent height. This page
                        calls it a slice. The bars behind a slice show the heights of the sons in Galton's records whose
                        midparent height is within half an inch of the slice. Drag a slice along the line to move it.
                        Focus a slice and press the left and right arrow keys to move it with the keyboard. Click “Add a
                        slice” below to see the distribution of heights at another midparent height.
                    </p>
                    <p>
                        The slope is less than 1. Galton found that a child's height differs from the average by about
                        two-thirds as much as the midparent height does. He called this the law of regression{' '}
                        <Cite id="galton1886" />.
                    </p>
                </>
            ),
            sources: ['galton1886'],
            controls: sliceButtons,
            figure: estimates ? (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={xAxis}
                        y={yAxis}
                        points={SONS_POINTS}
                        lines={sonsLine && modelLines(sonsLine, 'ink')}
                        slices={modelSlices(sonsLine, { bars: true })}
                        bell={bell}
                        sliceRange={SLICE_X}
                        onSliceMove={moveSlice}
                        onSliceRemove={(key) => removeSlice(Number(key))}
                        legend={[
                            { label: 'son', tone: 'series-1', mark: 'dot' },
                            lineLegend,
                            sliceLegend,
                            { label: 'sons within half an inch', tone: 'ink-3', mark: 'line' },
                        ]}
                        description={`Sons' heights against midparent height with the least squares line. ${sonsLine ? modelTextOf(sonsLine) : ''} ${slices.length} sideways normal curves show the model's distribution at chosen midparent heights.`}
                    />
                    {sonsLine && <ModelCard model={sonsLine} groups={false} edited={false} />}
                </div>
            ) : (
                loading
            ),
        },
        {
            label: 'Change the model',
            title: 'The intercept, slope, and SD set every normal distribution',
            body: (
                <>
                    <p>
                        The points below are simulated from the model. Each midparent height is drawn from a normal
                        distribution with the mean ({inches(MIDPARENT.mean)}) and SD ({inches(MIDPARENT.sd)}) of
                        Galton's records. Each son's height is then drawn from the model's normal distribution at that
                        midparent height.
                    </p>
                    <p>
                        Drag the square handles on the line or use the controls below. “Slope” rotates the line about
                        the mean midparent height. This also changes the intercept. “Intercept” moves the whole line up
                        or down. The intercept is the line's height at a midparent height of 0. That point is far to the
                        left of the chart. “SD” widens or narrows every slice. The slices and the points change together
                        because the three numbers define the distribution at every midparent height. Click “Restore the
                        estimates” below to return to the least squares estimates.
                    </p>
                </>
            ),
            controls: modelControls,
            figure: model ? (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={xAxis}
                        y={yAxis}
                        points={shownPoints}
                        lines={modelLines(model, 'ink')}
                        slices={modelSlices(model)}
                        bell={bell}
                        sliceRange={SLICE_X}
                        onSliceMove={moveSlice}
                        onSliceRemove={(key) => removeSlice(Number(key))}
                        handles={handles}
                        legend={[...pointsLegend, lineLegend, sliceLegend]}
                        description={`${simulated ? 'Simulated sons' : "Galton's sons"} against midparent height with the model's line. ${modelText}`}
                    />
                    <ModelCard model={model} groups={false} edited={edited} />
                </div>
            ) : (
                loading
            ),
        },
        {
            label: 'A second predictor',
            title: 'A second predictor shifts the conditional mean',
            body: (
                <>
                    <p>
                        A predictor is a quantity that the conditional mean depends on. Midparent height is one
                        predictor. The child's sex is a second. Here <Tex>x_1</Tex> is midparent height and{' '}
                        <Tex>x_2</Tex> is sex. A daughter has <Tex>x_2 = 1</Tex> and a son has <Tex>x_2 = 0</Tex>. The
                        conditional mean is then <Tex>{String.raw`\beta_0 + \beta_1 x_1 + \beta_2 x_2`}</Tex>. A sum of
                        predictors that are each multiplied by a number is called a linear combination.
                    </p>
                    {estimates && (
                        <p>
                            The least squares estimates for all {CHILDREN.height.length} children in Galton's records
                            are <Tex>{String.raw`\beta_0 = ${signed(estimates.children.intercept, 2)}`}</Tex>,{' '}
                            <Tex>{String.raw`\beta_1 = ${estimates.children.slope.toFixed(3)}`}</Tex>,{' '}
                            <Tex>{String.raw`\beta_2 = ${signed(estimates.children.daughter, 2)}`}</Tex>, and{' '}
                            <Tex>{String.raw`\sigma = ${estimates.children.sigma.toFixed(2)}`}</Tex>. Daughters are on
                            average {inches(Math.abs(estimates.children.daughter))} shorter than sons of parents with
                            the same midparent height. The model gives both groups the same slope. Their lines are
                            parallel.
                        </p>
                    )}
                    <p>
                        Every combination of the two predictors has its own normal distribution. Each row under “Slices”
                        below sets one combination and shows its conditional mean. The handles and controls change the
                        model.
                    </p>
                </>
            ),
            sources: ['histDataGaltonFamilies'],
            controls: modelControls,
            figure: model ? (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={xAxis}
                        y={yAxis}
                        points={shownPoints}
                        lines={modelLines(model, 'ink')}
                        slices={modelSlices(model)}
                        bell={bell}
                        sliceRange={SLICE_X}
                        onSliceMove={moveSlice}
                        onSliceRemove={(key) => removeSlice(Number(key))}
                        handles={handles}
                        legend={[...pointsLegend, lineLegend, sliceLegend]}
                        description={`${simulated ? 'Simulated children' : "Galton's children"} against midparent height with one line for sons and a parallel line for daughters. ${modelText} ${daughtersLineText(model)}`}
                    />
                    <ModelCard model={model} groups edited={edited} />
                    <SliceEditor model={model} slices={slices} setSlice={setSlice} removeSlice={removeSlice} />
                </div>
            ) : (
                loading
            ),
        },
        {
            label: 'The linear predictor',
            title: 'Every combination of predictors has one value of the linear predictor',
            body: (
                <>
                    <p>
                        The linear predictor <Tex>{String.raw`\eta`}</Tex> is the value of the linear combination{' '}
                        <Tex>{String.raw`\beta_0 + \beta_1 x_1 + \beta_2 x_2`}</Tex> for one child. It is that child's
                        conditional mean.
                    </p>
                    <p>
                        The chart below has the linear predictor on the horizontal axis. The conditional means of sons
                        and daughters are now on a single line where the height equals <Tex>{String.raw`\eta`}</Tex>.
                        Combinations of predictors with the same <Tex>{String.raw`\eta`}</Tex> have the same normal
                        distribution.{' '}
                        {model &&
                            model.slope > 0.05 &&
                            model.daughter < 0 &&
                            `With these numbers a daughter has the same linear predictor as a son whose midparent height is ${inches(-model.daughter / model.slope)} lower. `}
                        Each row under “Slices” below sets one combination and shows its linear predictor.
                    </p>
                </>
            ),
            controls: sourcePicker,
            figure:
                model && eta ? (
                    <div className="flex flex-col gap-4">
                        <RegressionChart
                            x={{ domain: eta.domain, label: 'Linear predictor η (in)' }}
                            y={yAxis}
                            points={eta.points}
                            lines={[{ key: 'identity', intercept: 0, slope: 1, tone: 'ink' }]}
                            slices={slices.map((slice, i) => {
                                const mean = meanAt(model, slice.x, slice.daughter);
                                const who = slice.daughter ? 'daughter' : 'son';

                                return {
                                    key: String(i),
                                    x: mean,
                                    mean,
                                    sd: model.sigma,
                                    tone: 'red',
                                    caption: [`${who}, ${slice.x.toFixed(1)}`, `η ${mean.toFixed(1)}`],
                                    name: `Slice ${i + 1}`,
                                    valueText: `A ${who} with a midparent height of ${inches(slice.x)} has a linear predictor of ${inches(mean)}.`,
                                };
                            })}
                            bell={bell}
                            legend={[
                                ...pointsLegend,
                                { label: 'height equals η', tone: 'ink', mark: 'line' },
                                sliceLegend,
                            ]}
                            description={`Children's heights against the linear predictor. The conditional means of sons and daughters are on the line where the height equals the linear predictor. The SD around the line is ${inches(model.sigma)}.`}
                        />
                        <SliceEditor model={model} slices={slices} setSlice={setSlice} removeSlice={removeSlice} />
                    </div>
                ) : (
                    loading
                ),
        },
        {
            label: 'Fit a line',
            title: 'Least squares estimates the model from a sample',
            body: (
                <>
                    <p>
                        A study has one sample and the true line is unknown. Least squares estimates the line from the
                        sample. The true line is known in this simulation. The true line and the estimate can be
                        compared directly.
                    </p>
                    <p>
                        The {state.n.toLocaleString()} points below are one sample simulated from the model. Every
                        second child in the sample is a daughter. The solid lines are the true conditional means. The
                        dashed lines are the least squares fit to this sample. The table lists the true values beside
                        the estimates. Click “Take another sample” below to see a different sample and its fit. Use
                        “Sample size” below to see the fit to a smaller or larger sample.
                    </p>
                </>
            ),
            controls: sampleControls,
            figure:
                model && sample ? (
                    <div className="flex flex-col gap-4">
                        <RegressionChart
                            x={xAxis}
                            y={yAxis}
                            points={sample}
                            lines={[...modelLines(model, 'ink'), ...(fit ? modelLines(fit, 'red', true, 'fit') : [])]}
                            legend={[
                                ...SIMULATED_LEGEND,
                                { label: 'true conditional mean', tone: 'ink', mark: 'line' },
                                { label: 'least squares fit', tone: 'red', mark: 'dashed' },
                            ]}
                            description={`A simulated sample of ${state.n} children with the true lines and the least squares lines.${fit ? ` The fitted slope is ${fit.slope.toFixed(3)} and the true slope is ${model.slope.toFixed(3)}.` : ''}`}
                        />
                        {fit && <EstimateTable model={model} fit={fit} sample={state.sample + 1} />}
                    </div>
                ) : (
                    loading
                ),
        },
        {
            label: 'Sampling variation',
            title: 'The estimates vary from sample to sample',
            body: (
                <>
                    <p>
                        Each thin line below is the least squares line for sons from a different simulated sample of{' '}
                        {state.n.toLocaleString()} children. The chart shows the lines of the first {FIT_LINES} samples.
                        The histogram under the chart shows the slope estimates from {FIT_SAMPLES.toLocaleString()}{' '}
                        samples. The estimates are centered on the true slope.
                    </p>
                    <p>
                        The SD of the slope estimates is called the standard error of the slope. It is close to{' '}
                        <Tex>{String.raw`\sigma / (s_x \sqrt{n})`}</Tex>. Here <Tex>s_x</Tex> is the SD of midparent
                        height and <Tex>n</Tex> is the sample size. It decreases in proportion to{' '}
                        <Tex>{String.raw`1/\sqrt{n}`}</Tex>. The{' '}
                        <Link
                            href="/concepts/sampling-distributions/averages#sample-size"
                            className="text-series-1 underline underline-offset-2"
                        >
                            standard error of a mean
                        </Link>{' '}
                        decreases at the same rate. Use “Sample size” below to compare small and large samples.
                    </p>
                </>
            ),
            controls: (
                <NumberControl
                    label={SAMPLE_SIZE.label}
                    value={state.n}
                    min={SAMPLE_SIZE.min}
                    max={SAMPLE_SIZE.max}
                    log
                    presets={SAMPLE_SIZE.presets}
                    onChange={(n) => update({ n })}
                />
            ),
            figure:
                model && run.slopeSd !== undefined ? (
                    <div className="flex flex-col gap-4">
                        <RegressionChart
                            x={xAxis}
                            y={{ domain: SONS_Y_DOMAIN, label: "Son's height (in)" }}
                            faintLines={run.fitLines}
                            lines={[{ key: 'true', intercept: model.intercept, slope: model.slope, tone: 'ink' }]}
                            legend={[
                                { label: 'true conditional mean for sons', tone: 'ink', mark: 'line' },
                                { label: 'least squares fit to one sample', tone: 'series-2', mark: 'line' },
                            ]}
                            height={300}
                            description={`The true line for sons with ${FIT_LINES} least squares lines. Each line is fitted to a different sample of ${state.n} children.`}
                        />
                        <Histogram
                            values={slopeValues}
                            count={slopeValues.length}
                            domain={[model.slope - 4.5 * run.slopeSd, model.slope + 4.5 * run.slopeSd]}
                            bins={36}
                            curve={{ mean: model.slope, sd: run.slopeSd }}
                            bell={bell}
                            marker={{ value: model.slope, label: `true slope ${model.slope.toFixed(3)}` }}
                            label="Slope estimate"
                            format={(tick) => tick.toFixed(2)}
                            description={`Slope estimates from ${slopeValues.length.toLocaleString()} samples of ${state.n} children. The normal curve has a mean of ${model.slope.toFixed(3)} and an SD of ${run.slopeSd.toFixed(3)}.`}
                        />
                        <StandardErrorCard
                            model={model}
                            n={state.n}
                            expected={run.slopeSd}
                            observed={slopeValues.length > 1 ? sdOf(slopeValues) : undefined}
                            samples={slopeValues.length}
                        />
                    </div>
                ) : (
                    loading
                ),
        },
        {
            label: 'Residuals',
            title: 'Residuals are close to normal with standard deviation σ',
            body: (
                <>
                    <p>
                        A residual is the vertical distance from a point to the fitted line. It is the child's height
                        minus the fitted conditional mean. Each vertical segment below is one residual. The histogram
                        under the chart shows all {state.n.toLocaleString()} of them.
                    </p>
                    <p>
                        The model assumes each height follows a normal distribution around the true line with standard
                        deviation <Tex>{String.raw`\sigma`}</Tex>. The fitted line is close to the true line in a large
                        sample. The residuals then follow a distribution close to a normal distribution with a mean of 0
                        and an SD of <Tex>{String.raw`\sigma`}</Tex>. The SD of the residuals is the estimate of{' '}
                        <Tex>{String.raw`\sigma`}</Tex>.{' '}
                        {model &&
                            fit &&
                            `The estimate in this sample is ${inches(fit.sigma, 2)}. The true value is ${inches(model.sigma, 2)}.`}
                    </p>
                </>
            ),
            controls: sampleControls,
            figure:
                model && sample && fit && residuals ? (
                    <div className="flex flex-col gap-4">
                        <RegressionChart
                            x={xAxis}
                            y={yAxis}
                            points={sample}
                            lines={modelLines(fit, 'red', true, 'fit')}
                            residualFrom={(x, group) => meanAt(fit, x, group)}
                            legend={[
                                ...SIMULATED_LEGEND,
                                { label: 'least squares fit', tone: 'red', mark: 'dashed' },
                                { label: 'residual', tone: 'ink-3', mark: 'line' },
                            ]}
                            height={340}
                            description={`A simulated sample of ${state.n} children with the least squares lines and each point's residual drawn as a vertical segment.`}
                        />
                        <Histogram
                            values={residuals}
                            count={residuals.length}
                            domain={[-4 * model.sigma, 4 * model.sigma]}
                            bins={32}
                            curve={{ mean: 0, sd: model.sigma }}
                            bell={bell}
                            label="Residual (in)"
                            format={(tick) => signed(tick, 0)}
                            description={`A histogram of the ${state.n} residuals. The normal curve has a mean of 0 and an SD of ${inches(model.sigma, 2)}. The SD of the residuals is ${inches(fit.sigma, 2)}.`}
                        />
                    </div>
                ) : (
                    loading
                ),
        },
        {
            label: 'Assumptions',
            title: 'The model assumes the same spread at every midparent height',
            body: (
                <>
                    <p>
                        The model uses one <Tex>{String.raw`\sigma`}</Tex> for every slice. The {CHILDREN.height.length}{' '}
                        points below are one simulated sample. Click “Grows with midparent height” below to simulate
                        data that do not meet this assumption. The SD of a child's height then doubles with every{' '}
                        {SPREAD_DOUBLING} in of midparent height. A spread that changes with a predictor is called
                        heteroscedasticity.
                    </p>
                    <p>
                        The solid slices show the fitted model. The fitted model uses one SD. The dashed slices show the
                        distributions the data are simulated from. With a growing spread the fitted slices are too wide
                        at low midparent heights and too narrow at high ones. The fitted line still estimates the
                        conditional mean.
                    </p>
                    <p>
                        The model makes three more assumptions. The conditional mean is a straight line. The
                        distribution around it is normal. Each observation is independent of the others. This simulation
                        draws every child independently. Galton's {CHILDREN.height.length} children are from{' '}
                        {FAMILY_COUNT} families. Many are siblings <Cite id="histDataGaltonFamilies" />.
                    </p>
                </>
            ),
            sources: ['histDataGaltonFamilies'],
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Spread">
                        <span className="pr-1 text-sm font-semibold text-ink-2">Spread</span>
                        <Chip active={!state.spread} onClick={() => update({ spread: false })}>
                            Same at every midparent height
                        </Chip>
                        <Chip active={state.spread} onClick={() => update({ spread: true })}>
                            Grows with midparent height
                        </Chip>
                    </div>
                    <div>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => update({ sample: state.sample + 1 })}
                        >
                            Take another sample
                        </button>
                    </div>
                </div>
            ),
            figure:
                model && sample && fit ? (
                    <RegressionChart
                        x={xAxis}
                        y={yAxis}
                        points={sample}
                        lines={modelLines(fit, 'red', true, 'fit')}
                        slices={ASSUMPTION_SLICES.flatMap((x) => {
                            const fitted = meanAt(fit, x, false);
                            const trueSd = sdAt(model, x, state.spread);

                            return [
                                {
                                    key: `true-${x}`,
                                    x,
                                    mean: meanAt(model, x, false),
                                    sd: trueSd,
                                    tone: 'ink' as const,
                                    dashed: true,
                                    name: `Simulated distribution of sons' heights at ${inches(x)}`,
                                    valueText: `SD ${inches(trueSd)}`,
                                },
                                {
                                    key: `fit-${x}`,
                                    x,
                                    mean: fitted,
                                    sd: fit.sigma,
                                    tone: 'red' as const,
                                    caption: [`fitted SD ${fit.sigma.toFixed(1)}`, `simulated SD ${trueSd.toFixed(1)}`],
                                    name: `Fitted distribution of sons' heights at ${inches(x)}`,
                                    valueText: `SD ${inches(fit.sigma)}`,
                                },
                            ];
                        })}
                        bell={bell}
                        legend={[
                            ...SIMULATED_LEGEND,
                            { label: 'least squares fit', tone: 'red', mark: 'dashed' },
                            { label: "fitted model's normal distribution", tone: 'red', mark: 'curve' },
                            { label: 'distribution the data are simulated from', tone: 'ink', mark: 'dashed' },
                        ]}
                        description={`A simulated sample of ${sample.x.length} children whose spread ${state.spread ? 'grows with midparent height' : 'is the same at every midparent height'}. The fitted model has an SD of ${inches(fit.sigma)} at midparent heights of ${ASSUMPTION_SLICES.map((x) => inches(x)).join(', ')}. The data are simulated with SDs of ${ASSUMPTION_SLICES.map((x) => inches(sdAt(model, x, state.spread))).join(', ')}.`}
                    />
                ) : (
                    loading
                ),
        },
    ];

    return <Walkthrough steps={steps} current={step} onChange={(next) => update({ step: next })} actions={actions} />;
}

const SIMULATED_LEGEND: LegendItem[] = [
    { label: 'simulated son', tone: 'series-1', mark: 'dot' },
    { label: 'simulated daughter', tone: 'series-2', mark: 'dot' },
];

// Bands of sons one inch wide, centered on whole inches of midparent height.
const BAND_CENTERS = [65, 66, 67, 68, 69, 70, 71, 72, 73];
// A band's mean is marked when it has at least this many sons.
const MIN_BAND = 5;

interface BandStats {
    center: number;
    count: number;
    mean: number;
    sd: number;
    min: number;
    max: number;
    // Sons at each inch of height, as a share of the band per inch.
    bars: { from: number; to: number; density: number }[];
}

// The sons whose midparent height is within half an inch of `center`.
function bandOf(center: number): BandStats {
    const heights = sonsNear(center, BAND.half);
    const counts = new Map<number, number>();
    for (const height of heights) counts.set(Math.floor(height), (counts.get(Math.floor(height)) ?? 0) + 1);

    return {
        center,
        count: heights.length,
        mean: meanOf(heights),
        sd: sdOf(heights),
        min: Math.min(...heights),
        max: Math.max(...heights),
        bars: [...counts].map(([from, count]) => ({ from, to: from + 1, density: count / heights.length })),
    };
}

// The band's sons counted by height, drawn at the band's right edge.
function bandBars(center: number, band: BandStats): ChartSlice {
    return {
        key: 'band',
        x: center + BAND.half,
        mean: band.count ? band.mean : 0,
        sd: band.count > 1 ? band.sd : 1,
        tone: 'ink-3',
        bars: band.bars,
        barsOnly: true,
        name: 'Sons in the band',
        valueText: `${band.count} sons`,
    };
}

function modelTextOf(model: ModelParams): string {
    return `The line for Galton's sons has an intercept of ${signed(model.intercept, 2)} and a slope of ${model.slope.toFixed(3)}. The SD of the sons' heights around the line is ${inches(model.sigma, 2)}.`;
}

function daughtersLineText(model: ModelParams): string {
    return `The daughters' line is ${inches(Math.abs(model.daughter))} ${model.daughter < 0 ? 'below' : 'above'} the sons' line.`;
}

function BandControl({ state, update }: Pick<Props, 'state' | 'update'>) {
    return (
        <NumberControl
            label={BAND.label}
            value={state.band}
            min={BAND.min}
            max={BAND.max}
            step={BAND.step}
            format={(value) => inches(value)}
            onChange={(band) => update({ band })}
        />
    );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={`rounded-full border-2 px-3 py-0.5 text-sm font-semibold ${active ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3'}`}
        >
            {children}
        </button>
    );
}

// The model as a formula with its current numbers.
function ModelCard({ model, groups, edited }: { model: ModelParams; groups: boolean; edited: boolean }) {
    const shift = `${model.daughter < 0 ? '-' : '+'} ${Math.abs(model.daughter).toFixed(2)}\\,x_2`;
    const mean = groups
        ? `${model.intercept.toFixed(2)} + ${model.slope.toFixed(3)}\\,x_1 ${shift}`
        : `${model.intercept.toFixed(2)} + ${model.slope.toFixed(3)}\\,x`;
    const given = groups ? 'x_1, x_2' : 'x';

    return (
        <div className="flex flex-col gap-2 overflow-x-auto rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">
            <Tex className="text-[17px] leading-relaxed text-ink">
                {String.raw`\text{height} \mid ${given} \;\sim\; N\!\left(${mean},\ ${model.sigma.toFixed(2)}^2\right)`}
            </Tex>
            <p>
                {groups
                    ? 'A child’s height follows a normal distribution with this mean and SD at midparent height x₁ and sex x₂.'
                    : 'A son’s height follows a normal distribution with this mean and SD at midparent height x.'}{' '}
                {edited
                    ? 'These numbers have been changed from the least squares estimates.'
                    : "These numbers are the least squares estimates from Galton's records."}
            </p>
        </div>
    );
}

interface SliceEditorProps {
    model: ModelParams;
    slices: Slice[];
    setSlice: (index: number, change: Partial<Slice>) => void;
    removeSlice: (index: number) => void;
}

// One row per slice: its two predictor values and the linear combination they give.
function SliceEditor({ model, slices, setSlice, removeSlice }: SliceEditorProps) {
    if (slices.length === 0) return null;

    return (
        <div className="flex flex-col gap-2">
            <h3 className="font-mono text-[11px] font-bold tracking-wide text-ink uppercase">Slices</h3>
            <ol className="flex flex-col gap-2">
                {slices.map((slice, i) => {
                    const mean = meanAt(model, slice.x, slice.daughter);
                    const shift = `${model.daughter < 0 ? '-' : '+'} ${Math.abs(model.daughter).toFixed(2)} \\times ${slice.daughter ? 1 : 0}`;

                    return (
                        <li key={i} className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <NumberControl
                                    label={`Midparent height of slice ${i + 1}`}
                                    value={slice.x}
                                    min={SLICE_X.min}
                                    max={SLICE_X.max}
                                    step={SLICE_X.step}
                                    format={(value) => inches(value)}
                                    onChange={(x) => setSlice(i, { x: round(x, SLICE_X.step) })}
                                />
                                <div className="flex gap-1.5" role="group" aria-label={`Sex of slice ${i + 1}`}>
                                    <Chip active={!slice.daughter} onClick={() => setSlice(i, { daughter: false })}>
                                        Son
                                    </Chip>
                                    <Chip active={slice.daughter} onClick={() => setSlice(i, { daughter: true })}>
                                        Daughter
                                    </Chip>
                                </div>
                                <button type="button" className="btn ml-auto" onClick={() => removeSlice(i)}>
                                    Remove
                                </button>
                            </div>
                            <div className="overflow-x-auto text-[15px] text-ink">
                                <Tex>
                                    {String.raw`\eta = ${model.intercept.toFixed(2)} + ${model.slope.toFixed(3)} \times ${slice.x.toFixed(1)} ${shift} = ${mean.toFixed(1)}`}
                                </Tex>
                            </div>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

// True values beside the least squares estimates from one sample.
function EstimateTable({ model, fit, sample }: { model: ModelParams; fit: ModelParams; sample: number }) {
    const rows: [string, string, number, number, number][] = [
        ['Intercept', String.raw`\beta_0`, model.intercept, fit.intercept, 2],
        ['Slope', String.raw`\beta_1`, model.slope, fit.slope, 3],
        [DAUGHTER.label, String.raw`\beta_2`, model.daughter, fit.daughter, 2],
        ['SD', String.raw`\sigma`, model.sigma, fit.sigma, 2],
    ];
    const cell = 'px-3 py-1.5 text-right font-mono tabular-nums';

    return (
        <div className="overflow-x-auto rounded-2xl bg-paper-2 px-4 py-3">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">
                    True values and least squares estimates for sample {sample}
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th className="py-1.5 pr-3 text-left font-semibold" />
                        <th className="px-3 py-1.5 text-right font-semibold">True value</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Estimate</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, symbol, truth, estimate, places]) => (
                        <tr key={label} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {label} <Tex>{symbol}</Tex>
                            </th>
                            <td className={cell}>{signed(truth, places)}</td>
                            <td className={`${cell} text-ink`}>{signed(estimate, places)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

interface StandardErrorProps {
    model: ModelParams;
    n: number;
    expected: number;
    observed: number | undefined;
    samples: number;
}

// The standard error of the slope with this model's numbers, against the SD of the estimates shown.
function StandardErrorCard({ model, n, expected, observed, samples }: StandardErrorProps) {
    const approximate = model.sigma / (MIDPARENT.sd * Math.sqrt(n));

    return (
        <div className="flex flex-col gap-2 overflow-x-auto rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">
            <Tex className="text-[17px] leading-relaxed text-ink">
                {String.raw`\text{standard error of the slope} \approx \frac{\sigma}{s_x \sqrt{n}} = \frac{${model.sigma.toFixed(2)}}{${MIDPARENT.sd.toFixed(2)} \times \sqrt{${n}}} = ${approximate.toFixed(3)}`}
            </Tex>
            <p>
                The approximation improves as the sample size increases. The exact value is {expected.toFixed(3)} when
                midparent heights are drawn from a normal distribution.{' '}
                {observed !== undefined &&
                    `The SD of the ${samples.toLocaleString()} slope estimates shown is ${observed.toFixed(3)}.`}
            </p>
        </div>
    );
}
