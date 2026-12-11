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
import { ADULTS, ADULT_AGE, MEN, PEOPLE_COUNT, WEIGHT, WOMEN, adultsNear, meanOf, sdOf } from '@/lib/howell';
import {
    BAND,
    FIT_LINES,
    FIT_SAMPLES,
    INTERCEPT,
    MAN,
    MAX_SLICES,
    type ModelParams,
    type RegressionState,
    SAMPLE_SIZE,
    SIGMA,
    SLICE_X,
    SLOPE,
    SPREAD_DOUBLING,
    STEP,
    type Slice,
    X_DOMAIN,
    Y_DOMAIN,
    cm,
    kg,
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
}

const X_AXIS = { domain: X_DOMAIN, label: 'Weight (kg)' };
const Y_AXIS = { domain: Y_DOMAIN, label: 'Height (cm)' };
const ADULT_POINTS: ChartPoints = { x: ADULTS.weight, y: ADULTS.height };
const GROUPED_POINTS: ChartPoints = { x: ADULTS.weight, y: ADULTS.height, group: ADULTS.man };
// Where the handles sit, and where the three slices of the last step sit.
const LEVEL_HANDLE_X = 35;
const SLOPE_HANDLE_X = 58;
const ASSUMPTION_SLICES = [36, 45, 54];
// Pixels per unit of density: a normal curve with an SD of 5 cm peaks 80px from its line.
const DENSITY_UNIT = 1000;
const round = (value: number, step: number) => Number((Math.round(value / step) * step).toFixed(4));
const clamp = (value: number, range: { min: number; max: number }) => Math.min(range.max, Math.max(range.min, value));

