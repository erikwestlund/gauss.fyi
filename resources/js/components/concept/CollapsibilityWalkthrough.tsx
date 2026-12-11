import { type ReactNode, useMemo } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { EstimateHistograms, type EstimateSeries } from '@/components/viz/EstimateHistograms';
import { MeasureLines } from '@/components/viz/MeasureLines';
import { OddsFigure, type OddsGroup } from '@/components/viz/OddsFigure';
import { OddsRatioScale } from '@/components/viz/OddsRatioScale';
import { ProbabilityCurves } from '@/components/viz/ProbabilityCurves';
import { StratumPanel } from '@/components/viz/StratumPanel';
import {
    BIOMARKER_ODDS_RATIO,
    type CollapsibilityState,
    DRUG_ODDS_RATIO,
    DRUG_SHARE,
    type Effect,
    type Exact,
    PREVALENCE,
    PROBABILITY,
    STRATA,
    TABLE_SIZE,
    TRIAL_SIZE,
    TRIALS,
    defaultCollapsibilityState,
    isPublishedExample,
    odds,
    percent,
    points,
    ratio,
} from '@/lib/collapsibility';

import type { CollapsibilityRun, TrialEstimates } from './useCollapsibilityRun';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: CollapsibilityState;
    update: (change: Partial<CollapsibilityState>) => void;
    run: CollapsibilityRun;
    onNewTrials: () => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

