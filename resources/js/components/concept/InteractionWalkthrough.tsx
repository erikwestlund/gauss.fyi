import { Link } from '@inertiajs/react';
import { type ReactNode, useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { EstimateHistogram } from '@/components/viz/EstimateHistogram';
import { InteractionChart, type Line } from '@/components/viz/InteractionChart';
import { ScalePanels } from '@/components/viz/ScalePanels';
import { SimpleSlopeChart } from '@/components/viz/SimpleSlopeChart';
import {
    AGE_HIGH,
    AGE_LOW,
    AGE_MAX,
    AGE_MIN,
    B3,
    GAMMA,
    HIGH_PRESSURE,
    type InteractionState,
    LOGISTIC_CENTER,
    MEAN_AGE,
    PARTICIPANTS,
    SAMPLE_SIZE,
    SD_AGE,
    SUBSAMPLE_PRESETS,
    comparison,
    show,
    snap,
    tex,
} from '@/lib/interaction';

import { ContextBar, type ContextFact } from './ContextBar';
import {
    type Estimates,
    type InteractionModel,
    type LogisticView,
    type SimpleSlopes,
    useEstimates,
    useLogistic,
    useSimpleSlopes,
} from './useInteractionModel';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: InteractionState;
    update: (change: Partial<InteractionState>) => void;
    model: InteractionModel;
    seed: number;
}

const MEAN = MEAN_AGE.toFixed(1);
const INITIAL_SAMPLES = 300;
const SAMPLES_MAX = 10_000;
const people = PARTICIPANTS.toLocaleString('en-US');

const ADDITIVE = String.raw`E[Y \mid X, Z] = \beta_0 + \beta_1 X + \beta_2 Z`;
const PRODUCT = String.raw`E[Y \mid X, Z] = \beta_0 + \beta_1 X + \beta_2 Z + \beta_3 XZ`;
const LOGISTIC = String.raw`\log\frac{p}{1 - p} = \gamma_0 + \gamma_1 X + \gamma_2 (Z - ${LOGISTIC_CENTER}) + \gamma_3 X (Z - ${LOGISTIC_CENTER})`;

// A conditional mean as a line in age, for men (X = 0) and women (X = 1).
const linesOf = (b: number[] | undefined): { men?: Line; women?: Line } =>
    b ? { men: [b[0], b[2]], women: [b[0] + b[1], b[2] + (b[3] ?? 0)] } : {};