// Linear regression, one idea per step: the adults of one weight, the
// conditional mean at every weight, the normal distribution the model puts
// around a line, a second predictor, the linear predictor, a least squares
// fit, its variation between samples, residuals, and the equal-spread assumption.
export function RegressionWalkthrough({ state, update, run }: Props) {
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
                man: clamp(next.man, MAN),
                sigma: clamp(next.sigma, SIGMA),
            },
        });
    };
    const setSlice = (index: number, change: Partial<Slice>) =>
        update({ slices: slices.map((slice, i) => (i === index ? { ...slice, ...change } : slice)) });
    const removeSlice = (index: number) => update({ slices: slices.filter((_, i) => i !== index) });

    // The model's slices, one per chosen combination of predictors.
    const modelSlices = (of: ModelParams | undefined, options: { bars?: boolean } = {}): ChartSlice[] =>
        of
            ? slices.map((slice, i) => {
                  const man = groups && slice.man;
                  const mean = meanAt(of, slice.x, man);
                  const who = groups ? (man ? 'men' : 'women') : 'adults';

                  return {
                      key: String(i),
                      x: slice.x,
                      mean,
                      sd: of.sigma,
                      tone: 'red',
                      caption: [`mean ${mean.toFixed(1)}`, `SD ${of.sigma.toFixed(1)}`],
                      name: `Weight of slice ${i + 1} for ${who}`,
                      valueText: `Weight ${kg(slice.x)}. The heights of ${who} have a mean of ${cm(mean)} and an SD of ${cm(of.sigma)}.`,
                      bars: options.bars ? bandOf(slice.x).bars : undefined,
                  };
              })
            : [];

    const modelLines = (of: ModelParams, tone: ChartLine['tone'], dashed = false, name = 'model'): ChartLine[] => [
        { key: `${name}-women`, intercept: of.intercept, slope: of.slope, tone, dashed },
        ...(groups ? [{ key: `${name}-men`, intercept: of.intercept + of.man, slope: of.slope, tone, dashed }] : []),
    ];

    // The least squares line on weight alone, whatever the reader has set since.
    const dataLine = estimates && { ...estimates.weight, man: estimates.both.man };
    const lineName = groups ? "women's line" : 'line';

    const handles: ChartHandle[] = model
        ? [
              {
                  key: 'level',
                  x: LEVEL_HANDLE_X,
                  y: meanAt(model, LEVEL_HANDLE_X, false),
                  name: `Height of the ${lineName} at a weight of ${kg(LEVEL_HANDLE_X, 0)}`,
                  valueText: `${cm(meanAt(model, LEVEL_HANDLE_X, false))}. The intercept is ${signed(model.intercept, 1)}.`,
                  step: 0.2,
                  onMove: (y) => setModel({ intercept: round(y - model.slope * LEVEL_HANDLE_X, 0.01) }),
              },
              {
                  key: 'slope',
                  x: SLOPE_HANDLE_X,
                  y: meanAt(model, SLOPE_HANDLE_X, false),
                  name: 'Slope of the line',
                  valueText: `The slope is ${model.slope.toFixed(2)}.`,
                  step: 0.01 * (SLOPE_HANDLE_X - WEIGHT.mean),
                  onMove: (y) => {
                      const level = meanAt(model, WEIGHT.mean, false);
                      const slope = round(clamp((y - level) / (SLOPE_HANDLE_X - WEIGHT.mean), SLOPE), 0.01);
                      setModel(withSlope(model, slope));
                  },
              },
              ...(groups
                  ? [
                        {
                            key: 'man',
                            x: LEVEL_HANDLE_X,
                            y: meanAt(model, LEVEL_HANDLE_X, true),
                            name: "Height of the men's line",
                            valueText: mensLineText(model),
                            step: 0.2,
                            onMove: (y: number) =>
                                setModel({ man: round(y - meanAt(model, LEVEL_HANDLE_X, false), 0.1) }),
                        },
                    ]
                  : []),
          ]
        : [];

    const simulated = state.source === 'simulated';
    const shownPoints = simulated ? sample : groups ? GROUPED_POINTS : ADULT_POINTS;
    const pointsLegend: LegendItem[] = groups
        ? [
              { label: simulated ? 'simulated woman' : 'woman', tone: 'series-1', mark: 'dot' },
              { label: simulated ? 'simulated man' : 'man', tone: 'series-2', mark: 'dot' },
          ]
        : [{ label: simulated ? 'simulated adult' : 'adult', tone: 'series-1', mark: 'dot' }];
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
                    ['data', "Howell's records"],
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
                    label={MAN.label}
                    value={model.man}
                    min={MAN.min}
                    max={MAN.max}
                    step={MAN.step}
                    format={(value) => signed(value, 1)}
                    onChange={(man) => setModel({ man })}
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
        ? `The ${lineName} has an intercept of ${signed(model.intercept, 2)} and a slope of ${model.slope.toFixed(3)}. The SD around it is ${cm(model.sigma, 2)}.`
        : '';

    // The linear predictor of each point and slice, for the step that puts it on the horizontal axis.
    const eta = useMemo(() => {
        if (!model || !shownPoints || step !== STEP.predictor) return undefined;
        const count = shownPoints.x.length;
        const values = Float64Array.from({ length: count }, (_, i) =>
            meanAt(model, shownPoints.x[i], shownPoints.group?.[i] ?? 0),
        );
        const corners = [0, 1].flatMap((man) => X_DOMAIN.map((x) => meanAt(model, x, man)));
        const low = Math.floor(Math.min(...corners));
        // A slope of 0 with no difference for men gives every adult one η. The axis keeps a width.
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

    const pickBand = (x: number) => update({ band: clamp(round(x, BAND.step), BAND) });
    const bandSlice = bandBars(state.band, band, run.bandDensity);
    const bandLegend: LegendItem[] = [
        { label: 'adults in the band by height', tone: 'ink-3', mark: 'line' },
        ...(run.bandDensity
            ? [{ label: 'kernel density estimate', tone: 'series-3', mark: 'curve' } satisfies LegendItem]
            : []),
    ];

    const steps: Step[] = [
        {
            label: 'One weight',
            title: 'Adults of one weight have a range of heights',
            slots: {
                peopleCount: PEOPLE_COUNT,
                adultCount: ADULTS.height.length,
                adultAge: ADULT_AGE,
                womenCount: WOMEN.height.length,
                menCount: MEN.height.length,
                bandCount: band.count,
                bandHalf: kg(BAND.half),
                bandCenter: kg(state.band, 0),
                bandStats:
                    band.count > 1
                        ? `Their heights range from ${cm(band.min)} to ${cm(band.max)}. The mean is ${cm(band.mean)} and the standard deviation (SD) is ${cm(band.sd)}.`
                        : '',
                bandBin: BAND.bin,
            },
            body: (
                <>
                    <p>
                        These data come from Nancy Howell's demographic records of the !Kung San people of the Kalahari{' '}
                        <Cite id="howell1979" />. The records include {PEOPLE_COUNT} people. We use the{' '}
                        {ADULTS.height.length} adults aged {ADULT_AGE} or older ({WOMEN.height.length} women and{' '}
                        {MEN.height.length} men). Heights are in centimeters (cm) and weights are in kilograms (kg).
                        Richard McElreath uses these same records to introduce linear regression in his Statistical
                        Rethinking lectures <Cite id="mcelreath2026Geocentric" />.
                    </p>
                    <p>
                        Each dot below is one adult. The shaded band includes the {band.count} adults whose weight is
                        within {kg(BAND.half)} of {kg(state.band, 0)}.{' '}
                        {band.count > 1 &&
                            `Their heights range from ${cm(band.min)} to ${cm(band.max)}. The mean is ${cm(band.mean)} and the standard deviation (SD) is ${cm(band.sd)}. `}{' '}
                        The bars beside the band group those heights into {BAND.bin} cm bins. The curve over them is a
                        kernel density estimate (a smooth estimate of the distribution built from the sample). Click or
                        drag on the chart to slide the band to another weight. “Weight” below sets the same value.
                    </p>
                </>
            ),
            sources: ['howell1979', 'rethinkingHowell1', 'mcelreath2026Geocentric'],
            controls: <BandControl state={state} update={update} />,
            figure: (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={X_AXIS}
                        y={Y_AXIS}
                        points={ADULT_POINTS}
                        faded
                        band={{ from: state.band - BAND.half, to: state.band + BAND.half }}
                        onPick={pickBand}
                        slices={[bandSlice]}
                        bell={bell}
                        densityUnit={DENSITY_UNIT}
                        legend={[{ label: 'adult', tone: 'series-1', mark: 'dot' }, ...bandLegend]}
                        description={`Height against weight for ${ADULTS.height.length} adults. ${band.count} adults have a weight within ${kg(BAND.half)} of ${kg(state.band, 0)}. ${band.count > 1 ? `Their mean height is ${cm(band.mean)} and the SD is ${cm(band.sd)}.` : ''}`}
                    />
                    <BandTable center={state.band} band={band} />
                </div>
            ),
        },
        {
            label: 'Every weight',
            title: 'Each weight has its own distribution of heights',
            slots: {
                bandWidth: 2 * BAND.half,
                minBandSd: cm(Math.min(...bandSds)),
                maxBandSd: cm(Math.max(...bandSds)),
            },
            body: (
                <>
                    <p>
                        Holding weight constant at a single value gives a conditional distribution (the distribution of
                        heights at that weight). Its average is the conditional mean.
                    </p>
                    <p>
                        Each gold dot below marks the mean height of the adults in a band {2 * BAND.half} kg wide. The
                        conditional means lie close to a straight line as weight increases. The spread stays steady from
                        band to band. Bands with at least 20 adults have an SD between {cm(Math.min(...bandSds))} and{' '}
                        {cm(Math.max(...bandSds))}. Click or drag on the chart or use “Weight” below to compare the bars
                        and the kernel density estimate at different weights.
                    </p>
                </>
            ),
            controls: <BandControl state={state} update={update} />,
            figure: (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={X_AXIS}
                        y={Y_AXIS}
                        points={ADULT_POINTS}
                        faded
                        band={{ from: state.band - BAND.half, to: state.band + BAND.half }}
                        onPick={pickBand}
                        means={bandMeans.map((b) => ({ x: b.center, y: b.mean }))}
                        slices={[bandSlice]}
                        bell={bell}
                        densityUnit={DENSITY_UNIT}
                        legend={[
                            { label: 'adult', tone: 'series-1', mark: 'dot' },
                            { label: 'mean height of the adults in a band', tone: 'gold', mark: 'dot' },
                            ...bandLegend,
                        ]}
                        description={`Height against weight with the mean height of the adults in each band ${2 * BAND.half} kg wide. ${bandMeans.map((b) => `The mean at ${kg(b.center, 0)} is ${cm(b.mean)}.`).join(' ')}`}
                    />
                    <BandTable center={state.band} band={band} />
                </div>
            ),
        },
        {
            label: 'The model',
            title: 'The model puts a normal distribution around a line',
            slots: {
                weightModelText: estimates ? modelTextOf(estimates.weight) : '',
                bandHalf: kg(BAND.half),
            },
            body: (
                <>
                    <p>
                        Linear regression summarizes every conditional distribution with three numbers. The conditional
                        mean at a weight <Tex>x</Tex> is <Tex>{String.raw`\beta_0 + \beta_1 x`}</Tex>. That formula is a
                        straight line with intercept <Tex>{String.raw`\beta_0`}</Tex> (the value at weight 0) and slope{' '}
                        <Tex>{String.raw`\beta_1`}</Tex>. Heights at every <Tex>x</Tex> follow a normal distribution
                        centered on that line with the same standard deviation <Tex>{String.raw`\sigma`}</Tex>.
                    </p>
                    <p>
                        The line below is the least squares line. Least squares chooses the intercept and slope that
                        minimize the sum of squared vertical distances between the observed points and the line.{' '}
                        {estimates && modelTextOf(estimates.weight)} The slope is the difference in mean height between
                        adults whose weights differ by 1 kg.
                    </p>
                    <p>
                        Each sideways curve is the model's normal distribution at one weight. We call each sideways
                        curve a slice. The bars behind a slice show the heights of the adults in Howell's records whose
                        weight is within {kg(BAND.half)} of the slice. Drag a slice along the line to move it. Focus a
                        slice and press the left or right arrow key to move it with the keyboard. Click “Add a slice”
                        below to inspect the distribution of heights at another weight.
                    </p>
                </>
            ),
            controls: sliceButtons,
            figure: estimates ? (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={X_AXIS}
                        y={Y_AXIS}
                        points={ADULT_POINTS}
                        lines={dataLine && modelLines(dataLine, 'ink')}
                        slices={modelSlices(dataLine, { bars: true })}
                        bell={bell}
                        densityUnit={DENSITY_UNIT}
                        sliceRange={SLICE_X}
                        onSliceMove={moveSlice}
                        onSliceRemove={(key) => removeSlice(Number(key))}
                        legend={[
                            { label: 'adult', tone: 'series-1', mark: 'dot' },
                            lineLegend,
                            sliceLegend,
                            { label: `adults within ${kg(BAND.half)}`, tone: 'ink-3', mark: 'line' },
                        ]}
                        description={`Height against weight with the least squares line. ${dataLine ? modelTextOf(dataLine) : ''} ${slices.length} sideways normal curves show the model's distribution at chosen weights.`}
                    />
                    {dataLine && <ModelCard model={dataLine} groups={false} edited={false} />}
                </div>
            ) : (
                loading
            ),
        },
        {
            label: 'Change the model',
            title: 'The intercept, slope, and SD set every normal distribution',
            slots: {
                weightMean: kg(WEIGHT.mean),
                weightSd: kg(WEIGHT.sd),
            },
            body: (
                <>
                    <p>
                        The points below are simulated from the model. Each weight is drawn from a normal distribution
                        with the mean ({kg(WEIGHT.mean)}) and SD ({kg(WEIGHT.sd)}) of the adults' weights in Howell's
                        records. Each height is then drawn from the model's normal distribution at that weight.
                    </p>
                    <p>
                        Drag the square handles on the line or use the controls below. “Slope” rotates the line around
                        the mean weight and shifts the intercept. “Intercept” moves the whole line up or down. The
                        intercept is the line's height at a weight of 0 kg. Small changes in slope shift the intercept
                        substantially because that point lies far to the left of the chart. “SD” widens or narrows every
                        slice. The slices and the points change together because those three numbers define the
                        distribution at every weight. Click “Restore the estimates” below to return to the least squares
                        estimates.
                    </p>
                </>
            ),
            controls: modelControls,
            figure: model ? (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={X_AXIS}
                        y={Y_AXIS}
                        points={shownPoints}
                        lines={modelLines(model, 'ink')}
                        slices={modelSlices(model)}
                        bell={bell}
                        densityUnit={DENSITY_UNIT}
                        sliceRange={SLICE_X}
                        onSliceMove={moveSlice}
                        onSliceRemove={(key) => removeSlice(Number(key))}
                        handles={handles}
                        legend={[...pointsLegend, lineLegend, sliceLegend]}
                        description={`Height against weight for ${simulated ? 'simulated adults' : "the adults in Howell's records"} with the model's line. ${modelText}`}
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
            slots: {
                bothEstimatesSummary: estimates ? (
                    <>
                        <p>
                            The least squares estimates with both predictors are{' '}
                            <Tex>{String.raw`\beta_0 = ${signed(estimates.both.intercept, 2)}`}</Tex>,{' '}
                            <Tex>{String.raw`\beta_1 = ${estimates.both.slope.toFixed(3)}`}</Tex>,{' '}
                            <Tex>{String.raw`\beta_2 = ${signed(estimates.both.man, 2)}`}</Tex>, and{' '}
                            <Tex>{String.raw`\sigma = ${estimates.both.sigma.toFixed(2)}`}</Tex>. Men are on average{' '}
                            {cm(Math.abs(estimates.both.man))} {estimates.both.man < 0 ? 'shorter' : 'taller'} than
                            women of the same weight. The model gives both groups the same slope. Their lines are
                            parallel.
                        </p>
                        <p>
                            With weight alone the slope was larger at {estimates.weight.slope.toFixed(3)}. In these
                            records men are on average both heavier and taller than women. Men have a mean weight of{' '}
                            {kg(meanOf(MEN.weight))} and a mean height of {cm(meanOf(MEN.height))}. Women have a mean
                            weight of {kg(meanOf(WOMEN.weight))} and a mean height of {cm(meanOf(WOMEN.height))}. When
                            weight is the only predictor its slope absorbs part of that height difference between men
                            and women.
                        </p>
                    </>
                ) : null,
            },
            body: (
                <>
                    <p>
                        A predictor (or independent variable) is a variable used to explain the conditional mean. Weight
                        is one predictor and sex is a second. Here <Tex>x_1</Tex> is weight and <Tex>x_2</Tex> is an
                        indicator for sex. That indicator is 1 for a man and 0 for a woman. The conditional mean is then{' '}
                        <Tex>{String.raw`\beta_0 + \beta_1 x_1 + \beta_2 x_2`}</Tex>. Setting the sex indicator to 0 for
                        women drops that term for them and adds it only for men. A sum of terms in which each predictor
                        is multiplied by a coefficient is called a linear combination.
                    </p>
                    {estimates && (
                        <>
                            <p>
                                The least squares estimates with both predictors are{' '}
                                <Tex>{String.raw`\beta_0 = ${signed(estimates.both.intercept, 2)}`}</Tex>,{' '}
                                <Tex>{String.raw`\beta_1 = ${estimates.both.slope.toFixed(3)}`}</Tex>,{' '}
                                <Tex>{String.raw`\beta_2 = ${signed(estimates.both.man, 2)}`}</Tex>, and{' '}
                                <Tex>{String.raw`\sigma = ${estimates.both.sigma.toFixed(2)}`}</Tex>. Men are on average{' '}
                                {cm(Math.abs(estimates.both.man))} {estimates.both.man < 0 ? 'shorter' : 'taller'} than
                                women of the same weight. The model gives both groups the same slope. Their lines are
                                parallel.
                            </p>
                            <p>
                                With weight alone the slope was larger at {estimates.weight.slope.toFixed(3)}. In these
                                records men are on average both heavier and taller than women. Men have a mean weight of{' '}
                                {kg(meanOf(MEN.weight))} and a mean height of {cm(meanOf(MEN.height))}. Women have a
                                mean weight of {kg(meanOf(WOMEN.weight))} and a mean height of{' '}
                                {cm(meanOf(WOMEN.height))}. When weight is the only predictor its slope absorbs part of
                                that height difference between men and women.
                            </p>
                        </>
                    )}
                    <p>
                        Every combination of the two predictors has its own normal distribution. Each row under “Slices”
                        below sets one combination and shows its conditional mean.
                    </p>
                </>
            ),
            sources: ['rethinkingHowell1'],
            controls: modelControls,
            figure: model ? (
                <div className="flex flex-col gap-4">
                    <RegressionChart
                        x={X_AXIS}
                        y={Y_AXIS}
                        points={shownPoints}
                        lines={modelLines(model, 'ink')}
                        slices={modelSlices(model)}
                        bell={bell}
                        densityUnit={DENSITY_UNIT}
                        sliceRange={SLICE_X}
                        onSliceMove={moveSlice}
                        onSliceRemove={(key) => removeSlice(Number(key))}
                        handles={handles}
                        legend={[...pointsLegend, lineLegend, sliceLegend]}
                        description={`Height against weight for ${simulated ? 'simulated adults' : "the adults in Howell's records"} with one line for women and a parallel line for men. ${modelText} ${mensLineText(model)}`}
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
            slots: {
                equivalentWeightNote:
                    model && model.slope > 0.05 && model.man > 0
                        ? `With these numbers a man has the same linear predictor as a woman who is ${kg(model.man / model.slope)} heavier.`
                        : '',
            },
            body: (
                <>
                    <p>
                        The linear predictor <Tex>{String.raw`\eta`}</Tex> is the value of{' '}
                        <Tex>{String.raw`\beta_0 + \beta_1 x_1 + \beta_2 x_2`}</Tex> for one adult. In linear regression{' '}
                        <Tex>{String.raw`\eta`}</Tex> equals the conditional mean directly. Giving the linear
                        combination its own name separates the predictors from the outcome distribution and carries over
                        to models such as logistic regression. In logistic regression <Tex>{String.raw`\eta`}</Tex> is
                        transformed before producing a probability.
                    </p>
                    <p>
                        The chart below puts the linear predictor on the horizontal axis. The linear predictor already
                        combines weight and sex into one predicted mean. The conditional means for women and men lie on
                        a single line where height equals <Tex>{String.raw`\eta`}</Tex>. Any two combinations of
                        predictors with the same <Tex>{String.raw`\eta`}</Tex> share the same normal distribution.{' '}
                        {model &&
                            model.slope > 0.05 &&
                            model.man > 0 &&
                            `With these numbers a man has the same linear predictor as a woman who is ${kg(model.man / model.slope)} heavier. `}{' '}
                        Each row under “Slices” below sets one combination and shows its linear predictor.
                    </p>
                </>
            ),
            controls: sourcePicker,
            figure:
                model && eta ? (
                    <div className="flex flex-col gap-4">
                        <RegressionChart
                            x={{ domain: eta.domain, label: 'Linear predictor η (cm)' }}
                            y={Y_AXIS}
                            points={eta.points}
                            lines={[{ key: 'identity', intercept: 0, slope: 1, tone: 'ink' }]}
                            slices={slices.map((slice, i) => {
                                const mean = meanAt(model, slice.x, slice.man);
                                const who = slice.man ? 'man' : 'woman';

                                return {
                                    key: String(i),
                                    x: mean,
                                    mean,
                                    sd: model.sigma,
                                    tone: 'red',
                                    caption: [`${who}, ${kg(slice.x)}`, `η ${mean.toFixed(1)}`],
                                    name: `Slice ${i + 1}`,
                                    valueText: `A ${who} with a weight of ${kg(slice.x)} has a linear predictor of ${cm(mean)}.`,
                                };
                            })}
                            bell={bell}
                            densityUnit={DENSITY_UNIT}
                            legend={[
                                ...pointsLegend,
                                { label: 'height equals η', tone: 'ink', mark: 'line' },
                                sliceLegend,
                            ]}
                            description={`Height against the linear predictor. The conditional means of women and men are on the line where the height equals the linear predictor. The SD around the line is ${cm(model.sigma)}.`}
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
            slots: {
                sampleSize: state.n.toLocaleString(),
            },
            body: (
                <>
                    <p>
                        A real study observes only one sample and the true line is unknown. Least squares estimates the
                        line from that sample. In this simulation we know the true line and can compare the estimate
                        directly against it.
                    </p>
                    <p>
                        The {state.n.toLocaleString()} points below are one sample simulated from the model. Every
                        second adult in the sample is a man. The solid lines are the true conditional means. The dashed
                        lines are the least squares fit to this sample. The table lists the true values beside the
                        estimates. Click “Take another sample” below to see a different sample and its fit. Use “Sample
                        size” below to see the fit to a smaller or larger sample.
                    </p>
                </>
            ),
            controls: sampleControls,
            figure:
                model && sample ? (
                    <div className="flex flex-col gap-4">
                        <RegressionChart
                            x={X_AXIS}
                            y={Y_AXIS}
                            points={sample}
                            lines={[...modelLines(model, 'ink'), ...(fit ? modelLines(fit, 'red', true, 'fit') : [])]}
                            legend={[
                                ...SIMULATED_LEGEND,
                                { label: 'true conditional mean', tone: 'ink', mark: 'line' },
                                { label: 'least squares fit', tone: 'red', mark: 'dashed' },
                            ]}
                            description={`A simulated sample of ${state.n} adults with the true lines and the least squares lines.${fit ? ` The fitted slope is ${fit.slope.toFixed(3)} and the true slope is ${model.slope.toFixed(3)}.` : ''}`}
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
            slots: {
                sampleSize: state.n.toLocaleString(),
                fitLines: FIT_LINES,
                fitSamples: FIT_SAMPLES.toLocaleString(),
            },
            body: (
                <>
                    <p>
                        Each thin line below is the least squares line for women from a different simulated sample of{' '}
                        {state.n.toLocaleString()} adults. The chart shows the lines of the first {FIT_LINES} samples.
                        The histogram under the chart shows the slope estimates from {FIT_SAMPLES.toLocaleString()}{' '}
                        samples. The estimates are centered on the true slope.
                    </p>
                    <p>
                        The SD of the slope estimates is called the standard error of the slope. It is approximately{' '}
                        <Tex>{String.raw`\sigma / (s_x \sqrt{n})`}</Tex>. Here <Tex>s_x</Tex> is the SD of weight and{' '}
                        <Tex>n</Tex> is the sample size. More scatter around the line increases the standard error. A
                        wider range of weights makes the slope easier to estimate and reduces the standard error. A
                        larger sample also reduces the standard error. It shrinks in proportion to{' '}
                        <Tex>{String.raw`1/\sqrt{n}`}</Tex> in the same way as the{' '}
                        <Link
                            href="/concepts/sampling-distributions/averages#sample-size"
                            className="text-series-1 underline underline-offset-2"
                        >
                            standard error of a mean
                        </Link>
                        . Use “Sample size” below to compare small and large samples.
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
                            x={X_AXIS}
                            y={Y_AXIS}
                            faintLines={run.fitLines}
                            lines={[{ key: 'true', intercept: model.intercept, slope: model.slope, tone: 'ink' }]}
                            legend={[
                                { label: 'true conditional mean for women', tone: 'ink', mark: 'line' },
                                { label: 'least squares fit to one sample', tone: 'series-2', mark: 'line' },
                            ]}
                            height={300}
                            description={`The true line for women with ${FIT_LINES} least squares lines. Each line is fitted to a different sample of ${state.n} adults.`}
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
                            description={`Slope estimates from ${slopeValues.length.toLocaleString()} samples of ${state.n} adults. The normal curve has a mean of ${model.slope.toFixed(3)} and an SD of ${run.slopeSd.toFixed(3)}.`}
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
            slots: {
                sampleSize: state.n.toLocaleString(),
                residualSigmaNote:
                    model && fit
                        ? `The estimate in this sample is ${cm(fit.sigma, 2)}. The true value is ${cm(model.sigma, 2)}.`
                        : '',
            },
            body: (
                <>
                    <p>
                        A residual is the vertical difference between an observed point and the fitted line. It equals
                        the adult's actual height minus the fitted conditional mean. Each vertical segment below is one
                        residual. The histogram under the chart shows all {state.n.toLocaleString()} of them.
                    </p>
                    <p>
                        The model assumes each height follows a normal distribution around the true line with standard
                        deviation <Tex>{String.raw`\sigma`}</Tex>. The fitted line is close to the true line in a large
                        sample. The residuals then follow a distribution close to a normal distribution with a mean of 0
                        and an SD of <Tex>{String.raw`\sigma`}</Tex>. The SD of the residuals is the estimate of{' '}
                        <Tex>{String.raw`\sigma`}</Tex>.{' '}
                        {model &&
                            fit &&
                            `The estimate in this sample is ${cm(fit.sigma, 2)}. The true value is ${cm(model.sigma, 2)}.`}
                    </p>
                </>
            ),
            controls: sampleControls,
            figure:
                model && sample && fit && residuals ? (
                    <div className="flex flex-col gap-4">
                        <RegressionChart
                            x={X_AXIS}
                            y={Y_AXIS}
                            points={sample}
                            lines={modelLines(fit, 'red', true, 'fit')}
                            residualFrom={(x, group) => meanAt(fit, x, group)}
                            legend={[
                                ...SIMULATED_LEGEND,
                                { label: 'least squares fit', tone: 'red', mark: 'dashed' },
                                { label: 'residual', tone: 'ink-3', mark: 'line' },
                            ]}
                            height={340}
                            description={`A simulated sample of ${state.n} adults with the least squares lines and each point's residual drawn as a vertical segment.`}
                        />
                        <Histogram
                            values={residuals}
                            count={residuals.length}
                            domain={[-4 * model.sigma, 4 * model.sigma]}
                            bins={32}
                            curve={{ mean: 0, sd: model.sigma }}
                            bell={bell}
                            label="Residual (cm)"
                            format={(tick) => signed(tick, 0)}
                            description={`A histogram of the ${state.n} residuals. The normal curve has a mean of 0 and an SD of ${cm(model.sigma, 2)}. The SD of the residuals is ${cm(fit.sigma, 2)}.`}
                        />
                    </div>
                ) : (
                    loading
                ),
        },
        {
            label: 'Assumptions',
            title: 'The model assumes the same spread at every weight',
            slots: {
                adultCount: ADULTS.height.length,
                spreadDoubling: kg(SPREAD_DOUBLING, 0),
            },
            body: (
                <>
                    <p>
                        The model uses one <Tex>{String.raw`\sigma`}</Tex> for every slice. The {ADULTS.height.length}{' '}
                        points below are one simulated sample. Click “Grows with weight” below to simulate data that do
                        not meet this assumption. The SD of height then doubles with every {kg(SPREAD_DOUBLING, 0)} of
                        weight. A spread that changes with a predictor is called heteroscedasticity.
                    </p>
                    <p>
                        The solid slices show the fitted model for women. That model assumes one constant SD. The dashed
                        slices show the distributions that generated the data. The fitted slices are too wide at low
                        weights and too narrow at high weights when the spread grows with weight. The fitted line still
                        estimates the conditional mean.
                    </p>
                    <p>
                        The model makes three more assumptions: the conditional mean is a straight line, the
                        distribution around it is normal, and each observation is independent of the others. This
                        simulation draws every adult independently.
                    </p>
                </>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Spread">
                        <span className="pr-1 text-sm font-semibold text-ink-2">Spread</span>
                        <Chip active={!state.spread} onClick={() => update({ spread: false })}>
                            Same at every weight
                        </Chip>
                        <Chip active={state.spread} onClick={() => update({ spread: true })}>
                            Grows with weight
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
                        x={X_AXIS}
                        y={Y_AXIS}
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
                                    name: `Simulated distribution of women's heights at ${kg(x, 0)}`,
                                    valueText: `SD ${cm(trueSd)}`,
                                },
                                {
                                    key: `fit-${x}`,
                                    x,
                                    mean: fitted,
                                    sd: fit.sigma,
                                    tone: 'red' as const,
                                    caption: [`fitted SD ${fit.sigma.toFixed(1)}`, `simulated SD ${trueSd.toFixed(1)}`],
                                    name: `Fitted distribution of women's heights at ${kg(x, 0)}`,
                                    valueText: `SD ${cm(fit.sigma)}`,
                                },
                            ];
                        })}
                        bell={bell}
                        densityUnit={DENSITY_UNIT}
                        legend={[
                            ...SIMULATED_LEGEND,
                            { label: 'least squares fit', tone: 'red', mark: 'dashed' },
                            { label: "fitted model's normal distribution", tone: 'red', mark: 'curve' },
                            { label: 'distribution the data are simulated from', tone: 'ink', mark: 'dashed' },
                        ]}
                        description={`A simulated sample of ${sample.x.length} adults where the spread of heights ${state.spread ? 'grows with weight' : 'is the same at every weight'}. The fitted model has an SD of ${cm(fit.sigma)} at weights of ${ASSUMPTION_SLICES.map((x) => kg(x, 0)).join(', ')}. The data are simulated with SDs of ${ASSUMPTION_SLICES.map((x) => cm(sdAt(model, x, state.spread))).join(', ')}.`}
                    />
                ) : (
                    loading
                ),
        },
    ];

    return <Walkthrough steps={steps} current={step} onChange={(next) => update({ step: next })} />;
}

const SIMULATED_LEGEND: LegendItem[] = [
    { label: 'simulated woman', tone: 'series-1', mark: 'dot' },
    { label: 'simulated man', tone: 'series-2', mark: 'dot' },
];

// Bands of adults 3 kg wide, side by side.
const BAND_CENTERS = [33, 36, 39, 42, 45, 48, 51, 54, 57];
// A band's mean is marked when it has at least this many adults.
const MIN_BAND = 5;

interface BandStats {
    center: number;
    count: number;
    mean: number;
    sd: number;
    min: number;
    max: number;
    // Adults in each bin of height, as a share of the band per cm.
    bars: { from: number; to: number; density: number }[];
}

// The adults whose weight is within half a band's width of `center`.
function bandOf(center: number): BandStats {
    const heights = adultsNear(center, BAND.half);
    const counts = new Map<number, number>();
    for (const height of heights) {
        const from = Math.floor(height / BAND.bin) * BAND.bin;
        counts.set(from, (counts.get(from) ?? 0) + 1);
    }

    return {
        center,
        count: heights.length,
        mean: meanOf(heights),
        sd: sdOf(heights),
        min: Math.min(...heights),
        max: Math.max(...heights),
        bars: [...counts].map(([from, count]) => ({
            from,
            to: from + BAND.bin,
            density: count / heights.length / BAND.bin,
        })),
    };
}

// The band's adults counted by height, drawn at the band's right edge, under a kernel density estimate.
function bandBars(center: number, band: BandStats, estimate: ChartSlice['estimate']): ChartSlice {
    return {
        key: 'band',
        x: center + BAND.half,
        mean: band.count ? band.mean : 0,
        sd: band.count > 1 ? band.sd : 1,
        tone: estimate ? 'series-3' : 'ink-3',
        bars: band.bars,
        barsOnly: !estimate,
        estimate,
        caption: band.count > 1 ? [`mean ${band.mean.toFixed(1)}`, `SD ${band.sd.toFixed(1)}`] : undefined,
        name: 'Adults in the band',
        valueText: `${band.count} adults`,
    };
}

// The selected band's adults in numbers.
function BandTable({ center, band }: { center: number; band: BandStats }) {
    const several = band.count > 1;
    const rows: [string, string][] = [
        ['Weight', `${kg(center - BAND.half)} to ${kg(center + BAND.half)}`],
        ['Adults', String(band.count)],
        ['Mean height', band.count ? cm(band.mean) : ''],
        ['SD of height', several ? cm(band.sd) : ''],
        ['Shortest', band.count ? cm(band.min) : ''],
        ['Tallest', band.count ? cm(band.max) : ''],
    ];

    return (
        <div className="overflow-x-auto rounded-2xl bg-paper-2 px-4 py-3">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">Adults in the selected band</caption>
                <tbody>
                    {rows.map(([label, value]) => (
                        <tr key={label} className="border-b border-rule/50 last:border-b-0">
                            <th scope="row" className="py-1.5 pr-6 text-left font-normal">
                                {label}
                            </th>
                            <td className="py-1.5 text-right font-mono text-ink tabular-nums">{value}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function modelTextOf(model: ModelParams): string {
    return `The line for the adults in Howell's records has an intercept of ${signed(model.intercept, 2)} and a slope of ${model.slope.toFixed(3)}. The SD of the heights around the line is ${cm(model.sigma, 2)}.`;
}

function mensLineText(model: ModelParams): string {
    return `The men's line is ${cm(Math.abs(model.man))} ${model.man < 0 ? 'below' : 'above'} the women's line.`;
}

function BandControl({ state, update }: Pick<Props, 'state' | 'update'>) {
    return (
        <NumberControl
            label={BAND.label}
            value={state.band}
            min={BAND.min}
            max={BAND.max}
            step={BAND.step}
            format={(value) => kg(value, 0)}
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
    const shift = `${model.man < 0 ? '-' : '+'} ${Math.abs(model.man).toFixed(2)}\\,x_2`;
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
                    ? 'An adult’s height follows a normal distribution with this mean and SD at weight x₁ and sex x₂.'
                    : 'An adult’s height follows a normal distribution with this mean and SD at weight x.'}{' '}
                {edited
                    ? 'These numbers have been changed from the least squares estimates.'
                    : "These numbers are the least squares estimates from Howell's records."}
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
                    const mean = meanAt(model, slice.x, slice.man);
                    const shift = `${model.man < 0 ? '-' : '+'} ${Math.abs(model.man).toFixed(2)} \\times ${slice.man ? 1 : 0}`;

                    return (
                        <li key={i} className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <NumberControl
                                    label={`Weight of slice ${i + 1}`}
                                    value={slice.x}
                                    min={SLICE_X.min}
                                    max={SLICE_X.max}
                                    step={SLICE_X.step}
                                    format={(value) => kg(value)}
                                    onChange={(x) => setSlice(i, { x: round(x, SLICE_X.step) })}
                                />
                                <div className="flex gap-1.5" role="group" aria-label={`Sex of slice ${i + 1}`}>
                                    <Chip active={!slice.man} onClick={() => setSlice(i, { man: false })}>
                                        Woman
                                    </Chip>
                                    <Chip active={slice.man} onClick={() => setSlice(i, { man: true })}>
                                        Man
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
        [MAN.label, String.raw`\beta_2`, model.man, fit.man, 2],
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
    const approximate = model.sigma / (WEIGHT.sd * Math.sqrt(n));

    return (
        <div className="flex flex-col gap-2 overflow-x-auto rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">
            <Tex className="text-[17px] leading-relaxed text-ink">
                {String.raw`\text{standard error of the slope} \approx \frac{\sigma}{s_x \sqrt{n}} = \frac{${model.sigma.toFixed(2)}}{${WEIGHT.sd.toFixed(2)} \times \sqrt{${n}}} = ${approximate.toFixed(3)}`}
            </Tex>
            <p>
                The approximation improves as the sample size increases. The exact value is {expected.toFixed(3)} when
                weights are drawn from a normal distribution.{' '}
                {observed !== undefined &&
                    `The SD of the ${samples.toLocaleString()} slope estimates shown is ${observed.toFixed(3)}.`}
            </p>
        </div>
    );
}