// The noncollapsibility of the odds ratio, one idea per step: odds and odds
// ratios, a randomized trial with two subgroups, the pooled table, the risk
// difference and risk ratio for comparison, the averaged logistic curves that
// explain the gap, confounding as a separate change, estimates from simulated
// trials, and the hazard ratio.
export function CollapsibilityWalkthrough({ state, update, run, onNewTrials, actions }: Props) {
    const { randomized, confounded, extremes, curves, estimates } = run;
    const { orX, orZ, drugShare, size } = state;
    const published = isPublishedExample(state);

    const groups: [OddsGroup, OddsGroup] = [
        { label: 'Group A', probability: state.probabilityA / 100, color: 'series-1' },
        { label: 'Group B', probability: state.probabilityB / 100, color: 'series-2' },
    ];
    const [oddsA, oddsB] = groups.map((group) => odds(group.probability));

    const conditional = show(randomized?.strata[0].oddsRatio);
    const marginal = show(randomized?.marginal.oddsRatio);
    const summary = useMemo(() => summarize(estimates), [estimates]);
    const domain = randomized ? histogramDomain(randomized, size) : undefined;
    const series: [EstimateSeries, EstimateSeries] | undefined = randomized && [
        {
            title: 'Logistic regression on treatment alone',
            target: { label: 'marginal odds ratio', oddsRatio: randomized.marginal.oddsRatio },
            color: 'gold',
        },
        {
            title: 'Logistic regression on treatment and the biomarker',
            target: { label: 'conditional odds ratio', oddsRatio: randomized.strata[0].oddsRatio },
            color: 'series-3',
        },
    ];

    const example = (
        <button
            type="button"
            className="btn"
            onClick={() => {
                const { orX, orZ } = defaultCollapsibilityState();
                update({ orX, orZ });
            }}
            disabled={published}
        >
            Restore the FDA example
        </button>
    );
    const drugControl = (
        <NumberControl
            label="Odds ratio for the drug"
            value={orX}
            min={DRUG_ODDS_RATIO.min}
            max={DRUG_ODDS_RATIO.max}
            log
            onChange={(orX) => update({ orX })}
        />
    );
    const biomarkerControl = (
        <NumberControl
            label="Odds ratio for the biomarker"
            value={orZ}
            min={BIOMARKER_ODDS_RATIO.min}
            max={BIOMARKER_ODDS_RATIO.max}
            log
            onChange={(orZ) => update({ orZ })}
        />
    );

    const steps: Step[] = [
        {
            label: 'Odds and odds ratios',
            title: 'Odds are a probability divided by its complement',
            body: (
                <>
                    <p>
                        The odds of an outcome equal the probability that it occurs divided by the probability that it
                        does not (its complement). A probability of 20% gives odds of 0.20 / 0.80 = 0.25. A probability
                        of 80% gives odds of 0.80 / 0.20 = 4.0. Odds are close to the probability when the probability
                        is small. They grow much faster than the probability as it approaches 100%.
                    </p>
                    <p>
                        An odds ratio compares two groups. It is the odds in one group divided by the odds in the other.
                        Use “Probability in group A” and “Probability in group B” below to see how the odds and the odds
                        ratio change.
                    </p>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <OddsFigure groups={groups} />
                    <Card>
                        <Tex className="text-[17px] leading-relaxed text-ink">
                            {String.raw`\text{odds} = \frac{p}{1 - p} \qquad \text{odds ratio} = \frac{\text{odds in group B}}{\text{odds in group A}}`}
                        </Tex>
                        <p>
                            The odds are {ratio(oddsA)} in group A and {ratio(oddsB)} in group B. The odds ratio is{' '}
                            {ratio(oddsB)} / {ratio(oddsA)} ={' '}
                            <strong className="text-ink">{ratio(oddsB / oddsA)}</strong>. The ratio of the two
                            probabilities is {ratio(groups[1].probability / groups[0].probability)}.
                        </p>
                    </Card>
                </div>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <NumberControl
                        label="Probability in group A"
                        value={state.probabilityA}
                        min={PROBABILITY.min}
                        max={PROBABILITY.max}
                        format={(value) => `${value}%`}
                        onChange={(probabilityA) => update({ probabilityA })}
                    />
                    <NumberControl
                        label="Probability in group B"
                        value={state.probabilityB}
                        min={PROBABILITY.min}
                        max={PROBABILITY.max}
                        format={(value) => `${value}%`}
                        onChange={(probabilityB) => update({ probabilityB })}
                    />
                </div>
            ),
        },
        {
            label: 'Two subgroups',
            title: 'The drug has the same odds ratio in both subgroups',
            slots: {
                conditionalOr: conditional,
                tableSize: TABLE_SIZE.toLocaleString(),
                editedNotice: <Edited published={published} />,
            },
            body: (
                <>
                    <p>
                        The example is a hypothetical trial from guidance by the US Food and Drug Administration (FDA){' '}
                        <Cite id="fda2023" />. Half of the participants are positive for a biomarker (a measured
                        biological trait) and half are negative. A baseline variable recorded for each participant
                        besides the treatment and the outcome is called a covariate. The biomarker is the covariate
                        here. Each participant is assigned to a new drug or a placebo at random. Both treatment groups
                        are therefore expected to be 50% biomarker-positive. The outcome is treatment success.
                    </p>
                    <p>
                        Success is more likely for biomarker-positive participants on either treatment. Within each
                        subgroup the odds of success on the new drug are {conditional} times the odds on the placebo. An
                        odds ratio calculated within a subgroup is called a conditional odds ratio.
                    </p>
                    <p>
                        Each chart below shows one subgroup. The filled part of a bar is the share of that treatment
                        group with a successful outcome. Each table gives the expected counts in a trial of{' '}
                        {TABLE_SIZE.toLocaleString()} participants. Use “Odds ratio for the drug” below to change the
                        effect of the drug in both subgroups.
                    </p>
                    <Edited published={published} />
                </>
            ),
            sources: ['fda2023'],
            figure: randomized ? (
                <div className="grid gap-4 md:grid-cols-2">
                    {STRATA.map((title, z) => (
                        <StratumPanel key={title} title={title} {...panel(randomized, z)} />
                    ))}
                </div>
            ) : (
                <Loading />
            ),
            controls: (
                <>
                    {drugControl}
                    {example}
                </>
            ),
        },
        {
            label: 'Pooled data',
            title: 'The odds ratio in the pooled data is closer to 1',
            slots: {
                marginalOr: marginal,
                conditionalOr: conditional,
                editedNotice: <Edited published={published} />,
            },
            body: (
                <>
                    <p>
                        Pooling adds the counts of the two subgroups into one table that ignores the biomarker. The odds
                        ratio in the pooled table is called the marginal odds ratio. It is {marginal}. The conditional
                        odds ratio is {conditional} in both subgroups.
                    </p>
                    <p>
                        A confounder is a variable that affects the outcome and is distributed differently in the groups
                        being compared. The biomarker is not a confounder here. Randomization gives both treatment
                        groups the same expected share of biomarker-positive participants. The marginal and conditional
                        odds ratios still differ. A measure whose pooled value can differ from a value shared by every
                        subgroup without confounding is called noncollapsible <Cite id="fda2023" />.
                    </p>
                    <p>
                        Without confounding the marginal odds ratio lies closer to 1 than a conditional odds ratio
                        shared by every subgroup. The two are equal only when the covariate is unrelated to the outcome
                        or when the conditional odds ratio is 1 <Cite id="daniel2020" />.
                    </p>
                    <Edited published={published} />
                </>
            ),
            sources: ['fda2023', 'daniel2020'],
            figure: randomized ? (
                <div className="grid gap-4 md:grid-cols-3">
                    {STRATA.map((title, z) => (
                        <StratumPanel key={title} title={title} {...panel(randomized, z)} />
                    ))}
                    <StratumPanel title="Pooled" {...panel(randomized)} emphasized />
                </div>
            ) : (
                <Loading />
            ),
        },
        {
            label: 'Risk difference and risk ratio',
            title: 'The pooled risk difference and risk ratio are weighted averages of the subgroup values',
            body: (
                <>
                    <p>
                        Two other measures compare the same probabilities. The risk difference is the probability of
                        success on the new drug minus the probability on the placebo. The risk ratio is the first
                        probability divided by the second. “Risk” is the conventional epidemiological term for the
                        probability of the outcome, even when the outcome is favorable.
                    </p>
                    <p>
                        The pooled risk difference is the average of the subgroup risk differences weighted by the size
                        of each subgroup. The pooled risk ratio is the average of the subgroup risk ratios weighted by
                        each subgroup's share of the successes on the placebo. A weighted average always lies between
                        the values it combines. When every subgroup shares the same value the pooled value equals it.
                        Measures with this property are called collapsible <Cite id="fda2023" />.
                    </p>
                    <p>
                        The chart below marks the two subgroup values and the pooled value of each measure. The pooled
                        odds ratio is outside the range of the subgroup odds ratios. No weighted average of them gives
                        it.
                    </p>
                </>
            ),
            sources: ['fda2023'],
            figure: randomized ? (
                <div className="flex flex-col gap-4">
                    <MeasureLines
                        measures={[
                            {
                                name: 'Risk difference',
                                ...values(randomized, 'riskDifference'),
                                log: false,
                                format: points,
                            },
                            { name: 'Risk ratio', ...values(randomized, 'riskRatio'), log: true, format: ratio },
                            { name: 'Odds ratio', ...values(randomized, 'oddsRatio'), log: true, format: ratio },
                        ]}
                    />
                    <WeightedAverages exact={randomized} />
                </div>
            ) : (
                <Loading />
            ),
        },
        {
            label: 'Averaged probabilities',
            title: 'The average of two logistic curves is not a logistic curve with the same slope',
            slots: {
                drugOr: show(orX),
                curveNumbers:
                    randomized && curves
                        ? `The dashed curve multiplies the odds of the pooled placebo probability, ${percent(randomized.marginal.control)}. An odds ratio of ${conditional} would raise that probability to ${percent(projected(randomized))}. The average of the subgroups on the new drug is ${percent(randomized.marginal.treated)}. That corresponds to an odds ratio of ${marginal}.`
                        : '',
            },
            body: (
                <>
                    <p>
                        On the log-odds scale multiplying the odds by a constant factor shifts a point sideways by a
                        constant distance. Converting log-odds into probabilities produces an S-shaped logistic curve.
                        The horizontal axis below shows that odds multiplier on a log scale, with the placebo at 1 (no
                        change in odds) and the new drug at {show(orX)}. The two thin curves represent the two biomarker
                        subgroups. Because the biomarker shifts baseline log-odds by a constant amount, both subgroups
                        follow the same logistic curve shifted sideways.
                    </p>
                    <p>
                        The probability of success in a whole treatment group is the average of the two subgroup
                        probabilities. The thick curve shows that average. The two subgroups sit at different positions
                        on the logistic curve. One rises steeply where the other is already flat. Their average
                        therefore rises more gradually than either single logistic curve <Cite id="daniel2020" />.{' '}
                        {randomized && curves && (
                            <>
                                The dashed curve multiplies the odds of the pooled placebo probability,{' '}
                                {percent(randomized.marginal.control)}. An odds ratio of {conditional} would raise that
                                probability to {percent(projected(randomized))}. The average of the subgroups on the new
                                drug is {percent(randomized.marginal.treated)}. That corresponds to an odds ratio of{' '}
                                {marginal}.
                            </>
                        )}
                    </p>
                    <p>
                        Use “Odds ratio for the biomarker” below to change how strongly the biomarker affects the
                        outcome. The gap between the conditional and marginal odds ratios increases with the biomarker's
                        effect. A biomarker odds ratio of 1 means the biomarker has no effect. The subgroup curves
                        coincide and the two odds ratios are equal.
                    </p>
                </>
            ),
            sources: ['daniel2020'],
            figure:
                randomized && curves ? (
                    <div className="flex flex-col gap-4">
                        <ProbabilityCurves
                            {...curves}
                            oddsRatio={orX}
                            pooled={[randomized.marginal.control, randomized.marginal.treated]}
                            projected={projected(randomized)}
                        />
                        <Card>
                            <p>
                                The conditional odds ratio is{' '}
                                <strong className="font-mono text-ink">{conditional}</strong> and the marginal odds
                                ratio is <strong className="font-mono text-ink">{marginal}</strong>. The marginal odds
                                ratio is {ratio(randomized.marginal.oddsRatio / randomized.strata[0].oddsRatio)} times
                                the conditional odds ratio.
                            </p>
                        </Card>
                    </div>
                ) : (
                    <Loading />
                ),
            controls: (
                <div className="flex w-full flex-col gap-2">
                    {biomarkerControl}
                    {drugControl}
                    <div>{example}</div>
                </div>
            ),
        },
        {
            label: 'Confounding',
            title: 'Confounding changes the odds ratio separately from noncollapsibility',
            body: (
                <>
                    <p>
                        Confounding by the biomarker requires the two treatment groups to differ in their share of
                        biomarker-positive participants. That can happen when treatment is not randomized. Use
                        “Biomarker-positive share of the new-drug group” below to set that share. The placebo group gets
                        the remaining biomarker-positive participants.
                    </p>
                    <p>
                        The scale below marks three odds ratios. The conditional odds ratio is the value within each
                        subgroup. The marginal odds ratio compares the odds of success if every participant received the
                        new drug with the odds if every participant received the placebo. The crude odds ratio is the
                        value in the pooled table of the two groups as treated. In a randomized trial without
                        confounding the crude and marginal odds ratios coincide.
                    </p>
                    <p>
                        The change from the conditional to the marginal odds ratio is noncollapsibility. It does not
                        depend on who receives the drug. The change from the marginal to the crude odds ratio is
                        confounding. It is absent when both groups are 50% biomarker-positive. The two are distinct{' '}
                        <Cite id="greenland1999" />. Click “Reset to a randomized trial” below to remove the
                        confounding.
                    </p>
                </>
            ),
            sources: ['greenland1999', 'fda2023'],
            figure:
                confounded && extremes ? (
                    <div className="flex flex-col gap-4">
                        <OddsRatioScale
                            conditional={confounded.strata[0].oddsRatio}
                            marginal={confounded.marginal.oddsRatio}
                            crude={confounded.crude.oddsRatio}
                            include={extremes.map((extreme) => extreme.crude.oddsRatio)}
                        />
                        <ConfoundingTable exact={confounded} />
                        <div className="grid gap-4 md:grid-cols-3">
                            {STRATA.map((title, z) => (
                                <StratumPanel key={title} title={title} {...panel(confounded, z)} />
                            ))}
                            <StratumPanel
                                title="Pooled as treated"
                                {...panel(confounded)}
                                oddsRatioLabel="Crude odds ratio"
                                emphasized
                            />
                        </div>
                    </div>
                ) : (
                    <Loading />
                ),
            controls: (
                <>
                    <NumberControl
                        label="Biomarker-positive share of the new-drug group"
                        value={drugShare}
                        min={DRUG_SHARE.min}
                        max={DRUG_SHARE.max}
                        step={DRUG_SHARE.step}
                        format={(value) => `${value}%`}
                        onChange={(drugShare) => update({ drugShare })}
                    />
                    <button
                        type="button"
                        className="btn"
                        onClick={() => update({ drugShare: DRUG_SHARE.default })}
                        disabled={drugShare === DRUG_SHARE.default}
                    >
                        Reset to a randomized trial
                    </button>
                </>
            ),
        },
        {
            label: 'Simulated trials',
            title: 'Logistic regression with and without the biomarker estimates different quantities',
            slots: {
                trialSize: size.toLocaleString(),
                marginalOr: marginal,
                conditionalOr: conditional,
                trialCount: TRIALS.toLocaleString(),
            },
            body: (
                <>
                    <p>
                        Each simulated trial assigns {size.toLocaleString()} participants to the new drug or the placebo
                        at random. It draws each participant's biomarker status and outcome from the probabilities in
                        the earlier steps. Two logistic regressions are fitted to each trial. Logistic regression models
                        the log of the odds of success. One regression includes only treatment. The other also includes
                        the biomarker.
                    </p>
                    <p>
                        An estimand is the true population quantity that a statistical analysis aims to estimate. The
                        estimand of the regression on treatment alone is the marginal odds ratio, {marginal}. The
                        estimand of the regression with the biomarker is the conditional odds ratio, {conditional}. Each
                        histogram below shows one regression's estimates from {TRIALS.toLocaleString()} trials and marks
                        its estimand. Neither set of estimates is biased. The two regressions estimate different
                        quantities <Cite id="daniel2020" />.
                    </p>
                    <p>
                        Controlling for the biomarker increases the standard error of the log odds ratio, yet still
                        increases statistical power to detect an effect. Power rises because the conditional log odds
                        ratio sits farther from zero than the marginal one by a larger factor than the standard error
                        grows <Cite id="daniel2020" />. Use “Participants per trial” below to change the size of each
                        trial. Click “Simulate new trials” to repeat the simulation with new random numbers.
                    </p>
                </>
            ),
            sources: ['daniel2020'],
            figure:
                series && domain ? (
                    <div className="flex flex-col gap-4">
                        <EstimateHistograms
                            values={estimates.values}
                            received={estimates.received}
                            series={series}
                            domain={domain}
                        />
                        <EstimateTable series={series} summary={summary} estimates={estimates} />
                    </div>
                ) : (
                    <Loading />
                ),
            controls: (
                <>
                    <NumberControl
                        label="Participants per trial"
                        value={size}
                        min={TRIAL_SIZE.min}
                        max={TRIAL_SIZE.max}
                        log
                        presets={TRIAL_SIZE.presets}
                        onChange={(size) => update({ size })}
                    />
                    <button type="button" className="btn btn-primary" onClick={onNewTrials}>
                        Simulate new trials
                    </button>
                </>
            ),
        },
        {
            label: 'Hazard ratios',
            title: 'The hazard ratio is also noncollapsible',
            body: (
                <>
                    <p>
                        Trials with time-to-event outcomes such as survival time often report a hazard ratio, which
                        compares the instantaneous rate of events between groups. The hazard ratio can also be
                        noncollapsible <Cite id="fda2023" />. Its marginal value is closer to 1 than a conditional value
                        shared by every subgroup <Cite id="daniel2020" />. This page does not simulate hazard ratios.
                    </p>
                    <p>
                        In 1984 Gail, Wieand, and Piantadosi showed that omitting a covariate shifts the estimated
                        treatment effect in randomized experiments under certain nonlinear regression models. They
                        described that shift as bias. They found no shift when the regression is linear or exponential{' '}
                        <Cite id="gail1984" />. Those two forms correspond to the risk difference and the risk ratio{' '}
                        <Cite id="daniel2020" />.
                    </p>
                    <p>
                        The conditional and marginal odds ratios both describe the effect of treatment. Neither is
                        confounded in a randomized trial <Cite id="daniel2020" />. The FDA's guidance asks sponsors to
                        state in advance whether a trial's analysis targets a conditional or an unconditional treatment
                        effect <Cite id="fda2023" />.
                    </p>
                </>
            ),
            sources: ['fda2023', 'daniel2020', 'gail1984'],
            figure: <MeasureSummary exact={randomized} />,
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={(step) => update({ step })} actions={actions} />;
}

const show = (value: number | undefined) => (value === undefined ? '…' : ratio(value));

// A panel's numbers for one subgroup, or for the pooled table when `z` is omitted.
function panel(exact: Exact, z?: number) {
    if (z === undefined) {
        return {
            risks: [exact.crude.control, exact.crude.treated] as [number, number],
            people: [TABLE_SIZE / 2, TABLE_SIZE / 2] as [number, number],
            oddsRatio: exact.crude.oddsRatio,
            oddsRatioLabel: 'Marginal odds ratio',
        };
    }

    const stratum = exact.strata[z];
    const share = (arm: number) => (z === 1 ? exact.share[arm] : 1 - exact.share[arm]);

    return {
        risks: [stratum.control, stratum.treated] as [number, number],
        people: [(TABLE_SIZE / 2) * share(0), (TABLE_SIZE / 2) * share(1)] as [number, number],
        oddsRatio: stratum.oddsRatio,
        oddsRatioLabel: 'Conditional odds ratio',
    };
}

function values(exact: Exact, measure: 'riskDifference' | 'riskRatio' | 'oddsRatio') {
    return {
        strata: [exact.strata[0][measure], exact.strata[1][measure]] as [number, number],
        pooled: exact.marginal[measure],
    };
}

// The probability that the conditional odds ratio would give from the pooled placebo probability.
function projected(exact: Exact): number {
    const projectedOdds = odds(exact.marginal.control) * exact.strata[0].oddsRatio;

    return projectedOdds / (1 + projectedOdds);
}

// The range the histograms share, as odds ratios: four standard errors beyond
// each estimand. The standard errors are large-sample values from the expected
// cell counts (the sum of the reciprocals of a table's four counts).
function histogramDomain(exact: Exact, size: number): [number, number] {
    const variance = ({ control, treated }: Effect, people: number) =>
        [control, 1 - control, treated, 1 - treated].reduce((sum, p) => sum + 1 / ((people / 2) * p), 0);
    const marginalSe = Math.sqrt(variance(exact.marginal, size));
    const weights = [1 - PREVALENCE, PREVALENCE].map((share, z) => 1 / variance(exact.strata[z], size * share));
    const conditionalSe = Math.sqrt(1 / (weights[0] + weights[1]));

    return [
        exact.marginal.oddsRatio * Math.exp(-4 * marginalSe),
        exact.strata[0].oddsRatio * Math.exp(4 * conditionalSe),
    ];
}

interface Summary {
    // Estimates that exist, their median as an odds ratio, and the SD of the log odds ratios.
    count: number;
    median: number;
    sd: number;
}

// One summary per regression: without the biomarker, then with it.
function summarize({ values, received }: TrialEstimates): [Summary, Summary] | undefined {
    if (received === 0) return undefined;

    return [0, 1].map((offset) => {
        const logs: number[] = [];
        for (let i = offset; i < 2 * received; i += 2) if (Number.isFinite(values[i])) logs.push(values[i]);
        logs.sort((a, b) => a - b);
        const mean = logs.reduce((sum, value) => sum + value, 0) / logs.length;
        const variance = logs.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, logs.length - 1);

        return {
            count: logs.length,
            median: Math.exp(logs[Math.floor(logs.length / 2)] ?? NaN),
            sd: Math.sqrt(variance),
        };
    }) as [Summary, Summary];
}

function Card({ children }: { children: ReactNode }) {
    return (
        <div className="flex flex-col gap-2 rounded-2xl bg-paper-2 px-4 py-3 text-[15px] text-ink-2">{children}</div>
    );
}

function Loading() {
    return <p className="font-mono text-xs text-ink-3">Loading the statistics engine…</p>;
}

// Says when the sliders have moved the numbers away from the FDA's table.
function Edited({ published }: { published: boolean }) {
    if (published) return null;

    return (
        <p>
            The numbers below no longer match the FDA's example. Click “Restore the FDA example” in the “Two subgroups”
            or “Averaged probabilities” step to return to it.
        </p>
    );
}

const cell = 'px-3 py-1.5 text-right font-mono tabular-nums';
const head = 'px-3 py-1.5 text-right font-semibold';

// Each measure's pooled value written as a weighted average of its subgroup values, where one exists.
function WeightedAverages({ exact }: { exact: Exact }) {
    const [negative, positive] = exact.strata;
    const [w0, w1] = exact.riskRatioWeights;
    const equal = Math.abs(exact.marginal.oddsRatio - negative.oddsRatio) < 5e-3;

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">
                    Subgroup values, pooled values, and the weighted average that gives each pooled value
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th className="py-1.5 pr-3 text-left font-semibold">Measure</th>
                        <th className={head}>Biomarker-negative</th>
                        <th className={head}>Biomarker-positive</th>
                        <th className={head}>Pooled</th>
                        <th className="px-3 py-1.5 text-left font-semibold">Weighted average</th>
                    </tr>
                </thead>
                <tbody>
                    <tr className="border-b border-rule/50">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                            Risk difference
                        </th>
                        <td className={cell}>{points(negative.riskDifference)}</td>
                        <td className={cell}>{points(positive.riskDifference)}</td>
                        <td className={`${cell} text-ink`}>{points(exact.marginal.riskDifference)}</td>
                        <td className="px-3 py-1.5 font-mono text-xs">
                            {(1 - PREVALENCE).toFixed(2)} × {(100 * negative.riskDifference).toFixed(1)} +{' '}
                            {PREVALENCE.toFixed(2)} × {(100 * positive.riskDifference).toFixed(1)}
                        </td>
                    </tr>
                    <tr className="border-b border-rule/50">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                            Risk ratio
                        </th>
                        <td className={cell}>{ratio(negative.riskRatio)}</td>
                        <td className={cell}>{ratio(positive.riskRatio)}</td>
                        <td className={`${cell} text-ink`}>{ratio(exact.marginal.riskRatio)}</td>
                        <td className="px-3 py-1.5 font-mono text-xs">
                            {w0.toFixed(3)} × {ratio(negative.riskRatio)} + {w1.toFixed(3)} ×{' '}
                            {ratio(positive.riskRatio)}
                        </td>
                    </tr>
                    <tr className="border-b border-rule/50">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                            Odds ratio
                        </th>
                        <td className={cell}>{ratio(negative.oddsRatio)}</td>
                        <td className={cell}>{ratio(positive.oddsRatio)}</td>
                        <td className={`${cell} text-ink`}>{ratio(exact.marginal.oddsRatio)}</td>
                        <td className="px-3 py-1.5 text-xs">{equal ? 'Equal to both subgroup values' : 'None'}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    );
}

