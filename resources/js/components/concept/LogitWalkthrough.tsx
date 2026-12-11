import { Link } from '@inertiajs/react';
import { type ReactNode, useMemo, useState } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { Readout } from '@/components/viz/chart';
import { LatentFigure, LinePanels, LogisticCurve, ProbitFigure } from '@/components/viz/LogitCurves';
import { FitFigure } from '@/components/viz/LogitFit';
import { Hundred, LogitScales, formatProbability } from '@/components/viz/LogitScales';
import {
    CHALLENGER_FORECAST,
    COLDEST_FLIGHT,
    INTERCEPT,
    type Line,
    type LogitState,
    type Noise,
    OBSERVATIONS,
    O_RINGS,
    PROBIT_SCALE,
    SCALE,
    SLOPE,
    TEMPERATURE,
    X,
    fitLine,
    fixed,
    formatOdds,
    logOddsAt,
    logistic,
    logit,
    oddsOf,
    probabilityAt,
    simulate,
} from '@/lib/logit';
import type { Stats } from '@/lib/stats';

import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: LogitState;
    update: (change: Partial<LogitState>) => void;
    // The WASM engine, or undefined while it loads.
    stats: Stats | undefined;
    seed: number;
    newSeed: () => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

// The point that marks x in the charts of the line stops one unit short of
// the axis, so x + 1 stays on the chart.
const X_POINT = { min: X.min, max: X.max - 1, step: X.step };
const X_DOMAIN: [number, number] = [X.min, X.max];
const TEMPERATURE_DOMAIN: [number, number] = [TEMPERATURE.min, TEMPERATURE.max];