// How to interpret an interaction, one idea per step: a model with no product
// term, the product term, what β₁ means and how centering moves it, the slope
// of X across the moderator with its confidence band, the precision of β₃,
// and the same question on the log-odds and probability scales.
export function InteractionWalkthrough({ state, update, model, seed }: Props) {
    const { stats, fits, held, b3, b3At, density } = model;
    const [samples, setSamples] = useState(INITIAL_SAMPLES);

    const age = state.age;
    // Only the "Meaning of β₁" step reaches below the youngest participant.
    const dataAge = Math.max(AGE_MIN, age);
    const centered = state.centered === 1;

    const additive = fits?.additive;
    const full = fits?.full;
    const slopes = useSimpleSlopes(stats, state.n, state.subset, seed, dataAge);
    const estimates = useEstimates(stats, held, state.size, seed, samples);
    const logistic = useLogistic(stats, { ...state, age: dataAge });

    const differenceAt = (b: number[] | undefined, at: number) => (b ? b[1] + (b[3] ?? 0) * at : undefined);
    const meanAt = (b: number[] | undefined, woman: number, at: number) =>
        b ? b[0] + b[1] * woman + (b[2] + (b[3] ?? 0) * woman) * at : undefined;

    const ageControl = (min: number) => (
        <NumberControl
            label="Age (Z)"
            value={Math.max(min, age)}
            min={min}
            max={AGE_MAX}
            onChange={(next) => update({ age: next })}
        />
    );

    const steps: Step[] = [
        {
            label: 'No interaction',
            title: 'Without an interaction effect the difference between women and men is the same at every age',
            slots: {
                peopleCount: people,
                ageMin: AGE_MIN,
                ageMax: AGE_MAX,
                additiveB1: show(additive?.b[1], 2),
                equation: <Equation>{ADDITIVE}</Equation>,
            },
            body: (
                <>
                    <p>
                        The data are the systolic blood pressures of {people} adults aged {AGE_MIN} to {AGE_MAX}. The
                        National Health and Nutrition Examination Survey measured them from August 2021 to August 2023{' '}
                        <Cite id="nhanesBloodPressure2023" />. Each participant's value is the mean of up to three
                        readings in millimeters of mercury (mmHg). The survey also records each participant's age and
                        sex <Cite id="nhanesDemographics2023" />.
                    </p>
                    <p>
                        A regression model describes the conditional mean of a dependent variable (the outcome). The
                        conditional mean is the average outcome among people who share the same values of the
                        predictors. Here the outcome Y is systolic blood pressure, X is an indicator set to 1 for women
                        and 0 for men, and Z is age in years. The model below has no interaction term.
                    </p>
                    <Equation>{ADDITIVE}</Equation>
                    <p>
                        The two lines are the least-squares fit. The coefficient β₁ is the slope of X. It is the change
                        in the conditional mean when X increases by 1. Because X is 1 for women and 0 for men, β₁ is the
                        difference between women's and men's conditional means. That difference is{' '}
                        {show(additive?.b[1], 2)} mmHg at every age. The two lines are parallel.
                    </p>
                    <p>
                        The model also places a normal distribution with the same standard deviation (SD) around each
                        conditional mean. Use “Age (Z)” below to see the two distributions at that age.
                    </p>
                    <p>
                        We fit the model to the participants without the survey's sample weights, which adjust for
                        survey design to represent the US population. The estimates therefore describe these
                        participants and do not represent national averages. Each participant was measured once. The
                        slope of age therefore compares people of different ages and does not track individuals over
                        time.
                    </p>
                </>
            ),
            sources: ['nhanesBloodPressure2023', 'nhanesDemographics2023'],
            controls: ageControl(AGE_MIN),
            figure: (
                <Figure>
                    <SlopeNote age={dataAge}>
                        Women's conditional mean is {comparison(differenceAt(additive?.b, dataAge))} men's. Without an
                        interaction effect the difference is β₁ = {show(additive?.b[1], 2)} at every age.
                    </SlopeNote>
                    <InteractionChart
                        {...linesOf(additive?.b)}
                        sigma={additive?.sigma}
                        age={dataAge}
                        slices
                        density={density}
                        description={`Systolic pressure against age for ${people} adults with parallel fitted lines for women and men. At age ${dataAge} the women's conditional mean is ${show(meanAt(additive?.b, 1, dataAge))} mmHg and the men's is ${show(meanAt(additive?.b, 0, dataAge))} mmHg. A normal distribution with SD ${show(additive?.sigma)} mmHg is drawn around each.`}
                    />
                </Figure>
            ),
        },
        {
            label: 'Interaction effect',
            title: 'An interaction effect lets the difference change with age',
            slots: {
                equation: <Equation>{PRODUCT}</Equation>,
                fullB3: show(full?.b[3], 3),
            },
            body: (
                <>
                    <p>
                        An interaction term adds the product of the two predictors (XZ) to the model with its own
                        coefficient β₃.
                    </p>
                    <Equation>{PRODUCT}</Equation>
                    <p>
                        For men X is 0. Both terms containing X drop out and the conditional mean is β₀ + β₂Z. For women
                        X is 1. The conditional mean is β₀ + β₁ + β₂Z + β₃Z. Grouping terms gives (β₀ + β₁) + (β₂ +
                        β₃)Z. Subtracting the men's line from the women's line gives the slope of X at age Z: β₁ + β₃Z.
                        That difference between women and men changes by β₃ with each additional year of age.
                        Equivalently, β₃ is the difference between the age slope for women and the age slope for men.
                        Two predictors interact when the effect of one depends on the value of the other.
                    </p>
                    <p>
                        Use “β₃” below or drag the end of the women's line to change β₃. The other three coefficients
                        are refit by least squares at each value. The residual SD measures how far the participants'
                        pressures are from the fitted lines. It is smallest at the least-squares estimate (β₃ ={' '}
                        {show(full?.b[3], 3)}). Click “Use the least-squares estimate” below to return to it.
                    </p>
                </>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <NumberControl
                            label="β₃"
                            value={b3 === undefined ? 0 : snap(b3, 0.001)}
                            min={B3.min}
                            max={B3.max}
                            step={B3.step}
                            format={(value) => show(value, state.b3 === null ? 3 : 2)}
                            onChange={(next) => update({ b3: next })}
                        />
                        <button type="button" className="btn" onClick={() => update({ b3: 0 })}>
                            Set β₃ to 0
                        </button>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => update({ b3: null })}
                            disabled={state.b3 === null}
                        >
                            Use the least-squares estimate
                        </button>
                    </div>
                    {ageControl(AGE_MIN)}
                </div>
            ),
            figure: (
                <Figure>
                    <SlopeNote age={dataAge}>
                        Women's conditional mean is {comparison(differenceAt(held?.b, dataAge))} men's: β₁ + β₃ ×{' '}
                        {dataAge} = {show(held?.b[1], 2)} + {show(held?.b[3], 3)} × {dataAge} ={' '}
                        {show(differenceAt(held?.b, dataAge), 2)}.
                    </SlopeNote>
                    <InteractionChart
                        {...linesOf(held?.b)}
                        age={dataAge}
                        handle={
                            b3 !== undefined && b3At
                                ? { b3, b3At, onChange: (next) => update({ b3: next }) }
                                : undefined
                        }
                        description={`Systolic pressure against age with fitted lines for women and men when β₃ is ${show(held?.b[3], 3)}. At age ${dataAge} the women's conditional mean is ${comparison(differenceAt(held?.b, dataAge))} the men's.`}
                    />
                    <CoefficientCard
                        b={held?.b}
                        sigma={held?.sigma}
                        note={
                            fits
                                ? `It is ${show(fits.sigmaAtZero, 2)} at β₃ = 0 and ${show(fits.full.sigma, 2)} at the least-squares estimate.`
                                : undefined
                        }
                    />
                </Figure>
            ),
        },
        {
            label: 'Meaning of β₁',
            title: 'β₁ is the slope of X where Z is 0',
            slots: {
                fullB1: show(full?.b[1], 2),
                ageMin: AGE_MIN,
                fullB2: show(full?.b[2], 3),
                meanAge: MEAN,
                centeredB1: show(fits?.centered.b[1], 2),
            },
            body: (
                <>
                    <p>
                        With an interaction effect the slope of X is β₁ + β₃Z. The coefficient β₁ equals that slope only
                        when Z is 0 (unless β₃ is 0). Here β₁ = {show(full?.b[1], 2)} mmHg is the difference between
                        women's and men's conditional means at age 0. Because the youngest participant is {AGE_MIN}, β₁
                        extrapolates {AGE_MIN} years outside the data. It describes age 0 and does not give the average
                        difference across the sample. In the same way β₂ = {show(full?.b[2], 3)} is the slope of age
                        when X is 0. That is the slope of age for men.
                    </p>
                    <p>
                        Use “Age (Z)” below to see the slope of X at that age. The dashed lines extend the fitted lines
                        below age {AGE_MIN}.
                    </p>
                    <p>
                        Centering subtracts a constant from a predictor so that 0 corresponds to a meaningful value
                        inside the data. The participants' mean age is {MEAN}. Use “Z” below to replace age with age −{' '}
                        {MEAN}. Then β₁ becomes {show(fits?.centered.b[1], 2)} mmHg. That is the difference between
                        women and men at age {MEAN}. The intercept β₀ also changes. β₂, β₃, the fitted lines, and every
                        conditional mean stay the same.
                    </p>
                </>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <Chips
                        label="Z"
                        options={[
                            { value: 0, label: 'age' },
                            { value: 1, label: `age − ${MEAN}` },
                        ]}
                        value={state.centered}
                        onChange={(next) => update({ centered: next })}
                    />
                    {ageControl(0)}
                </div>
            ),
            figure: (
                <Figure>
                    <SlopeNote age={age}>
                        {centered ? (
                            <>
                                Women's conditional mean is {comparison(differenceAt(full?.b, age))} men's: β₁ + β₃ × (
                                {age} − {MEAN}) = {show(fits?.centered.b[1], 2)} + {show(full?.b[3], 3)} ×{' '}
                                {show(age - MEAN_AGE, 1)} = {show(differenceAt(full?.b, age), 2)}.
                            </>
                        ) : (
                            <>
                                Women's conditional mean is {comparison(differenceAt(full?.b, age))} men's: β₁ + β₃ ×{' '}
                                {age} = {show(full?.b[1], 2)} + {show(full?.b[3], 3)} × {age} ={' '}
                                {show(differenceAt(full?.b, age), 2)}.
                            </>
                        )}
                        {age < AGE_MIN && ' No participant is this young.'}
                    </SlopeNote>
                    <InteractionChart
                        {...linesOf(full?.b)}
                        age={age}
                        from={0}
                        zeroAt={
                            fits
                                ? centered
                                    ? { age: MEAN_AGE, b1: fits.centered.b[1] }
                                    : { age: 0, b1: fits.full.b[1] }
                                : undefined
                        }
                        description={`Systolic pressure against age from 0 to ${AGE_MAX} with the fitted lines extended below age ${AGE_MIN}. No participant is younger than ${AGE_MIN}. Z is 0 at age ${centered ? MEAN : 0}. At that age the difference between the lines is β₁ = ${show(centered ? fits?.centered.b[1] : full?.b[1], 2)} mmHg.`}
                    />
                    <CenteringTable model={model} centered={centered} age={age} />
                </Figure>
            ),
        },
        {
            label: 'Simple slopes',
            title: 'The slope of X has its own confidence interval at each age',
            slots: {
                regionSentence: slopes
                    ? `With ${state.n.toLocaleString('en-US')} participants the interval excludes zero ${regionText(slopes)}.`
                    : '',
            },
            body: (
                <>
                    <p>
                        A predictor whose value changes another predictor's slope is called a moderator. Age is the
                        moderator here because the blood-pressure gap between women and men changes with age. The slope
                        of X evaluated at one value of the moderator is called a simple slope <Cite id="bauer2005" />.
                        The chart below plots the simple slope β₁ + β₃Z against age.
                    </p>
                    <p>
                        Because β₁ and β₃ are estimated from a sample, each simple slope has a standard error. Its
                        variance is Var(β₁) + 2Z·Cov(β₁, β₃) + Z²·Var(β₃) <Cite id="bauer2005" />. The term Cov(β₁, β₃)
                        is the covariance measuring how estimation errors in β₁ and β₃ move together. The Z² term makes
                        the confidence band narrowest near the mean age and wider toward the extremes. The band shows
                        the 95% confidence interval of the simple slope at each age. The shaded ages are those where the
                        interval excludes zero. An interval that excludes zero indicates statistical evidence of a
                        difference between women and men. Finding the boundary ages where the band crosses zero is
                        called the Johnson–Neyman technique <Cite id="bauer2005" />.
                    </p>
                    <p>
                        {slopes
                            ? `With ${state.n.toLocaleString('en-US')} participants the interval excludes zero ${regionText(slopes)}. `
                            : ''}
                        Use “Participants” below to fit the model to a random subset. Use “Age (Z)” to read the interval
                        at one age.
                    </p>
                    <p>
                        Each interval has 95% confidence at a single chosen age. Guaranteeing 95% confidence across
                        every age on the line at once requires a wider band <Cite id="bauer2005" />. The intervals treat
                        the participants as a simple random sample and leave out the survey's sample weights.
                    </p>
                </>
            ),
            sources: ['bauer2005', 'nhanesBloodPressure2023'],
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <Chips
                            label="Participants"
                            options={SUBSAMPLE_PRESETS.map((n) => ({
                                value: n,
                                label: n === PARTICIPANTS ? `All ${people}` : n.toLocaleString('en-US'),
                            }))}
                            value={state.n}
                            onChange={(n) => update({ n })}
                        />
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ subset: state.subset + 1 })}
                            disabled={state.n >= PARTICIPANTS}
                        >
                            Draw another subset
                        </button>
                    </div>
                    {ageControl(AGE_MIN)}
                </div>
            ),
            figure: (
                <Figure>
                    <SlopeNote age={dataAge}>
                        {slopes ? (
                            <>
                                The slope of X is {show(slopes.at.slope)} mmHg: women's conditional mean is{' '}
                                {comparison(slopes.at.slope)} men's. The 95% confidence interval is{' '}
                                {show(slopes.at.lower)} to {show(slopes.at.upper)}. It{' '}
                                {slopes.at.lower > 0 || slopes.at.upper < 0 ? 'excludes' : 'includes'} zero.
                            </>
                        ) : (
                            '…'
                        )}
                    </SlopeNote>
                    <SimpleSlopeChart
                        slopes={slopes}
                        age={dataAge}
                        description={
                            slopes
                                ? `The slope of X (women's conditional mean minus men's) against age with its 95% confidence band from a fit to ${state.n.toLocaleString('en-US')} participants. The interval excludes zero ${regionText(slopes)}. At age ${dataAge} the slope is ${show(slopes.at.slope)} mmHg. Its 95% confidence interval is ${show(slopes.at.lower)} to ${show(slopes.at.upper)}.`
                                : 'The slope of X against age with its 95% confidence band.'
                        }
                    />
                </Figure>
            ),
        },
        {
            label: 'Precision of β₃',
            title: 'A change in the difference is estimated less precisely than the difference',
            slots: {
                meanAge: MEAN,
                ageLow: AGE_LOW.toFixed(0),
                ageHigh: AGE_HIGH.toFixed(0),
                ageSpan: (2 * SD_AGE).toFixed(1),
                sdRatioSentence:
                    estimates && estimates.count >= 100
                        ? `In the ${estimates.count.toLocaleString('en-US')} samples shown the SD of the second estimate is ${(estimates.change.sd / estimates.atMean.sd).toFixed(1)} times the SD of the first.`
                        : '',
            },
            body: (
                <>
                    <p>
                        Each sample gives its own estimates of the coefficients. This simulation draws each person's age
                        and sex from the participants. It generates each systolic pressure from the model with the
                        coefficients of the “Interaction effect” step plus random normal variation around the line. It
                        then fits the model to the sample by least squares.
                    </p>
                    <p>
                        The charts below show two estimates from each sample. Both are in mmHg. The first is the
                        difference between women and men at the mean age of {MEAN}. The second is the change in that
                        difference from age {AGE_LOW.toFixed(0)} to age {AGE_HIGH.toFixed(0)}. Those ages are one SD of
                        age below and above the mean. That change is β₃ × {(2 * SD_AGE).toFixed(1)}. Click “Add 100
                        samples” below to see how each estimate varies between samples.
                    </p>
                    <p>
                        {estimates && estimates.count >= 100
                            ? `In the ${estimates.count.toLocaleString('en-US')} samples shown the SD of the second estimate is ${(estimates.change.sd / estimates.atMean.sd).toFixed(1)} times the SD of the first. `
                            : ''}{' '}
                        A balanced experiment with two equal groups shows the same pattern. Because an interaction
                        measures how a difference changes across subgroups, its standard error is roughly twice the
                        standard error of the overall difference (the main effect). Estimating the interaction with the
                        same precision as the main effect therefore requires four times the sample size{' '}
                        <Cite id="gelman2020" />. The factor is four because the SD of an estimate{' '}
                        <Link
                            href="/concepts/sampling-distributions/averages#square-root-rule"
                            className="text-series-1 underline underline-offset-2"
                        >
                            decreases with the square root of the sample size
                        </Link>
                        . Use “Sample size” below to change the number of people in each sample.
                    </p>
                </>
            ),
            sources: ['gelman2020'],
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setSamples((count) => Math.min(SAMPLES_MAX, count + 100))}
                            disabled={samples >= SAMPLES_MAX}
                        >
                            Add 100 samples
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => setSamples((count) => Math.min(SAMPLES_MAX, count + 1000))}
                            disabled={samples >= SAMPLES_MAX}
                        >
                            Add 1,000 samples
                        </button>
                        <button type="button" className="btn" onClick={() => setSamples(0)} disabled={samples === 0}>
                            Reset
                        </button>
                        <span className="font-mono text-xs text-ink-3" role="status">
                            {(estimates?.count ?? 0).toLocaleString('en-US')} samples
                        </span>
                    </div>
                    <NumberControl
                        label="Sample size"
                        value={state.size}
                        min={SAMPLE_SIZE.min}
                        max={SAMPLE_SIZE.max}
                        log
                        presets={SAMPLE_SIZE.presets}
                        onChange={(size) => update({ size })}
                    />
                </div>
            ),
            figure: (
                <Figure>
                    <EstimateHistogram
                        panels={[
                            {
                                title: `Difference between women and men at age ${MEAN}`,
                                summary: estimates?.atMean,
                                color: 'series-3',
                            },
                            {
                                title: `Change in the difference from age ${AGE_LOW.toFixed(0)} to age ${AGE_HIGH.toFixed(0)}`,
                                summary: estimates?.change,
                                color: 'series-2',
                            },
                        ]}
                        domain={estimateDomain(model, state.size)}
                        description={
                            estimates && estimates.count > 0
                                ? `Histograms of two estimates across ${estimates.count.toLocaleString('en-US')} simulated samples of ${state.size.toLocaleString('en-US')} people. The difference at the mean age has an SD of ${show(estimates.atMean.sd, 2)} mmHg. The change in the difference has an SD of ${show(estimates.change.sd, 2)} mmHg.`
                                : 'Two histograms with no samples yet.'
                        }
                    />
                    <EstimateTable estimates={estimates} size={state.size} />
                </Figure>
            ),
        },
        {
            label: 'Scale',
            title: 'The difference in probability can change with age when the difference in log-odds does not',
            slots: {
                highPressure: HIGH_PRESSURE,
                logisticCenter: LOGISTIC_CENTER,
                equation: <Equation>{LOGISTIC}</Equation>,
            },
            body: (
                <>
                    <p>
                        A logistic model describes the probability p of a binary outcome. Here the outcome is a systolic
                        pressure of {HIGH_PRESSURE} mmHg or higher. Because probabilities stay between 0 and 1, logistic
                        regression works on the log-odds scale instead. The odds are p / (1 − p) and the log-odds are
                        the natural logarithm of the odds. The model forms a straight line on the log-odds scale.
                    </p>
                    <Equation>{LOGISTIC}</Equation>
                    <p>
                        Age is centered at {LOGISTIC_CENTER}. The coefficient γ₁ is therefore the difference in log-odds
                        between women and men at age {LOGISTIC_CENTER}. The dots show the participants' observed
                        proportions in ten-year age groups. We chose the starting coefficients by hand to roughly follow
                        the dots. They are not a fitted model. Each probability curve is computed directly from the
                        coefficients.
                    </p>
                    <p>
                        Click “0” beside “γ₃” below to remove the interaction term. The lines on the left are then
                        parallel. The difference in log-odds is γ₁ at every age. The difference in probability on the
                        right still changes with age. A step in log-odds moves the probability most near 50% and least
                        near 0% and 100%. Probabilities are compressed against those boundaries. Two predictors can
                        therefore interact on one scale and not on the other <Cite id="vanderweele2014" />.
                    </p>
                    <p>
                        With an interaction term γ₃ is the change in the log-odds difference per year of age. The change
                        in the probability difference per year is a different quantity that depends on age and on every
                        coefficient in the model. It can be nonzero even when γ₃ is 0. It can also have the opposite
                        sign from γ₃ <Cite id="aiNorton2003" /> <Cite id="norton2004" />. Click “0.01” beside “γ₃” and
                        set “Age (Z)” to 35 to see opposite signs in the table.
                    </p>
                    <p>
                        A marginal effect is the change in predicted probability produced by changing one predictor
                        while holding the others constant. The table lists the average marginal effect of X. That is the
                        predicted difference in probability between women and men averaged over the participants' ages.
                    </p>
                </>
            ),
            sources: ['aiNorton2003', 'norton2004', 'vanderweele2014', 'nhanesBloodPressure2023'],
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <NumberControl
                        label="γ₃"
                        value={state.g3}
                        min={GAMMA.g3.min}
                        max={GAMMA.g3.max}
                        step={GAMMA.g3.step}
                        presets={GAMMA.g3.presets}
                        format={(value) => show(value, 3)}
                        onChange={(g3) => update({ g3: snap(g3, GAMMA.g3.step) })}
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                        <NumberControl
                            label="γ₀"
                            value={state.g0}
                            min={GAMMA.g0.min}
                            max={GAMMA.g0.max}
                            step={GAMMA.g0.step}
                            format={(value) => show(value, 2)}
                            onChange={(g0) => update({ g0: snap(g0, GAMMA.g0.step) })}
                        />
                        <NumberControl
                            label="γ₁"
                            value={state.g1}
                            min={GAMMA.g1.min}
                            max={GAMMA.g1.max}
                            step={GAMMA.g1.step}
                            format={(value) => show(value, 2)}
                            onChange={(g1) => update({ g1: snap(g1, GAMMA.g1.step) })}
                        />
                        <NumberControl
                            label="γ₂"
                            value={state.g2}
                            min={GAMMA.g2.min}
                            max={GAMMA.g2.max}
                            step={GAMMA.g2.step}
                            format={(value) => show(value, 3)}
                            onChange={(g2) => update({ g2: snap(g2, GAMMA.g2.step) })}
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        {ageControl(AGE_MIN)}
                        <button
                            type="button"
                            className="btn"
                            onClick={() =>
                                update({
                                    g0: GAMMA.g0.default,
                                    g1: GAMMA.g1.default,
                                    g2: GAMMA.g2.default,
                                    g3: GAMMA.g3.default,
                                })
                            }
                        >
                            Reset
                        </button>
                    </div>
                </div>
            ),
            figure: (
                <Figure>
                    <SlopeNote age={dataAge}>
                        {logistic ? (
                            <>
                                Women's log-odds are {comparison(logOddsDifference(state, dataAge), 2, '')} men's.
                                Women's probability is {comparison(100 * logistic.at.difference, 1, ' points')} men's:{' '}
                                {show(100 * logistic.at.women)}% and {show(100 * logistic.at.men)}%.
                            </>
                        ) : (
                            '…'
                        )}
                    </SlopeNote>
                    <ScalePanels
                        view={logistic}
                        gamma={[state.g0, state.g1, state.g2, state.g3]}
                        age={dataAge}
                        description={
                            logistic
                                ? `Two panels against age. On the left the log-odds of a systolic pressure of ${HIGH_PRESSURE} mmHg or higher are straight lines for women and men. On the right are the probabilities the lines imply. At age ${dataAge} the difference is ${show(logOddsDifference(state, dataAge), 2)} in log-odds and ${show(100 * logistic.at.difference)} percentage points in probability.`
                                : 'Two panels against age: log-odds on the left and probability on the right.'
                        }
                    />
                    <ScaleTable view={logistic} state={state} age={dataAge} />
                </Figure>
            ),
        },
    ];

    // The sticky bar: the data, the marked age, and the slope of X at that age in the current step's model.
    const barAge = state.step === 2 ? age : dataAge;
    const slopeFact =
        state.step === 5
            ? `women minus men at age ${barAge}: ${logistic ? `${show(100 * logistic.at.difference)} points of probability` : '…'}`
            : `slope of X at age ${barAge}: women's conditional mean is ${comparison(differenceAt([additive?.b, held?.b, full?.b, slopes?.fit.b, held?.b][state.step], barAge))} men's`;
    const facts: ContextFact[] = [
        { name: 'Data', value: `NHANES 2021–2023, ${people} adults` },
        { name: 'Outcome', value: 'Y: systolic pressure, mmHg' },
        { name: 'Predictor', value: 'X: 1 for women, 0 for men' },
        { name: 'Moderator', value: `Z: age ${barAge}` },
        { name: 'Slope of X', value: slopeFact },
    ];

    return (
        <Walkthrough
            steps={steps}
            current={state.step}
            onChange={(step) => update({ step })}
            bar={<ContextBar facts={facts} />}
        />
    );
}