// The marginal and crude values of each measure: confounding moves all three.
function ConfoundingTable({ exact }: { exact: Exact }) {
    const rows: [string, keyof Effect, (value: number) => string][] = [
        ['Odds ratio', 'oddsRatio', ratio],
        ['Risk ratio', 'riskRatio', ratio],
        ['Risk difference', 'riskDifference', points],
    ];

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">
                    The new-drug group is {percent(exact.share[1], 0)} biomarker-positive and the placebo group is{' '}
                    {percent(exact.share[0], 0)}. Confounding is the difference between the marginal and crude columns.
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th className="py-1.5 pr-3 text-left font-semibold">Measure</th>
                        <th className={head}>Marginal</th>
                        <th className={head}>Crude</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([name, key, format]) => (
                        <tr key={key} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {name}
                            </th>
                            <td className={cell}>{format(exact.marginal[key])}</td>
                            <td className={`${cell} text-ink`}>{format(exact.crude[key])}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

interface EstimateTableProps {
    series: [EstimateSeries, EstimateSeries];
    summary: [Summary, Summary] | undefined;
    estimates: TrialEstimates;
}

// Each regression's estimand against the median of its estimates.
function EstimateTable({ series, summary, estimates }: EstimateTableProps) {
    const missing = summary ? estimates.received - Math.min(summary[0].count, summary[1].count) : 0;

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2" role="status">
                    {estimates.error
                        ? `The simulation failed: ${estimates.error}`
                        : `${estimates.received.toLocaleString()} of ${estimates.total.toLocaleString()} trials simulated.`}
                    {missing > 0 &&
                        ` ${missing.toLocaleString()} had no estimate because a group had no successes or no failures.`}
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th className="py-1.5 pr-3 text-left font-semibold">Regression</th>
                        <th className={head}>Estimand</th>
                        <th className={head}>Median estimate</th>
                        <th className={head}>SD of log estimates</th>
                    </tr>
                </thead>
                <tbody>
                    {series.map(({ title, target }, i) => (
                        <tr key={title} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {i === 0 ? 'Treatment alone' : 'Treatment and the biomarker'}
                            </th>
                            <td className="px-3 py-1.5 text-right">
                                {target.label}, <span className="font-mono">{ratio(target.oddsRatio)}</span>
                            </td>
                            <td className={`${cell} text-ink`}>{summary ? ratio(summary[i].median) : '–'}</td>
                            <td className={cell}>{summary ? summary[i].sd.toFixed(3) : '–'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// Which measures collapse, with this trial's values.
function MeasureSummary({ exact }: { exact: Exact | undefined }) {
    const rows: [string, string, string, string][] = [
        [
            'Risk difference',
            'Collapsible',
            exact ? `${points(exact.strata[0].riskDifference)} and ${points(exact.strata[1].riskDifference)}` : '…',
            exact ? points(exact.marginal.riskDifference) : '…',
        ],
        [
            'Risk ratio',
            'Collapsible',
            exact ? `${ratio(exact.strata[0].riskRatio)} and ${ratio(exact.strata[1].riskRatio)}` : '…',
            exact ? ratio(exact.marginal.riskRatio) : '…',
        ],
        [
            'Odds ratio',
            'Noncollapsible',
            exact ? `${ratio(exact.strata[0].oddsRatio)} and ${ratio(exact.strata[1].oddsRatio)}` : '…',
            exact ? ratio(exact.marginal.oddsRatio) : '…',
        ],
        ['Hazard ratio', 'Noncollapsible', 'Not simulated', 'Not simulated'],
    ];

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">
                    Collapsibility of four effect measures and their values in this page's randomized trial
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th className="py-1.5 pr-3 text-left font-semibold">Measure</th>
                        <th className="px-3 py-1.5 text-left font-semibold">Property</th>
                        <th className={head}>Subgroup values</th>
                        <th className={head}>Pooled value</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([name, property, strata, pooled]) => (
                        <tr key={name} className="border-b border-rule/50">
                            <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                                {name}
                            </th>
                            <td className="px-3 py-1.5 text-ink">{property}</td>
                            <td className={cell}>{strata}</td>
                            <td className={cell}>{pooled}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