// A number for TeX, where a plain hyphen is typeset as a minus sign.
const tex = (value: number, places: number) => {
    if (!Number.isFinite(value)) return value > 0 ? String.raw`\infty` : String.raw`-\infty`;
    const text = value.toFixed(places);

    return Number(text) === 0 ? text.replace('-', '') : text;
};
const texOdds = (odds: number) => (Number.isFinite(odds) ? formatOdds(odds).replace(/,/g, '{,}') : String.raw`\infty`);
const signedChange = (value: number, places: number) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(places)}`;

// The logit, one idea per step: a probability, its odds, its log-odds, the
// logistic function that undoes the logit, a line on the log-odds scale, the
// meaning of its slope, the latent-variable view, the probit, a maximum
// likelihood fit to simulated data, and a fit to the shuttle O-ring data.
export function LogitWalkthrough({ state, update, stats, seed, newSeed, actions }: Props) {
    const { p, eta, intercept, slope, x, scale, n, temperature } = state;
    const line: Line = useMemo(() => ({ intercept, slope }), [intercept, slope]);
    // The iteration of the fit on show, or null for the last one.
    const [shown, setShown] = useState<number | null>(null);

    const odds = oddsOf(p);
    const filled = Math.round(100 * p);
    const point = Math.min(x, X_POINT.max);
    const here = { logOdds: logOddsAt(line, point), p: probabilityAt(line, point) };
    const next = { logOdds: logOddsAt(line, point + 1), p: probabilityAt(line, point + 1) };

    const sample = useMemo(() => stats && simulate(stats, line, n, seed), [stats, line, n, seed]);
    const fit = useMemo(() => stats && sample && fitLine(stats, sample), [stats, sample]);
    const fitted = fit && !('error' in fit) ? fit : undefined;
    const last = fitted ? fitted.path.length - 1 : 0;
    const iteration = Math.min(shown ?? last, last);
    const iterate = fitted?.path[iteration];

    const oRings = useMemo(() => {
        const result = stats && fitLine(stats, O_RINGS);

        return result && !('error' in result) ? result : undefined;
    }, [stats]);

    // A change to the data starts the fit's display over at its last iteration.
    const changeData = (change: Partial<LogitState>) => {
        setShown(null);
        update(change);
    };

    const lineControls = (onChange: (change: Partial<LogitState>) => void) => (
        <>
            <NumberControl
                label={INTERCEPT.label}
                value={intercept}
                min={INTERCEPT.min}
                max={INTERCEPT.max}
                step={INTERCEPT.step}
                format={(value) => fixed(value, 1)}
                onChange={(value) => onChange({ intercept: value })}
            />
            <NumberControl
                label={SLOPE.label}
                value={slope}
                min={SLOPE.min}
                max={SLOPE.max}
                step={SLOPE.step}
                format={(value) => fixed(value, 2)}
                onChange={(value) => onChange({ slope: value })}
            />
            <button
                type="button"
                className="btn"
                onClick={() => onChange({ intercept: INTERCEPT.default, slope: SLOPE.default })}
            >
                Reset
            </button>
        </>
    );

    const steps: Step[] = [
        {
            label: 'Probability',
            title: 'A probability is a number from 0 to 1',
            slots: {
                probability: formatProbability(p),
                filled,
            },
            body: (
                <>
                    <p>
                        A probability measures how likely an outcome is. It is 0 for an outcome that never happens and 1
                        for an outcome that always happens. An outcome with a probability of {formatProbability(p)}{' '}
                        happens in about {filled} of every 100 trials. The grid below fills {filled} of its 100 dots.
                    </p>
                    <p>
                        Drag the point on the line below to change the probability. The arrow keys move the point by
                        0.01.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <LogitScales p={p} onChange={(value) => update({ p: value })} scales={['probability']} />
                    <Hundred filled={filled} />
                </div>
            ),
        },
        {
            label: 'Odds',
            title: 'The odds are the probability divided by its complement',
            slots: {
                oddsSentence: Number.isFinite(odds)
                    ? `At a probability of ${formatProbability(p)} the odds are ${formatOdds(odds)}. The outcome happens ${formatOdds(odds)} times for each time it does not.`
                    : 'At a probability of 1 the divisor is 0 and the odds have no finite value.',
            },
            body: (
                <>
                    <p>
                        The odds of an outcome are its probability <Tex>p</Tex> divided by the probability{' '}
                        <Tex>1 - p</Tex> that it does not happen.{' '}
                        {Number.isFinite(odds)
                            ? `At a probability of ${formatProbability(p)} the odds are ${formatOdds(odds)}. The outcome happens ${formatOdds(odds)} times for each time it does not.`
                            : 'At a probability of 1 the divisor is 0 and the odds have no finite value.'}
                    </p>
                    <p>
                        Odds start at 0, equal 1 at a probability of 0.5, and have no upper limit. That scale is
                        asymmetric: probabilities below 0.5 are compressed between 0 and 1, while probabilities above
                        0.5 stretch from 1 to infinity. The blue point marks the complementary probability{' '}
                        <Tex>1 - p</Tex>, whose odds are the reciprocal of the odds of <Tex>p</Tex>.
                    </p>
                    <p>
                        Drag the point on either line below to see the same value as a probability and as odds. The gray
                        lines join each probability from 0.1 to 0.9 to its odds.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <LogitScales
                        p={p}
                        onChange={(value) => update({ p: value })}
                        scales={['probability', 'odds']}
                        complement
                    />
                    <Formula>
                        {Number.isFinite(odds)
                            ? String.raw`\text{odds} = \frac{p}{1 - p} = \frac{${formatProbability(p)}}{${formatProbability(1 - p)}} = ${texOdds(odds)}`
                            : String.raw`\text{odds} = \frac{p}{1 - p} \to \infty \quad \text{as } p \to 1`}
                    </Formula>
                    <ComplementTable p={p} />
                    <Hundred filled={filled} />
                </div>
            ),
        },
        {
            label: 'Log-odds',
            title: 'The logit is the logarithm of the odds',
            slots: {
                logitSentence:
                    p > 0 && p < 1
                        ? `At a probability of ${formatProbability(p)} the odds are ${formatOdds(odds)} and the logit is ${fixed(logit(p), 3)}.`
                        : `At a probability of ${p} the logit has no finite value.`,
            },
            body: (
                <>
                    <p>
                        The logit of a probability is the natural logarithm of its odds. The same quantity is called the
                        log-odds.{' '}
                        {p > 0 && p < 1
                            ? `At a probability of ${formatProbability(p)} the odds are ${formatOdds(odds)} and the logit is ${fixed(logit(p), 3)}.`
                            : `At a probability of ${p} the logit has no finite value.`}
                    </p>
                    <p>
                        Taking the natural logarithm removes both the lower limit and the asymmetry at once. Log-odds
                        run from negative infinity to positive infinity, equal 0 at a probability of 0.5, and are
                        negative below 0.5 and positive above it. They are also symmetric: the logit of <Tex>1 - p</Tex>{' '}
                        has the same magnitude as the logit of <Tex>p</Tex> with the opposite sign.
                    </p>
                    <p>
                        Berkson coined the term logit in 1944 by analogy with the probit. Bliss had introduced probit as
                        short for “probability unit” <Cite id="cramer2003" />.
                    </p>
                    <p>
                        Drag the point on any of the three lines below to see the same value as a probability, odds, and
                        log-odds.
                    </p>
                </>
            ),
            sources: ['cramer2003'],
            figure: (
                <div className="flex flex-col gap-4">
                    <LogitScales
                        p={p}
                        onChange={(value) => update({ p: value })}
                        scales={['probability', 'odds', 'logOdds']}
                        complement
                    />
                    <Formula>
                        {p > 0 && p < 1
                            ? String.raw`\operatorname{logit}(p) = \ln\frac{p}{1 - p} = \ln\frac{${formatProbability(p)}}{${formatProbability(1 - p)}} = \ln(${texOdds(odds)}) = ${tex(logit(p), 3)}`
                            : String.raw`\operatorname{logit}(p) = \ln\frac{p}{1 - p} \to ${p === 0 ? '-' : ''}\infty \quad \text{as } p \to ${p}`}
                    </Formula>
                    <ComplementTable p={p} logOdds />
                </div>
            ),
        },
        {
            label: 'Logistic function',
            title: 'The logistic function converts log-odds back to a probability',
            body: (
                <>
                    <p>
                        Two steps undo the logit and recover a probability. Taking the exponential of the log-odds gives
                        back the odds, and dividing the odds by 1 plus the odds returns the probability. Together those
                        two steps form the logistic function (also called the inverse logit). The Greek letter{' '}
                        <Tex>\eta</Tex> (eta) below stands for a value on the log-odds scale.
                    </p>
                    <p>
                        The logistic function accepts any number and returns a probability between 0 and 1. Its graph is
                        an S-shaped curve. Verhulst named the function in 1845 in a model of population growth{' '}
                        <Cite id="cramer2003" />.
                    </p>
                    <p>Drag the point along the curve below to see the probability at each value of the log-odds.</p>
                </>
            ),
            sources: ['cramer2003'],
            figure: (
                <div className="flex flex-col gap-4">
                    <LogisticCurve eta={eta} onChange={(value) => update({ eta: value })} />
                    <Formula>
                        {String.raw`p = \frac{e^{\eta}}{1 + e^{\eta}} = \frac{1}{1 + e^{-\eta}}`}
                        {String.raw`e^{${tex(eta, 1)}} = ${texOdds(Math.exp(eta))}, \qquad p = \frac{${texOdds(Math.exp(eta))}}{1 + ${texOdds(Math.exp(eta))}} = ${tex(logistic(eta), 4)}`}
                    </Formula>
                </div>
            ),
        },
        {
            label: 'A line on the log-odds scale',
            title: 'Logistic regression is a straight line on the log-odds scale',
            body: (
                <>
                    <p>
                        Logistic regression models how the probability of a binary outcome changes with a predictor{' '}
                        <Tex>x</Tex>. It assumes that the log-odds follow a straight line,{' '}
                        <Tex>\beta_0 + \beta_1 x</Tex>, called the linear predictor. The intercept <Tex>\beta_0</Tex> is
                        the log-odds when <Tex>x = 0</Tex>, and the slope <Tex>\beta_1</Tex> is the change in log-odds
                        for each one-unit increase in <Tex>x</Tex>.
                    </p>
                    <p>
                        A straight line fit directly on the probability scale would eventually fall below 0 or rise
                        above 1. Fitting the line on the unbounded log-odds scale avoids that problem, and the logistic
                        function maps every point on the line back to a valid probability between 0 and 1. The straight
                        line in the first chart below therefore becomes an S-shaped curve in the second. The logit is
                        called the link function because it connects the outcome probability to the linear predictor.
                    </p>
                    <p>
                        Use “Intercept” and “Slope” below to move the line. Drag the point on either chart to see the
                        log-odds and the probability at one value of <Tex>x</Tex>.
                    </p>
                </>
            ),
            controls: lineControls(update),
            figure: (
                <div className="flex flex-col gap-4">
                    <LinePanels
                        line={line}
                        x={point}
                        onX={(value) => update({ x: value })}
                        domain={X_DOMAIN}
                        limits={X_POINT}
                    />
                    <Formula>
                        {String.raw`\eta = \beta_0 + \beta_1 x = ${tex(intercept, 1)} + (${tex(slope, 2)})(${tex(point, 1)}) = ${tex(here.logOdds, 2)}`}
                        {String.raw`p = \frac{1}{1 + e^{-\eta}} = \frac{1}{1 + e^{${tex(-here.logOdds, 2)}}} = ${tex(here.p, 4)}`}
                    </Formula>
                </div>
            ),
        },
        {
            label: 'The slope',
            title: 'The slope adds to the log-odds and multiplies the odds',
            slots: {
                slopeBullets: (
                    <ul className="flex list-disc flex-col gap-1 pl-5">
                        <li>
                            It adds <Tex>{`\\beta_1 = ${tex(slope, 2)}`}</Tex> to the log-odds at every value of{' '}
                            <Tex>x</Tex>.
                        </li>
                        <li>
                            It multiplies the odds by <Tex>{`e^{\\beta_1} = ${texOdds(Math.exp(slope))}`}</Tex> at every
                            value of <Tex>x</Tex>. This multiplier is called the odds ratio.
                        </li>
                        <li>
                            It changes the probability by an amount that depends on <Tex>x</Tex>. From{' '}
                            <Tex>{`x = ${tex(point, 1)}`}</Tex> to <Tex>{`x = ${tex(point + 1, 1)}`}</Tex> the
                            probability changes by {signedChange(next.p - here.p, 4)}.
                        </li>
                    </ul>
                ),
                divideByFourTex: <Tex>{`\\beta_1 / 4 = ${tex(slope / 4, 4)}`}</Tex>,
            },
            body: (
                <>
                    <p>
                        A one-unit increase in <Tex>x</Tex> acts differently on each of the three scales: it adds to the
                        log-odds, multiplies the odds by a constant factor, and shifts the probability by an amount that
                        depends on where you start.
                    </p>
                    <ul className="flex list-disc flex-col gap-1 pl-5">
                        <li>
                            It adds <Tex>{`\\beta_1 = ${tex(slope, 2)}`}</Tex> to the log-odds at every value of{' '}
                            <Tex>x</Tex>.
                        </li>
                        <li>
                            It multiplies the odds by <Tex>{`e^{\\beta_1} = ${texOdds(Math.exp(slope))}`}</Tex> at every
                            value of <Tex>x</Tex>. This multiplier is called the odds ratio.
                        </li>
                        <li>
                            It changes the probability by an amount that depends on <Tex>x</Tex>. From{' '}
                            <Tex>{`x = ${tex(point, 1)}`}</Tex> to <Tex>{`x = ${tex(point + 1, 1)}`}</Tex> the
                            probability changes by {signedChange(next.p - here.p, 4)}.
                        </li>
                    </ul>
                    <p>
                        The slope of the probability curve at any point is <Tex>\beta_1 p(1 - p)</Tex>. Because{' '}
                        <Tex>p(1 - p)</Tex> reaches its maximum of 1/4 at <Tex>p = 0.5</Tex>, the curve is steepest in
                        the middle, where its slope is <Tex>{`\\beta_1 / 4 = ${tex(slope / 4, 4)}`}</Tex> (known as the
                        divide-by-4 rule for an upper bound on the probability change). The curve flattens as the
                        probability nears 0 or 1.
                    </p>
                    <p>
                        Drag the point on either chart below to move <Tex>x</Tex>. The table lists the three scales at{' '}
                        <Tex>x</Tex> and at <Tex>x + 1</Tex>. A related topic is the{' '}
                        <Link
                            href="/concepts/odds-ratio-collapsibility"
                            className="text-series-1 underline underline-offset-2"
                        >
                            collapsibility of odds ratios
                        </Link>
                        .
                    </p>
                </>
            ),
            controls: lineControls(update),
            figure: (
                <div className="flex flex-col gap-4">
                    <LinePanels
                        line={line}
                        x={point}
                        onX={(value) => update({ x: value })}
                        domain={X_DOMAIN}
                        limits={X_POINT}
                        unit
                    />
                    <SlopeTable x={point} here={here} next={next} />
                    <Formula>
                        {String.raw`\frac{dp}{dx} = \beta_1\, p(1 - p) = (${tex(slope, 2)})(${tex(here.p, 4)})(${tex(1 - here.p, 4)}) = ${tex(slope * here.p * (1 - here.p), 4)} \quad \text{at } x = ${tex(point, 1)}`}
                    </Formula>
                </div>
            ),
        },
        {
            label: 'Latent variable',
            title: 'A latent variable with logistic noise gives the same model',
            body: (
                <>
                    <p>
                        A second way to understand logistic regression uses a latent variable: an underlying continuous
                        quantity that is never observed directly. The latent score <Tex>Y^*</Tex> equals the linear
                        predictor <Tex>\eta</Tex> plus random noise <Tex>\varepsilon</Tex>. The observed outcome{' '}
                        <Tex>Y</Tex> is 1 whenever <Tex>Y^*</Tex> crosses 0 and 0 otherwise.
                    </p>
                    <p>
                        The first chart below shows the distribution of <Tex>Y^*</Tex> at one value of <Tex>\eta</Tex>,
                        with the shaded area to the right of 0 giving the probability that <Tex>Y = 1</Tex>. When the
                        noise follows the standard logistic distribution, that area equals the logistic function of{' '}
                        <Tex>\eta</Tex>. The logistic function is the cumulative distribution function (CDF) of the
                        standard logistic distribution, giving the probability that a random draw falls at or below a
                        given threshold.
                    </p>
                    <p>
                        Drag either chart below to change <Tex>\eta</Tex>. The second chart plots the shaded area at
                        each <Tex>\eta</Tex>. Click “Normal” below to give the noise a standard normal distribution. The
                        area then follows the normal cumulative distribution function. This model is called probit
                        regression.
                    </p>
                </>
            ),
            controls: <NoiseControl noise={state.noise} onChange={(noise) => update({ noise })} ready={!!stats} />,
            figure: (
                <div className="flex flex-col gap-4">
                    <LatentFigure
                        eta={eta}
                        onChange={(value) => update({ eta: value })}
                        noise={state.noise}
                        stats={stats}
                    />
                    <Formula>
                        {String.raw`Y^* = \eta + \varepsilon, \qquad Y = 1 \text{ when } Y^* > 0`}
                        {state.noise === 'normal' && stats
                            ? String.raw`P(Y = 1) = P(\varepsilon > -\eta) = \Phi(\eta) = \Phi(${tex(eta, 1)}) = ${tex(stats.normal_cdf_grid(new Float64Array([eta]))[0], 4)}`
                            : String.raw`P(Y = 1) = P(\varepsilon > -\eta) = \frac{1}{1 + e^{-\eta}} = \frac{1}{1 + e^{${tex(-eta, 1)}}} = ${tex(logistic(eta), 4)}`}
                    </Formula>
                </div>
            ),
        },
        {
            label: 'Probit',
            title: 'The logistic and normal curves nearly coincide after rescaling',
            slots: {
                probitScale: PROBIT_SCALE,
                probitB0: <Tex>{`\\beta_0 / ${PROBIT_SCALE}`}</Tex>,
                probitB1: <Tex>{`\\beta_1 / ${PROBIT_SCALE}`}</Tex>,
            },
            body: (
                <>
                    <p>
                        Probit regression replaces the logistic function with the standard normal cumulative
                        distribution function <Tex>\Phi</Tex>. Both curves share the same S shape, but the logistic
                        distribution has slightly wider tails, giving the two curves different widths. Dividing{' '}
                        <Tex>\eta</Tex> by a scale factor <Tex>s</Tex> before applying <Tex>\Phi</Tex> rescales the
                        normal curve so you can compare them directly.
                    </p>
                    <p>
                        The scale factor {PROBIT_SCALE} minimizes the largest difference between the two curves{' '}
                        <Cite id="camilli1994" />. At that value the curves differ by less than 0.0095 at every{' '}
                        <Tex>\eta</Tex>. A probit model with coefficients <Tex>{`\\beta_0 / ${PROBIT_SCALE}`}</Tex> and{' '}
                        <Tex>{`\\beta_1 / ${PROBIT_SCALE}`}</Tex> therefore gives nearly the same probabilities as a
                        logistic regression with coefficients <Tex>\beta_0</Tex> and <Tex>\beta_1</Tex>.
                    </p>
                    <p>
                        Use “Scale” below to change <Tex>s</Tex>. The second chart shows the difference between the two
                        curves.
                    </p>
                </>
            ),
            sources: ['camilli1994'],
            controls: (
                <NumberControl
                    label={SCALE.label}
                    value={scale}
                    min={SCALE.min}
                    max={SCALE.max}
                    step={SCALE.step}
                    presets={[1, PROBIT_SCALE]}
                    format={(value) => value.toFixed(3)}
                    onChange={(value) => update({ scale: value })}
                />
            ),
            figure: <ProbitFigure scale={scale} stats={stats} />,
        },
        {
            label: 'Maximum likelihood',
            title: 'Maximum likelihood chooses the line that makes the data most probable',
            slots: {
                observationCount: n.toLocaleString(),
                interceptValue: fixed(intercept, 1),
                slopeValue: fixed(slope, 2),
            },
            body: (
                <>
                    <p>
                        Data for a logistic regression are outcomes of 0 and 1. The {n.toLocaleString()} observations
                        below are simulated from the line with intercept {fixed(intercept, 1)} and slope{' '}
                        {fixed(slope, 2)}. Each small dot is one observation. It is above the chart when the outcome is
                        1 and below the chart when the outcome is 0.
                    </p>
                    <p>
                        The likelihood of a candidate line is the probability it assigns to the observed outcomes. Each
                        outcome of 1 contributes its predicted probability <Tex>p</Tex> and each outcome of 0
                        contributes <Tex>1 - p</Tex>. Multiplying those probabilities across all observations gives the
                        likelihood, and taking the logarithm turns that product of small numbers into a sum called the
                        log-likelihood. Maximum likelihood chooses the intercept and slope that maximize the
                        log-likelihood. Because there is no closed-form formula, the fit uses an iterative algorithm
                        (iteratively reweighted least squares) that starts from a flat probability of 0.5 and fits a
                        weighted least-squares line on the log-odds scale at each step until the log-likelihood stops
                        improving.
                    </p>
                    <p>
                        The blue circles are the observed proportion of 1s among the observations in each tenth of the{' '}
                        <Tex>x</Tex> axis. A bin whose outcomes are all 0 or all 1 has no finite log-odds and is missing
                        from the second chart. The estimates differ from the true values because the sample is random.
                        Each standard error estimates how much its estimate varies{' '}
                        <Link
                            href="/concepts/sampling-distributions/averages#sample-size"
                            className="text-series-1 underline underline-offset-2"
                        >
                            from sample to sample
                        </Link>
                        .
                    </p>
                    <p>
                        Click “First iteration” and then “Next iteration” below to follow the fit. Click “New sample” to
                        simulate another data set from the same line.
                    </p>
                </>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">{lineControls(changeData)}</div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <NumberControl
                            label={OBSERVATIONS.label}
                            value={n}
                            min={OBSERVATIONS.min}
                            max={OBSERVATIONS.max}
                            log
                            presets={OBSERVATIONS.presets}
                            onChange={(value) => changeData({ n: value })}
                        />
                        <button
                            type="button"
                            className="btn"
                            onClick={() => {
                                setShown(null);
                                newSeed();
                            }}
                        >
                            New sample
                        </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <button type="button" className="btn" onClick={() => setShown(0)} disabled={!fitted}>
                            First iteration
                        </button>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setShown(Math.min(last, iteration + 1))}
                            disabled={!fitted || iteration >= last}
                        >
                            Next iteration
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => setShown(null)}
                            disabled={!fitted || iteration >= last}
                        >
                            Last iteration
                        </button>
                    </div>
                </div>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <FitFigure
                        data={sample ?? EMPTY}
                        domain={X_DOMAIN}
                        xTicks={[0, 2, 4, 6, 8, 10]}
                        xLabel="x"
                        logOddsDomain={[-8, 8]}
                        logOddsTicks={[-8, -4, 0, 4, 8]}
                        bins={{ lo: X.min, hi: X.max, count: 10 }}
                        fit={iterate}
                        truth={line}
                        unit="observation"
                    />
                    {fit && 'error' in fit && (
                        <Notice>
                            Every outcome in this sample is the same. No line can be fitted. Click “New sample” or
                            change the line.
                        </Notice>
                    )}
                    {fitted && !fitted.converged && (
                        <Notice>
                            The estimates did not converge. One value of x separates every 0 from every 1 in this
                            sample. The log-likelihood then keeps increasing as the slope grows. No maximum exists.
                        </Notice>
                    )}
                    {fitted && iterate && (
                        <>
                            <Readout
                                items={[
                                    ['iteration', `${iteration} of ${last}`],
                                    ['log-likelihood', fixed(iterate.logLikelihood, 3)],
                                ]}
                            />
                            <EstimateTable
                                rows={[
                                    ['Intercept', intercept, iterate.intercept, fitted.seIntercept],
                                    ['Slope', slope, iterate.slope, fitted.seSlope],
                                ]}
                                final={iteration === last && fitted.converged}
                            />
                        </>
                    )}
                    <Formula>
                        {String.raw`\ell(\beta_0, \beta_1) = \sum_{i=1}^{n} \bigl[\, y_i \ln p_i + (1 - y_i) \ln(1 - p_i) \,\bigr], \qquad p_i = \frac{1}{1 + e^{-(\beta_0 + \beta_1 x_i)}}`}
                    </Formula>
                </div>
            ),
        },
        {
            label: 'O-ring data',
            title: 'O-ring thermal distress was more frequent on colder shuttle launches',
            slots: {
                oRingFitSummary: oRings ? (
                    <>
                        The fitted line is {fixed(oRings.intercept, 2)} {oRings.slope < 0 ? '−' : '+'}{' '}
                        {Math.abs(oRings.slope).toFixed(3)} × temperature on the log-odds scale. Each additional degree
                        Fahrenheit multiplies the odds of thermal distress by {Math.exp(oRings.slope).toFixed(3)}. The
                        fitted probability is 0.5 at {(-oRings.intercept / oRings.slope).toFixed(1)} °F. The estimates
                        are uncertain with 23 flights. The standard error of the slope is {oRings.seSlope.toFixed(3)}.
                    </>
                ) : (
                    'The fitted line is being computed.'
                ),
                challengerForecast: CHALLENGER_FORECAST,
                coldestFlight: COLDEST_FLIGHT,
                challengerProbSentence: oRings
                    ? `The fitted probability of thermal distress at ${CHALLENGER_FORECAST} °F is ${probabilityAt(oRings, CHALLENGER_FORECAST).toFixed(4)}.`
                    : '',
                extrapolationGap: COLDEST_FLIGHT - CHALLENGER_FORECAST,
            },
            body: (
                <>
                    <p>
                        The space shuttle Challenger exploded on January 28, 1986, after a field joint failed on a solid
                        rocket booster. Each of the six field joints is sealed by a primary and a secondary O-ring. The
                        data below cover the 23 shuttle flights before Challenger <Cite id="draper1993" />. Each flight
                        record gives the launch temperature and whether at least one primary O-ring showed thermal
                        distress (erosion or blowby), coded as 1 for distress and 0 otherwise. Each small dot is one
                        flight.
                    </p>
                    <p>
                        {oRings ? (
                            <>
                                The fitted line is {fixed(oRings.intercept, 2)} {oRings.slope < 0 ? '−' : '+'}{' '}
                                {Math.abs(oRings.slope).toFixed(3)} × temperature on the log-odds scale. Each additional
                                degree Fahrenheit multiplies the odds of thermal distress by{' '}
                                {Math.exp(oRings.slope).toFixed(3)}. The fitted probability is 0.5 at{' '}
                                {(-oRings.intercept / oRings.slope).toFixed(1)} °F. The estimates are uncertain with 23
                                flights. The standard error of the slope is {oRings.seSlope.toFixed(3)}.
                            </>
                        ) : (
                            'The fitted line is being computed.'
                        )}
                    </p>
                    <p>
                        The temperature at the Challenger launch was forecast to be {CHALLENGER_FORECAST} °F. No earlier
                        launch was below {COLDEST_FLIGHT} °F <Cite id="draper1993" />.{' '}
                        {oRings &&
                            `The fitted probability of thermal distress at ${CHALLENGER_FORECAST} °F is ${probabilityAt(oRings, CHALLENGER_FORECAST).toFixed(4)}. `}
                        That value extrapolates {COLDEST_FLIGHT - CHALLENGER_FORECAST} °F below the coldest earlier
                        launch. It assumes that the log-odds stay on the same line there. The curve is dashed where it
                        extrapolates.
                    </p>
                    <p>
                        Drag the point on either chart below to see the fitted log-odds, odds, and probability at each
                        temperature.
                    </p>
                </>
            ),
            sources: ['draper1993'],
            figure: (
                <div className="flex flex-col gap-4">
                    <FitFigure
                        data={O_RINGS}
                        domain={TEMPERATURE_DOMAIN}
                        xTicks={[30, 40, 50, 60, 70, 80]}
                        xLabel="launch temperature (°F)"
                        logOddsDomain={[-6, 9]}
                        logOddsTicks={[-6, -3, 0, 3, 6, 9]}
                        bins={{ lo: 50, hi: 85, count: 7 }}
                        fit={oRings}
                        observedFrom={COLDEST_FLIGHT}
                        marker={{
                            x: temperature,
                            onChange: (value) => update({ temperature: value }),
                            limits: TEMPERATURE,
                            name: 'temperature',
                        }}
                        unit="flight"
                    />
                    {oRings && (
                        <>
                            <Readout
                                items={[
                                    ['temperature', `${temperature} °F`],
                                    ['log-odds', fixed(logOddsAt(oRings, temperature), 3)],
                                    ['odds', formatOdds(Math.exp(logOddsAt(oRings, temperature)))],
                                    ['probability', probabilityAt(oRings, temperature).toFixed(4)],
                                ]}
                            />
                            <EstimateTable
                                rows={[
                                    ['Intercept', null, oRings.intercept, oRings.seIntercept],
                                    ['Slope (per °F)', null, oRings.slope, oRings.seSlope],
                                ]}
                                final
                            />
                        </>
                    )}
                </div>
            ),
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={(step) => update({ step })} actions={actions} />;
}

const EMPTY = { x: new Float64Array(0), y: new Float64Array(0) };

// One or more formulas with live numbers, each on its own line.
function Formula({ children }: { children: string | (string | false)[] }) {
    const lines = (Array.isArray(children) ? children : [children]).filter((line): line is string => !!line);

    return (
        <div className="flex flex-col gap-3 overflow-x-auto rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink">
            {lines.map((line, i) => (
                <Tex key={i} display>
                    {line}
                </Tex>
            ))}
        </div>
    );
}

function Notice({ children }: { children: ReactNode }) {
    return (
        <p className="rounded-2xl border-2 border-gold bg-paper-2 px-4 py-2.5 text-[15px] text-ink-2" role="status">
            {children}
        </p>
    );
}

const CELL = 'px-3 py-1.5 text-right font-mono tabular-nums';
const HEAD = 'px-3 py-1.5 text-right font-semibold';

// A probability and its complement on each scale.
function ComplementTable({ p, logOdds = false }: { p: number; logOdds?: boolean }) {
    const rows: [string, (value: number) => string][] = [
        ['Probability', formatProbability],
        ['Odds', (value) => formatOdds(oddsOf(value))],
    ];
    if (logOdds) rows.push(['Log-odds', (value) => fixed(logit(value), 3)]);

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="sr-only">A probability and its complement on each scale</caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <td />
                        <th scope="col" className={HEAD}>
                            <Tex>p</Tex> <Mark color="bg-series-2" />
                        </th>
                        <th scope="col" className={HEAD}>
                            <Tex>1 - p</Tex> <Mark color="bg-series-1" />
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, format]) => (
                        <tr key={label} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {label}
                            </th>
                            <td className={CELL}>{format(p)}</td>
                            <td className={CELL}>{format(1 - p)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function Mark({ color }: { color: string }) {
    return <span className={`inline-block size-2.5 rounded-full border border-ink ${color}`} aria-hidden="true" />;
}

interface Scales {
    logOdds: number;
    p: number;
}

// The three scales at x and at x + 1, with the change between them.
function SlopeTable({ x, here, next }: { x: number; here: Scales; next: Scales }) {
    const oddsHere = Math.exp(here.logOdds);
    const oddsNext = Math.exp(next.logOdds);

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="sr-only">Log-odds, odds, and probability at x and at x + 1</caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <td />
                        <th scope="col" className={HEAD}>
                            <Tex>{`x = ${x.toFixed(1)}`}</Tex>
                        </th>
                        <th scope="col" className={HEAD}>
                            <Tex>{`x = ${(x + 1).toFixed(1)}`}</Tex>
                        </th>
                        <th scope="col" className={HEAD}>
                            Change
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr className="border-b border-rule/50">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                            Log-odds
                        </th>
                        <td className={CELL}>{fixed(here.logOdds, 3)}</td>
                        <td className={CELL}>{fixed(next.logOdds, 3)}</td>
                        <td className={CELL}>{signedChange(next.logOdds - here.logOdds, 3)}</td>
                    </tr>
                    <tr className="border-b border-rule/50">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                            Odds
                        </th>
                        <td className={CELL}>{formatOdds(oddsHere)}</td>
                        <td className={CELL}>{formatOdds(oddsNext)}</td>
                        <td className={CELL}>× {formatOdds(oddsNext / oddsHere)}</td>
                    </tr>
                    <tr className="border-b border-rule/50">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                            Probability
                        </th>
                        <td className={CELL}>{here.p.toFixed(4)}</td>
                        <td className={CELL}>{next.p.toFixed(4)}</td>
                        <td className={CELL}>{signedChange(next.p - here.p, 4)}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
}

interface EstimateTableProps {
    // Each row: a label, the true value (null when unknown), the estimate, and its standard error.
    rows: [label: string, truth: number | null, estimate: number, se: number][];
    // Standard errors belong to the final estimates, so earlier iterations leave them out.
    final: boolean;
}

function EstimateTable({ rows, final }: EstimateTableProps) {
    const known = rows.some(([, truth]) => truth !== null);

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="sr-only">Estimates of the intercept and slope</caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <td />
                        {known && (
                            <th scope="col" className={HEAD}>
                                True value
                            </th>
                        )}
                        <th scope="col" className={HEAD}>
                            Estimate
                        </th>
                        <th scope="col" className={HEAD}>
                            Standard error
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, truth, estimate, se]) => (
                        <tr key={label} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {label}
                            </th>
                            {known && <td className={CELL}>{truth === null ? '' : fixed(truth, 2)}</td>}
                            <td className={CELL}>{fixed(estimate, 3)}</td>
                            <td className={CELL}>{final && Number.isFinite(se) ? se.toFixed(3) : '–'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

interface NoiseControlProps {
    noise: Noise;
    onChange: (noise: Noise) => void;
    // The normal distribution comes from the engine, which loads after the page.
    ready: boolean;
}

function NoiseControl({ noise, onChange, ready }: NoiseControlProps) {
    const options: [Noise, string][] = [
        ['logistic', 'Logistic'],
        ['normal', 'Normal'],
    ];

    return (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Distribution of the noise">
            <span className="pr-1 text-sm font-semibold text-ink-2">Noise</span>
            {options.map(([id, label]) => (
                <button
                    key={id}
                    type="button"
                    aria-pressed={noise === id}
                    disabled={id === 'normal' && !ready}
                    onClick={() => onChange(id)}
                    className={`rounded-full border-2 px-3 py-0.5 text-sm font-semibold disabled:opacity-50 ${noise === id ? 'border-ink bg-ink text-card' : 'border-rule bg-card text-ink-2 hover:border-ink-3'}`}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}