const logOddsDifference = (state: InteractionState, age: number) => state.g1 + state.g3 * (age - LOGISTIC_CENTER);

// The ages from 20 to 79 where the interval excludes zero, in words.
function regionText(slopes: SimpleSlopes): string {
    const parts = slopes.region
        .filter(([from, to]) => to > AGE_MIN && from < AGE_MAX)
        .map(([from, to]) => {
            if (from <= AGE_MIN && to >= AGE_MAX) return `at every age from ${AGE_MIN} to ${AGE_MAX}`;
            if (from <= AGE_MIN) return `below age ${show(to)}`;
            if (to >= AGE_MAX) return `above age ${show(from)}`;

            return `from age ${show(from)} to age ${show(to)}`;
        });

    return parts.length ? parts.join(' and ') : `at no age from ${AGE_MIN} to ${AGE_MAX}`;
}

// The x axis of the estimate histograms: four expected SDs around each value in the model.
function estimateDomain(model: InteractionModel, size: number): [number, number] {
    const { fits, held } = model;
    if (!fits || !held) return [-15, 20];

    // The full data's standard errors, rescaled to this sample size and residual SD.
    const scale = Math.sqrt(PARTICIPANTS / size) * (held.sigma / fits.full.sigma);
    const span = 2 * SD_AGE;
    const atMean = { value: held.b[1] + held.b[3] * MEAN_AGE, se: fits.centered.se[1] * scale };
    const change = { value: held.b[3] * span, se: fits.full.se[3] * span * scale };

    return [
        Math.min(0, atMean.value - 4 * atMean.se, change.value - 4 * change.se),
        Math.max(0, atMean.value + 4 * atMean.se, change.value + 4 * change.se),
    ];
}

// A display equation that scrolls sideways on a narrow screen without widening the page.
function Equation({ children }: { children: string }) {
    return (
        <div className="max-w-full overflow-x-auto overflow-y-hidden py-1 text-[15px] text-ink sm:text-[17px]">
            <Tex display>{children}</Tex>
        </div>
    );
}

function Figure({ children }: { children: ReactNode }) {
    return <div className="flex flex-col gap-3">{children}</div>;
}

// The marked age and what the slope of X means at it.
function SlopeNote({ age, children }: { age: number; children: ReactNode }) {
    return (
        <p
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl border-2 border-ink bg-card px-3.5 py-2 text-[15px] leading-snug text-ink-2 shadow-[3px_3px_0_var(--color-ink)]"
            aria-live="polite"
        >
            <span className="font-mono text-sm font-bold whitespace-nowrap text-ink">Age {age}</span>
            <span className="min-w-0 flex-1 basis-64 tabular-nums">{children}</span>
        </p>
    );
}

interface ChipsProps {
    label: string;
    options: { value: number; label: string }[];
    value: number;
    onChange: (value: number) => void;
}

// A labeled row of one-tap choices.
function Chips({ label, options, value, onChange }: ChipsProps) {
    return (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
            <span className="pr-1 text-sm font-semibold text-ink-2">{label}</span>
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    aria-pressed={option.value === value}
                    onClick={() => onChange(option.value)}
                    className={`rounded-full border-2 px-3 py-0.5 text-sm font-semibold ${option.value === value ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3'}`}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

const CARD = 'flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2';
const TABLE = 'w-full font-mono text-xs tabular-nums';
const HEAD = 'py-1 text-right font-normal text-ink-3';
const CELL = 'py-1 text-right text-ink';
const ROW_NAME = 'py-1 pr-3 text-left font-normal';

interface CoefficientCardProps {
    b: number[] | undefined;
    sigma: number | undefined;
    note?: string;
}

// The four coefficients at the reader's β₃, with the residual SD.
function CoefficientCard({ b, sigma, note }: CoefficientCardProps) {
    return (
        <div className={CARD}>
            <Equation>{String.raw`E[Y \mid X, Z] = ${tex(b?.[0], 2)} ${signed(b?.[1], 2)}\,X ${signed(b?.[2], 3)}\,Z ${signed(b?.[3], 3)}\,XZ`}</Equation>
            <p>
                The residual SD at this β₃ is {show(sigma, 2)} mmHg. {note}
            </p>
        </div>
    );
}

// "+ 0.263" or "- 18.75", for a term after the first in a TeX sum.
function signed(value: number | undefined, digits: number): string {
    if (value === undefined) return String.raw`+ \ldots`;

    return `${value < 0 ? '-' : '+'} ${Math.abs(value).toFixed(digits)}`;
}

interface CenteringTableProps {
    model: InteractionModel;
    centered: boolean;
    age: number;
}

// Both fits side by side: the coefficients that centering changes, and the predictions it does not.
function CenteringTable({ model, centered, age }: CenteringTableProps) {
    const raw = model.fits?.full;
    const shifted = model.fits?.centered;
    const zero = centered ? MEAN : '0';
    const rows: [string, number | undefined, number | undefined, number, string][] = [
        ['β₀', raw?.b[0], shifted?.b[0], 2, `men's conditional mean at age ${zero}`],
        ['β₁', raw?.b[1], shifted?.b[1], 2, `slope of X at age ${zero}: women minus men`],
        ['β₂', raw?.b[2], shifted?.b[2], 3, 'slope of age for men'],
        ['β₃', raw?.b[3], shifted?.b[3], 3, 'change in the slope of X per year of age'],
    ];
    const prediction = (b: number[] | undefined, z: number) => (b ? b[0] + b[1] + (b[2] + b[3]) * z : undefined);
    const active = (isCentered: boolean) => (isCentered === centered ? 'bg-card font-bold' : '');

    return (
        <div className={`${CARD} overflow-x-auto`}>
            <table className={TABLE}>
                <caption className="sr-only">
                    The least-squares coefficients with age as recorded and with age centered at its mean
                </caption>
                <thead>
                    <tr>
                        <th scope="col" className="py-1 text-left font-normal text-ink-3">
                            coefficient
                        </th>
                        <th scope="col" className={`${HEAD} px-2 ${active(false)}`}>
                            Z = age
                        </th>
                        <th scope="col" className={`${HEAD} px-2 ${active(true)}`}>
                            Z = age − {MEAN}
                        </th>
                        <th scope="col" className="hidden py-1 pl-4 text-left font-normal text-ink-3 sm:table-cell">
                            meaning with the selected Z
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([name, plain, moved, digits, meaning]) => (
                        <tr key={name} className="border-t border-rule">
                            <th scope="row" className={ROW_NAME}>
                                {name}
                            </th>
                            <td className={`${CELL} px-2 ${active(false)}`}>{show(plain, digits)}</td>
                            <td className={`${CELL} px-2 ${active(true)}`}>{show(moved, digits)}</td>
                            <td className="hidden py-1 pl-4 text-left font-sans text-[13px] text-ink-2 sm:table-cell">
                                {meaning}
                            </td>
                        </tr>
                    ))}
                    <tr className="border-t-2 border-ink-3">
                        <th scope="row" className={ROW_NAME}>
                            women's conditional mean at age {age}
                        </th>
                        <td className={`${CELL} px-2 ${active(false)}`}>{show(prediction(raw?.b, age), 2)}</td>
                        <td className={`${CELL} px-2 ${active(true)}`}>
                            {show(prediction(shifted?.b, age - MEAN_AGE), 2)}
                        </td>
                        <td className="hidden py-1 pl-4 text-left font-sans text-[13px] text-ink-2 sm:table-cell">
                            the same from both fits
                        </td>
                    </tr>
                    <tr className="border-t border-rule">
                        <th scope="row" className={ROW_NAME}>
                            residual SD
                        </th>
                        <td className={`${CELL} px-2 ${active(false)}`}>{show(raw?.sigma, 2)}</td>
                        <td className={`${CELL} px-2 ${active(true)}`}>{show(shifted?.sigma, 2)}</td>
                        <td className="hidden py-1 pl-4 text-left font-sans text-[13px] text-ink-2 sm:table-cell">
                            the same from both fits
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
}

// The two estimates' spread across the simulated samples.
function EstimateTable({ estimates, size }: { estimates: Estimates | undefined; size: number }) {
    const percent = (share: number | undefined) =>
        share === undefined || Number.isNaN(share) ? '–' : `${Math.round(100 * share)}%`;
    const rows = [
        ['difference at the mean age', estimates?.atMean],
        ['change in the difference', estimates?.change],
    ] as const;

    return (
        <div className={`${CARD} overflow-x-auto`}>
            <table className={TABLE}>
                <caption className="pb-1 text-left font-sans text-[13px] text-ink-2">
                    Estimates in mmHg from {(estimates?.count ?? 0).toLocaleString('en-US')} simulated samples of{' '}
                    {size.toLocaleString('en-US')} people
                </caption>
                <thead>
                    <tr>
                        <th scope="col" />
                        <th scope="col" className={`${HEAD} px-2`}>
                            value in the model
                        </th>
                        <th scope="col" className={`${HEAD} px-2`}>
                            SD of estimates
                        </th>
                        <th scope="col" className={`${HEAD} pl-2`}>
                            samples whose 95% interval excludes zero
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([name, summary]) => (
                        <tr key={name} className="border-t border-rule">
                            <th scope="row" className={ROW_NAME}>
                                {name}
                            </th>
                            <td className={`${CELL} px-2`}>{show(summary?.truth, 2)}</td>
                            <td className={`${CELL} px-2`}>{summary?.values.length ? show(summary.sd, 2) : '–'}</td>
                            <td className={`${CELL} pl-2`}>{percent(summary?.excludesZero)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

interface ScaleTableProps {
    view: LogisticView | undefined;
    state: InteractionState;
    age: number;
}

// The same comparison on both scales at the marked age, and the average marginal effect of X.
function ScaleTable({ view, state, age }: ScaleTableProps) {
    const points = (value: number | undefined, digits = 1) =>
        value === undefined ? '…' : `${show(100 * value, digits)} points`;
    const signOf = (value: number) => (value > 0 ? 'positive' : value < 0 ? 'negative' : 'zero');
    const opposite = view !== undefined && state.g3 * view.at.differenceSlope < 0;

    return (
        <div className={`${CARD} overflow-x-auto`}>
            <table className={TABLE}>
                <caption className="pb-1 text-left font-sans text-[13px] text-ink-2">
                    Women minus men at age {age} on each scale
                </caption>
                <thead>
                    <tr>
                        <th scope="col" />
                        <th scope="col" className={`${HEAD} px-2`}>
                            log-odds
                        </th>
                        <th scope="col" className={`${HEAD} pl-2`}>
                            probability
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr className="border-t border-rule">
                        <th scope="row" className={ROW_NAME}>
                            difference at age {age}
                        </th>
                        <td className={`${CELL} px-2`}>{show(logOddsDifference(state, age), 2)}</td>
                        <td className={`${CELL} pl-2`}>{points(view?.at.difference)}</td>
                    </tr>
                    <tr className="border-t border-rule">
                        <th scope="row" className={ROW_NAME}>
                            change in the difference per year of age
                        </th>
                        <td className={`${CELL} px-2`}>
                            {show(state.g3, 3)} ({signOf(state.g3)})
                        </td>
                        <td className={`${CELL} pl-2`}>
                            {points(view?.at.differenceSlope, 2)}
                            {view && ` (${signOf(Number((100 * view.at.differenceSlope).toFixed(2)))})`}
                        </td>
                    </tr>
                </tbody>
            </table>
            {opposite && (
                <p className="text-[13px]">
                    At age {age} the two changes have opposite signs. The difference in log-odds is{' '}
                    {state.g3 > 0 ? 'rising' : 'falling'} with age while the difference in probability is{' '}
                    {state.g3 > 0 ? 'falling' : 'rising'}.
                </p>
            )}
            <table className={`${TABLE} mt-2`}>
                <caption className="pb-1 text-left font-sans text-[13px] text-ink-2">
                    Average marginal effect of X: the difference in probability between women and men averaged over the
                    participants' ages
                </caption>
                <tbody>
                    <tr className="border-t border-rule">
                        <th scope="row" className={ROW_NAME}>
                            all participants, ages {AGE_MIN} to {AGE_MAX}
                        </th>
                        <td className={CELL}>{points(view?.average.all)}</td>
                    </tr>
                    {(view?.average.groups ?? []).map((group) => (
                        <tr key={group.from} className="border-t border-rule">
                            <th scope="row" className={ROW_NAME}>
                                ages {group.from} to {group.to}
                            </th>
                            <td className={CELL}>{points(group.value)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
