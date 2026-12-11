import { Link } from '@inertiajs/react';
import { type ReactNode, useMemo } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { Legend, LinePlot, type PlotLine } from '@/components/viz/LinePlot';
import { type PersonDot, PersonDots } from '@/components/viz/PersonDots';
import {
    AGE_MEAN,
    AGE_SD,
    type Analysis,
    CONSTANT_ODDS_RATIO,
    type Coefficients,
    DEFAULT_TRUTH,
    type GroupingId,
    MAX_AGE,
    MIN_AGE,
    type MarginalState,
    PEOPLE,
    QUANTITIES,
    type QuantityId,
    type ReplicateMode,
    type Study,
    TARGET_AGE,
    expit,
    fixed,
    linearPredictor,
    odds,
} from '@/lib/marginal';

import {
    Card,
    Chips,
    CoefficientTable,
    Formula,
    type Group,
    JointTable,
    Mosaic,
    PeopleTable,
    PersonControls,
    QuantityTable,
    TruthTable,
    marginalRows,
    tex,
} from './marginal-parts';
import type { MarginalStudy, Replicates } from './useMarginalStudy';
import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: MarginalState;
    update: (change: Partial<MarginalState>) => void;
    run: MarginalStudy;
    replicates: Replicates;
    newData: () => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

// The step that shows replicates. The page starts computing them when it opens.
export const UNCERTAINTY_STEP = 7;

const AGES = Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => MIN_AGE + i);
const AGE_TICKS = [20, 30, 40, 50, 60, 70, 80];
const AGE_DOMAIN: [number, number] = [MIN_AGE, MAX_AGE];
const RISK_TICKS = [0, 0.25, 0.5, 0.75, 1];

const GROUPINGS: { id: GroupingId; label: string; variable: string; symbol: string }[] = [
    { id: 'sex', label: 'Sex', variable: 'Sex', symbol: 'sex' },
    { id: 'treatment', label: 'Treatment', variable: 'Treatment', symbol: 'treatment' },
    { id: 'age', label: 'Age group', variable: 'Age group', symbol: 'age group' },
];

const MODEL = String.raw`\log\frac{p}{1-p} = \beta_0 + \beta_1\,\text{treated} + \beta_2\,\text{age} + \beta_3\,\text{female} + \beta_4\,\text{treated}\times\text{age}`;

const link = 'text-series-1 underline underline-offset-2';

// Marginalization, one idea per step: simulated people, a two-way table summed
// over one variable, a logistic regression, one person's two predictions,
// everyone's predictions averaged, the marginal and individual odds ratios, a
// different population, and the estimate's sampling variation.
export function MarginalizationWalkthrough({ state, update, run, replicates, newData, actions }: Props) {
    const { study, analysis, standardized } = run;
    const { truth } = state;
    const steps = buildSteps();

    return (
        <Walkthrough
            steps={steps}
            current={state.step}
            onChange={(step) => update({ step })}
            actions={actions}
            content={study && analysis ? undefined : { title: null, summary: null, has_draft: false, blocks: {} }}
        />
    );

    function buildSteps(): Step[] {
        if (!study)
            return LABELS.map(([label, title]) => ({
                label,
                title,
                body: <p>Loading the simulation.</p>,
                figure: null,
            }));

        const n = study.n;
        const person = Math.min(state.person, n - 1);
        const select = (next: number) => update({ person: Math.min(n - 1, Math.max(0, next)) });
        const age = study.age[person];
        const female = study.female[person];
        const who = `Person ${person + 1}`;
        const description = `a ${age}-year-old ${female ? 'woman' : 'man'} who was ${study.treated[person] ? 'treated' : 'not treated'} and ${study.recovered[person] ? 'recovered' : 'did not recover'}`;
        const people = <PersonControls n={n} selected={person} onSelect={select} />;

        const dataStep: Step = {
            label: LABELS[0][0],
            title: LABELS[0][1],
            slots: {
                peopleCount: n.toLocaleString(),
                modelFormula: <Formula>{MODEL}</Formula>,
            },
            body: (
                <>
                    <p>
                        The data on this page are simulated. Each of the {n.toLocaleString()} people below has an age, a
                        sex, a treatment, and an outcome: recovered or not. Treatment is assigned at random with
                        probability 0.5. Because the data are simulated, the true value of every quantity on this page
                        is known. Each estimate can be compared with it.
                    </p>
                    <p>
                        Each person's probability of recovery <Tex>p</Tex> comes from the logistic model below. The left
                        side is the log-odds of recovery, which maps probabilities between 0 and 1 onto an unbounded
                        scale. The treated × age interaction term lets the treatment effect vary with age.
                    </p>
                    <Formula>{MODEL}</Formula>
                    <p>
                        Click a dot or a table row below to select a person. Change a true coefficient in the table to
                        simulate the outcomes again from the new model. Click “New data” below to simulate a new set of
                        people.
                    </p>
                </>
            ),
            controls: (
                <>
                    <NumberControl
                        label={PEOPLE.label}
                        value={n}
                        min={PEOPLE.min}
                        max={PEOPLE.max}
                        step={50}
                        presets={PEOPLE.presets}
                        onChange={(next) => update({ n: next })}
                    />
                    <button type="button" className="btn btn-primary" onClick={newData}>
                        New data
                    </button>
                    <button
                        type="button"
                        className="btn"
                        onClick={() => update({ truth: [...DEFAULT_TRUTH] })}
                        disabled={sameTruth(truth, DEFAULT_TRUTH)}
                    >
                        Restore default coefficients
                    </button>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <AgeDots study={study} selected={person} onSelect={select} />
                    <p className="text-[15px] text-ink-2">
                        {who} is {description}.
                    </p>
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                        <div className="flex flex-col gap-3">
                            <TruthTable truth={truth} onChange={(next) => update({ truth: next })} />
                            <dl className="flex flex-col gap-1 text-[14px] text-ink-2">
                                <Fact term="Age">
                                    whole years from {MIN_AGE} to {MAX_AGE} following a normal curve with mean{' '}
                                    {AGE_MEAN} and standard deviation {AGE_SD}
                                </Fact>
                                <Fact term="Sex">female with probability 0.5</Fact>
                                <Fact term="Treatment">probability 0.5 for everyone regardless of age and sex</Fact>
                            </dl>
                        </div>
                        <PeopleTable study={study} selected={person} onSelect={select} />
                    </div>
                </div>
            ),
        };

        const grouping = GROUPINGS.find((option) => option.id === state.grouping) ?? GROUPINGS[0];
        const groups = groupsOf(study, grouping.id);
        const recovered = groups.reduce((sum, group) => sum + group.recovered, 0);
        const tableStep: Step = {
            label: LABELS[1][0],
            title: LABELS[1][1],
            slots: {
                groupingSymbol: grouping.symbol,
                peopleCount: n.toLocaleString(),
                firstGroupLabel: groups[0].label.toLowerCase(),
            },
            body: (
                <>
                    <p>
                        A joint distribution gives the probability of every combination of two or more variables. The
                        table below is the joint distribution of recovery and {grouping.symbol} in the data. Each cell
                        is the share of the {n.toLocaleString()} people with that combination.
                    </p>
                    <p>
                        To marginalize over a variable is to sum the joint distribution across every value of that
                        variable, collapsing it out of the table. The result is the marginal distribution of the
                        remaining variables, named after the row and column totals written in the margins of a
                        contingency table. The totals in the table's margins below are the marginal distributions of
                        recovery and of {grouping.symbol}.
                    </p>
                    <p>
                        A conditional probability is a share within one group, such as the share of{' '}
                        {groups[0].label.toLowerCase()} who recovered. The marginal probability of recovery is also a
                        weighted average of the conditional probabilities. Each conditional probability is weighted by
                        its group's share of the people. Use “Sum over” below to marginalize over a different variable.
                        The marginal probability of recovery is the same each time.
                    </p>
                </>
            ),
            controls: (
                <Chips
                    label="Sum over"
                    options={GROUPINGS}
                    value={grouping.id}
                    onChange={(id) => update({ grouping: id })}
                />
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <JointTable groups={groups} variable={grouping.variable} n={n} />
                    <Card>
                        <p>Summing the joint distribution of recovery (Y) and {grouping.symbol} (Z) over Z:</p>
                        <Formula>
                            {String.raw`P(Y=1) = \sum_z P(Y=1,\,Z=z) = ${groups.map((group) => tex(group.recovered / n, 3)).join(' + ')} = ${tex(recovered / n, 3)}`}
                        </Formula>
                        <p>The same sum written with conditional probabilities:</p>
                        <Formula>
                            {String.raw`P(Y=1) = \sum_z P(Y=1 \mid Z=z)\,P(Z=z) = ${groups.map((group) => String.raw`${tex(group.recovered / group.people, 3)} \times ${tex(group.people / n, 3)}`).join(' + ')} = ${tex(recovered / n, 3)}`}
                        </Formula>
                    </Card>
                    <Mosaic groups={groups} n={n} />
                </div>
            ),
        };

        if (!analysis) {
            const notice = (
                <p>
                    The model cannot be fit to these data because a term is the same for everyone. Click “New data” in
                    the first step to simulate another set of people.
                </p>
            );

            return [
                dataStep,
                tableStep,
                ...LABELS.slice(2).map(([label, title]) => ({ label, title, body: notice, figure: null })),
            ];
        }

        const { fit, marginal } = analysis;
        const b = fit.coefficients;
        const risk0 = analysis.risk0[person];
        const risk1 = analysis.risk1[person];
        const eta0 = linearPredictor(b, 0, age, female);
        const eta1 = linearPredictor(b, 1, age, female);

        const modelStep: Step = {
            label: LABELS[2][0],
            title: LABELS[2][1],
            slots: {
                peopleCount: n.toLocaleString(),
                iterations: fit.iterations,
                inverseLogitFormula: <Formula>{String.raw`p = \frac{1}{1 + e^{-\eta}}`}</Formula>,
            },
            body: (
                <>
                    <p>
                        A logistic regression of recovery on treatment, age, sex, and treated × age is fit to the{' '}
                        {n.toLocaleString()} people. The table below lists each estimated coefficient and its standard
                        error beside the true value that generated the data. The estimates differ from the true values
                        because the people are a random sample. Because logistic regression has no closed-form solution,
                        the fit uses an iterative algorithm (iteratively reweighted least squares) and took{' '}
                        {fit.iterations} iterations.
                    </p>
                    <p>
                        Each coefficient is a conditional quantity. It is a difference in the log-odds of recovery
                        between people who differ in one variable and are alike in the others. The female coefficient
                        compares a woman with a man of the same age and treatment. The effect of treatment on the
                        log-odds is <Tex>{String.raw`\beta_1 + \beta_4 \times \text{age}`}</Tex>. It depends on the
                        person's age.
                    </p>
                    <p>
                        The linear predictor <Tex>\eta</Tex> is the right side of the model computed for one person. The
                        inverse logit function converts that log-odds value into a probability between 0 and 1. The
                        curves below show the fitted probability of recovery at each age.
                    </p>
                    <Formula>{String.raw`p = \frac{1}{1 + e^{-\eta}}`}</Formula>
                </>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <CoefficientTable truth={truth} fit={fit} />
                    {!fit.converged && (
                        <p className="text-[14px] text-ink-2">
                            The estimates had not converged after {fit.iterations} iterations because one predictor
                            completely separates the people who recovered from those who did not.
                        </p>
                    )}
                    <RiskCurves
                        coefficients={b}
                        sexes={[1, 0]}
                        description="Fitted probability of recovery by age for treated and untreated women and men."
                    />
                    <Legend
                        items={[
                            { label: 'treated women', tone: 'series-2' },
                            { label: 'treated men', tone: 'series-2', dashed: true },
                            { label: 'untreated women', tone: 'series-1' },
                            { label: 'untreated men', tone: 'series-1', dashed: true },
                        ]}
                    />
                </div>
            ),
        };

        const personStep: Step = {
            label: LABELS[3][0],
            title: LABELS[3][1],
            slots: {
                who,
                description,
            },
            body: (
                <>
                    <p>
                        {who} is {description}. Even though this person received only one treatment in the data, the
                        fitted model can predict their probability of recovery under both counterfactual scenarios: with
                        treatment set to 0 and with treatment set to 1, holding age and sex constant at the person's own
                        values. The usual term for the probability of an outcome is risk, so here risk means the
                        probability of recovery.
                    </p>
                    <p>
                        The difference between the two predictions is this person's predicted risk difference. It is
                        conditional on the person's age and sex. Click “Take another person” or a table row below to see
                        how the predictions differ by age and sex.
                    </p>
                </>
            ),
            controls: people,
            figure: (
                <div className="flex flex-col gap-4">
                    <RiskCurves
                        coefficients={b}
                        sexes={[female]}
                        person={{ age, risk0, risk1 }}
                        description={`Fitted probability of recovery by age for ${female ? 'women' : 'men'}. ${who} is ${age} years old and has a predicted risk of ${fixed(risk0, 3)} if untreated and ${fixed(risk1, 3)} if treated.`}
                    />
                    <Legend
                        items={[
                            { label: `treated ${female ? 'women' : 'men'}`, tone: 'series-2', dashed: !female },
                            { label: `untreated ${female ? 'women' : 'men'}`, tone: 'series-1', dashed: !female },
                        ]}
                    />
                    <Card>
                        <p>
                            {who} has age {age} and female = {female}. The numbers shown are rounded. The calculations
                            use the unrounded values.
                        </p>
                        <p className="font-semibold text-ink">Treatment set to 0</p>
                        <Formula>
                            {String.raw`\eta_0 = \hat\beta_0 + \hat\beta_2\,\text{age} + \hat\beta_3\,\text{female} = ${tex(b[0], 3)} + ${tex(b[2], 5, true)}(${age}) + ${tex(b[3], 3, true)}(${female}) = ${tex(eta0, 3)}`}
                        </Formula>
                        <Formula>
                            {String.raw`p_0 = \frac{1}{1 + e^{-\eta_0}} = \frac{1}{1 + e^{${tex(-eta0, 3)}}} = ${tex(risk0, 3)}`}
                        </Formula>
                        <p className="font-semibold text-ink">Treatment set to 1</p>
                        <Formula>
                            {String.raw`\eta_1 = \eta_0 + \hat\beta_1 + \hat\beta_4\,\text{age} = ${tex(eta0, 3)} + ${tex(b[1], 3, true)} + ${tex(b[4], 5, true)}(${age}) = ${tex(eta1, 3)}`}
                        </Formula>
                        <Formula>
                            {String.raw`p_1 = \frac{1}{1 + e^{-\eta_1}} = \frac{1}{1 + e^{${tex(-eta1, 3)}}} = ${tex(risk1, 3)}`}
                        </Formula>
                        <p className="font-semibold text-ink">Risk difference</p>
                        <Formula>
                            {String.raw`p_1 - p_0 = ${tex(risk1, 3)} - ${tex(risk0, 3)} = ${tex(risk1 - risk0, 3)}`}
                        </Formula>
                    </Card>
                    <PeopleTable study={study} selected={person} onSelect={select} analysis={analysis} />
                </div>
            ),
        };

        const everyoneStep: Step = {
            label: LABELS[4][0],
            title: LABELS[4][1],
            slots: {
                peopleCount: n.toLocaleString(),
            },
            body: (
                <>
                    <p>
                        The same two predictions are computed for every person. The average of the predictions with
                        treatment set to 1 is the marginal risk if treated. The average with treatment set to 0 is the
                        marginal risk if untreated. Averaging across everyone marginalizes over age and sex by giving
                        each person's combination of age and sex a weight of 1/{n.toLocaleString()}.
                    </p>
                    <p>
                        The difference between the two marginal risks is the marginal risk difference. It equals the
                        average of the individual risk differences. Each dot below represents one person's predicted
                        risk difference. This predict-then-average procedure is called g-computation. It is equivalent
                        to direct standardization using the sample's own distribution of age and sex{' '}
                        <Cite id="snowden2011" />.
                    </p>
                    <p>
                        An estimand is the true population quantity an analysis aims to estimate. The estimand here is
                        the marginal risk difference in the population the people were sampled from. In econometrics the
                        average of individual treatment effects (or slopes) across the sample is called the average
                        marginal effect <Cite id="arelBundock2024" />. The marginal risk difference is the same kind of
                        average for a binary treatment. The marginal risk ratio and odds ratio are computed from the two
                        marginal risks.
                    </p>
                </>
            ),
            sources: ['snowden2011', 'arelBundock2024'],
            controls: people,
            figure: (
                <div className="flex flex-col gap-4">
                    <DifferenceDots
                        study={study}
                        analysis={analysis}
                        selected={person}
                        onSelect={select}
                        truth={study.truth.difference}
                    />
                    <Legend
                        items={[
                            { label: 'women', tone: 'series-3', dot: 'filled' },
                            { label: 'men', tone: 'ink-3', dot: 'filled' },
                        ]}
                    />
                    <Card>
                        <Formula>
                            {String.raw`\text{marginal risk if treated} = \frac{1}{n}\sum_{i=1}^{n} p_{1i} = \frac{${tex(marginal.risk1 * n, 2)}}{${n}} = ${tex(marginal.risk1, 3)}`}
                        </Formula>
                        <Formula>
                            {String.raw`\text{marginal risk if untreated} = \frac{1}{n}\sum_{i=1}^{n} p_{0i} = \frac{${tex(marginal.risk0 * n, 2)}}{${n}} = ${tex(marginal.risk0, 3)}`}
                        </Formula>
                        <Formula>
                            {String.raw`\text{marginal risk difference} = ${tex(marginal.risk1, 3)} - ${tex(marginal.risk0, 3)} = ${tex(marginal.difference, 3)}`}
                        </Formula>
                        <Formula>
                            {String.raw`\text{marginal risk ratio} = \frac{${tex(marginal.risk1, 3)}}{${tex(marginal.risk0, 3)}} = ${tex(marginal.ratio, 2)} \qquad \text{marginal odds ratio} = \frac{${tex(marginal.risk1, 3)}\,/\,${tex(1 - marginal.risk1, 3)}}{${tex(marginal.risk0, 3)}\,/\,${tex(1 - marginal.risk0, 3)}} = ${tex(marginal.oddsRatio, 2)}`}
                        </Formula>
                    </Card>
                    <QuantityTable
                        caption="Estimates from the fitted model beside the true values in the simulated population"
                        columns={['Estimate', 'True']}
                        rows={marginalRows(marginal, study.truth)}
                    />
                    <PeopleTable study={study} selected={person} onSelect={select} analysis={analysis} />
                </div>
            ),
        };

        const individualOdds = Array.from(analysis.risk1, (risk, i) => odds(risk) / odds(analysis.risk0[i]));
        const individualRatios = Array.from(analysis.risk1, (risk, i) => risk / analysis.risk0[i]);
        const personOdds = individualOdds[person];
        const constant = truth[4] === 0;
        const trueOdds = (at: number) => Math.exp(truth[1] + truth[4] * at);
        const oddsStep: Step = {
            label: LABELS[5][0],
            title: LABELS[5][1],
            slots: {
                who,
                personOdds: fixed(personOdds, 2),
                marginalOddsRatio: fixed(marginal.oddsRatio, 2),
                constantOddsParagraph: constant ? (
                    <p>
                        With a true treated × age coefficient of 0, every person has the same true odds ratio,{' '}
                        <Tex>{String.raw`\exp(${tex(truth[1], 1)}) = ${tex(trueOdds(0), 2)}`}</Tex>. The true marginal
                        odds ratio is {fixed(study.truth.oddsRatio, 2)}. No person in the population has that odds
                        ratio.
                    </p>
                ) : (
                    <p>
                        Click “Set constant odds ratio” below to give every person the same true odds ratio and compare
                        it with the marginal odds ratio.
                    </p>
                ),
            },
            body: (
                <>
                    <p>
                        Each person has a conditional odds ratio for treatment: the odds of recovery if treated divided
                        by the odds if untreated. In this model it is{' '}
                        <Tex>{String.raw`\exp(\beta_1 + \beta_4 \times \text{age})`}</Tex>. It depends only on age.{' '}
                        {who}'s estimated odds ratio is {fixed(personOdds, 2)}. The marginal odds ratio is computed from
                        the two marginal risks and is {fixed(marginal.oddsRatio, 2)}.
                    </p>
                    <p>
                        For the risk difference the order of averaging and comparing does not matter. The average of
                        individual differences equals the difference between the two marginal risks. For the risk ratio
                        and the odds ratio the order matters because a simple average of ratios does not equal the ratio
                        of averages <Cite id="arelBundock2024" />. The table below compares both orders. The risk ratio
                        is still collapsible because the marginal risk ratio is a weighted average of individual risk
                        ratios (weighted by untreated risk). The odds ratio is noncollapsible. Even when every person
                        has the same conditional odds ratio, the marginal odds ratio lies closer to 1. Noncollapsibility
                        is distinct from confounding <Cite id="greenland1999" />. Because treatment is assigned at
                        random here, age and sex do not confound it.
                    </p>
                    {constant ? (
                        <p>
                            With a true treated × age coefficient of 0, every person has the same true odds ratio,{' '}
                            <Tex>{String.raw`\exp(${tex(truth[1], 1)}) = ${tex(trueOdds(0), 2)}`}</Tex>. The true
                            marginal odds ratio is {fixed(study.truth.oddsRatio, 2)}. No person in the population has
                            that odds ratio.
                        </p>
                    ) : (
                        <p>
                            Click “Set constant odds ratio” below to give every person the same true odds ratio and
                            compare it with the marginal odds ratio.
                        </p>
                    )}
                    <p>
                        The page on{' '}
                        <Link href="/concepts/odds-ratio-collapsibility" className={link}>
                            conditional and marginal odds ratios
                        </Link>{' '}
                        explains why the two differ.
                    </p>
                </>
            ),
            sources: ['arelBundock2024', 'greenland1999'],
            controls: (
                <div className="flex w-full flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => update({ truth: [...CONSTANT_ODDS_RATIO] })}
                            disabled={sameTruth(truth, CONSTANT_ODDS_RATIO)}
                        >
                            Set constant odds ratio
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ truth: [...DEFAULT_TRUTH] })}
                            disabled={sameTruth(truth, DEFAULT_TRUTH)}
                        >
                            Restore default coefficients
                        </button>
                    </div>
                    {people}
                </div>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <OddsRatioPlot
                        truth={truth}
                        fitted={b}
                        marginal={marginal.oddsRatio}
                        trueMarginal={study.truth.oddsRatio}
                        person={{ age, oddsRatio: personOdds, label: `person ${person + 1}: ${fixed(personOdds, 2)}` }}
                    />
                    <Legend
                        items={[
                            { label: "each person's estimated odds ratio", tone: 'series-2' },
                            { label: "each person's true odds ratio", tone: 'ink-3', dashed: true },
                            { label: 'estimated marginal odds ratio', tone: 'gold', dashed: true },
                            { label: 'true marginal odds ratio', tone: 'ink', dashed: true },
                        ]}
                    />
                    <QuantityTable
                        caption="Two orders of operations: averaging each person's comparison and comparing the two marginal risks"
                        columns={['Average of individual values', 'From the marginal risks']}
                        rows={[
                            {
                                label: 'Risk difference',
                                values: [mean(analysis.risk1) - mean(analysis.risk0), marginal.difference],
                            },
                            { label: 'Risk ratio', values: [mean(individualRatios), marginal.ratio], places: 2 },
                            { label: 'Odds ratio', values: [mean(individualOdds), marginal.oddsRatio], places: 2 },
                        ]}
                    />
                    <QuantityTable
                        caption="True odds ratios in the simulated population"
                        columns={['True value']}
                        rows={[
                            {
                                label: `Conditional odds ratio at age ${MIN_AGE}`,
                                values: [trueOdds(MIN_AGE)],
                                places: 2,
                            },
                            {
                                label: `Conditional odds ratio at age ${AGE_MEAN}`,
                                values: [trueOdds(AGE_MEAN)],
                                places: 2,
                            },
                            {
                                label: `Conditional odds ratio at age ${MAX_AGE}`,
                                values: [trueOdds(MAX_AGE)],
                                places: 2,
                            },
                            { label: 'Marginal odds ratio', values: [study.truth.oddsRatio], places: 2 },
                        ]}
                    />
                </div>
            ),
        };

        const target = standardized;
        const weight = target ? target.weights[person] : 1;
        const targetShare = target ? target.ageShares[age - MIN_AGE] : 0;
        const sourceShare = study.ageShares[age - MIN_AGE];
        const populationStep: Step = {
            label: LABELS[6][0],
            title: LABELS[6][1],
            slots: {
                targetAgeLabel: TARGET_AGE.label,
            },
            body: (
                <>
                    <p>
                        The marginal risk difference averages over the ages and sexes of the people in the data. Because
                        the treatment effect depends on age, a population with a different age mix has a different
                        marginal risk difference even when the same model holds for every person.
                    </p>
                    <p>
                        Standardizing to a target population reweights those same individual predictions to match the
                        target's distribution of variables such as age and sex <Cite id="muller2014" />. Here the target
                        population differs only in age. Each person's weight is the share of the target population at
                        the person's age divided by the share of the simulated population at that age. The fitted
                        coefficients and each person's predictions stay the same. Only the weights in the average
                        change.
                    </p>
                    <p>
                        Use “{TARGET_AGE.label}” below to change the target population. The true values for the target
                        are computed from the true model and the target's ages.
                    </p>
                </>
            ),
            sources: ['muller2014'],
            controls: (
                <div className="flex w-full flex-col gap-3">
                    <NumberControl
                        label={TARGET_AGE.label}
                        value={state.targetAge}
                        min={TARGET_AGE.min}
                        max={TARGET_AGE.max}
                        presets={[40, AGE_MEAN, 60]}
                        onChange={(targetAge) => update({ targetAge })}
                    />
                    {people}
                </div>
            ),
            figure: target ? (
                <div className="flex flex-col gap-4">
                    <LinePlot
                        xDomain={AGE_DOMAIN}
                        yDomain={[0, Math.max(...study.ageShares, ...target.ageShares) * 1.12]}
                        xTicks={AGE_TICKS}
                        xLabel="age"
                        yLabel="share of the population at each age"
                        height={210}
                        areas={[{ points: AGES.map((a, i) => [a, target.ageShares[i]]), tone: 'series-2' }]}
                        lines={[
                            { points: AGES.map((a, i) => [a, study.ageShares[i]]), tone: 'ink' },
                            { points: AGES.map((a, i) => [a, target.ageShares[i]]), tone: 'series-2' },
                        ]}
                        verticals={[
                            { value: age, label: `person ${person + 1}: weight ${fixed(weight, 2)}`, tone: 'ink' },
                        ]}
                        description={`Age distributions of the simulated population with mean age ${AGE_MEAN} and the target population with mean age ${state.targetAge}. ${who} is ${age} years old and has weight ${fixed(weight, 2)}.`}
                    />
                    <Legend
                        items={[
                            { label: `simulated population, mean age ${AGE_MEAN}`, tone: 'ink' },
                            { label: `target population, mean age ${state.targetAge}`, tone: 'series-2' },
                        ]}
                    />
                    <DifferenceCurves coefficients={b} person={{ age, female, difference: risk1 - risk0 }} />
                    <Legend
                        items={[
                            { label: 'predicted risk difference for women', tone: 'series-3' },
                            { label: 'predicted risk difference for men', tone: 'ink-3', dashed: true },
                        ]}
                    />
                    <Card>
                        <p>
                            {who} is {age} years old. The weight is the ratio of the two populations' shares at that
                            age.
                        </p>
                        <Formula>
                            {String.raw`w_i = \frac{P_{\text{target}}(\text{age}_i)}{P_{\text{simulated}}(\text{age}_i)} = \frac{${tex(targetShare, 4)}}{${tex(sourceShare, 4)}} = ${tex(weight, 2)}`}
                        </Formula>
                        <Formula>
                            {String.raw`\text{standardized risk difference} = \frac{\sum_i w_i\,(p_{1i} - p_{0i})}{\sum_i w_i} = ${tex(target.marginal.difference, 3)}`}
                        </Formula>
                    </Card>
                    <QuantityTable
                        caption={`The same fitted model averaged over the simulated population with mean age ${AGE_MEAN} and the target population with mean age ${state.targetAge}`}
                        columns={['Simulated estimate', 'Simulated true', 'Target estimate', 'Target true']}
                        rows={marginalRows(marginal, study.truth, target.marginal, target.truth)}
                    />
                    <PeopleTable
                        study={study}
                        selected={person}
                        onSelect={select}
                        analysis={analysis}
                        weights={target.weights}
                    />
                </div>
            ) : null,
        };

        const quantity = QUANTITIES.find((option) => option.id === state.quantity) ?? QUANTITIES[0];
        const summary = summarize(replicates, quantity.column);
        const estimate = marginal[quantity.id];
        const trueValue = study.truth[quantity.id];
        const places = quantity.id === 'difference' ? 3 : 2;
        const uncertaintyStep: Step = {
            label: LABELS[7][0],
            title: LABELS[7][1],
            slots: {
                peopleCount: n.toLocaleString(),
                replicatesTotal: replicates.total.toLocaleString(),
            },
            body: (
                <>
                    <p>
                        The marginal risk difference is computed from estimated coefficients and from a sample of
                        people. Both differ from sample to sample. The estimate therefore has a sampling distribution.
                    </p>
                    <p>
                        The bootstrap estimates that sampling distribution from the observed sample alone{' '}
                        <Cite id="efron1979" />. Each bootstrap replicate draws {n.toLocaleString()} people from the
                        sample with replacement. Some people are drawn more than once and others are omitted. The model
                        is refit to each replicate and the predictions are averaged again. The standard deviation of the
                        replicate estimates gives the standard error. Their middle 95% forms a 95% percentile interval.
                        Analyses that use g-computation often obtain standard errors from the bootstrap{' '}
                        <Cite id="snowden2011" />.
                    </p>
                    <p>
                        Because the data are simulated, the sampling distribution can also be shown directly. Click “New
                        studies” below to simulate {replicates.total.toLocaleString()} new studies from the true model
                        and repeat the whole analysis on each one.
                    </p>
                </>
            ),
            sources: ['efron1979', 'snowden2011'],
            controls: (
                <div className="flex w-full flex-col gap-2">
                    <Chips<ReplicateMode>
                        label="Replicates"
                        options={[
                            { id: 'bootstrap', label: 'Bootstrap' },
                            { id: 'studies', label: 'New studies' },
                        ]}
                        value={state.mode}
                        onChange={(mode) => update({ mode })}
                    />
                    <Chips<QuantityId>
                        label="Quantity"
                        options={QUANTITIES}
                        value={quantity.id}
                        onChange={(id) => update({ quantity: id })}
                    />
                </div>
            ),
            figure: (
                <div className="flex flex-col gap-4">
                    <p className="font-mono text-[12px] text-ink-2" role="status">
                        {state.mode === 'bootstrap' ? 'Bootstrap replicates' : 'New studies'}:{' '}
                        {replicates.done.toLocaleString()} of {replicates.total.toLocaleString()}
                    </p>
                    {summary && (
                        <ReplicatePlot
                            summary={summary}
                            label={`marginal ${quantity.label.toLowerCase()}`}
                            estimate={estimate}
                            trueValue={trueValue}
                            places={places}
                        />
                    )}
                    {summary && (
                        <QuantityTable
                            caption={
                                state.mode === 'bootstrap'
                                    ? `Marginal ${quantity.label.toLowerCase()}: this study's estimate and its bootstrap replicates`
                                    : `Marginal ${quantity.label.toLowerCase()}: estimates from new studies simulated from the true model`
                            }
                            columns={['Value']}
                            rows={[
                                { label: "This study's estimate", values: [estimate], places },
                                { label: 'True value', values: [trueValue], places },
                                { label: 'Mean of the replicates', values: [summary.mean], places },
                                {
                                    label: 'Standard deviation of the replicates',
                                    values: [summary.sd],
                                    places: places + 1,
                                },
                                {
                                    label: 'Middle 95% of the replicates',
                                    values: [`${fixed(summary.low, places)} to ${fixed(summary.high, places)}`],
                                },
                            ]}
                        />
                    )}
                </div>
            ),
        };

        return [dataStep, tableStep, modelStep, personStep, everyoneStep, oddsStep, populationStep, uncertaintyStep];
    }
}

// Each step's label in the step list and its heading.
const LABELS: [string, string][] = [
    ['The data', 'The data are simulated from a known model'],
    ['Marginalize a table', 'Marginalizing sums a joint distribution over one variable'],
    ['The model', 'A logistic regression estimates conditional quantities'],
    ['One person', "The model predicts one person's risk under each treatment"],
    ['Everyone', "Averaging everyone's predictions gives the marginal risks"],
    ['Marginal and conditional', 'The marginal odds ratio is not the average of the individual odds ratios'],
    ['Another population', 'A marginal quantity depends on the population it averages over'],
    ['Uncertainty', 'The marginal estimate differs from sample to sample'],
];

const sameTruth = (a: Coefficients, b: Coefficients) => a.every((value, i) => Math.abs(value - b[i]) < 1e-9);

function mean(values: ArrayLike<number>): number {
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[i];

    return values.length ? sum / values.length : 0;
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
    return (
        <div className="flex gap-2">
            <dt className="w-20 shrink-0 font-semibold text-ink">{term}</dt>
            <dd>{children}</dd>
        </div>
    );
}

// The people split by one variable, with the number who recovered in each group.
function groupsOf(study: Study, grouping: GroupingId): Group[] {
    const labels: Record<GroupingId, [string, string]> = {
        sex: ['Women', 'Men'],
        treatment: ['Treated', 'Untreated'],
        age: ['Under 50', '50 and over'],
    };
    const first = (i: number) =>
        grouping === 'sex'
            ? study.female[i] === 1
            : grouping === 'treatment'
              ? study.treated[i] === 1
              : study.age[i] < 50;
    const groups = labels[grouping].map((label) => ({ label, people: 0, recovered: 0 }));
    for (let i = 0; i < study.n; i++) {
        const group = groups[first(i) ? 0 : 1];
        group.people++;
        group.recovered += study.recovered[i];
    }

    return groups.filter((group) => group.people > 0);
}

interface DotsProps {
    study: Study;
    selected: number;
    onSelect: (person: number) => void;
}

// Everyone by age, treated above and untreated below. A filled dot recovered.
function AgeDots({ study, selected, onSelect }: DotsProps) {
    const dots = useMemo<PersonDot[]>(
        () =>
            Array.from({ length: study.n }, (_, i) => ({
                value: study.age[i],
                lane: study.treated[i] ? 0 : 1,
                tone: study.treated[i] ? 'series-2' : 'series-1',
                filled: study.recovered[i] === 1,
            })),
        [study],
    );
    const treated = mean(study.treated) * study.n;

    return (
        <div className="flex flex-col gap-2">
            <PersonDots
                dots={dots}
                lanes={['Treated', 'Untreated']}
                domain={AGE_DOMAIN}
                binWidth={1}
                ticks={AGE_TICKS}
                xLabel="age"
                selected={selected}
                onSelect={onSelect}
                description={`${study.n} simulated people by age. ${treated} are treated and ${study.n - treated} are untreated. ${Math.round(mean(study.recovered) * study.n)} recovered.`}
            />
            <Legend
                items={[
                    { label: 'treated, recovered', tone: 'series-2', dot: 'filled' },
                    { label: 'treated, did not recover', tone: 'series-2', dot: 'hollow' },
                    { label: 'untreated, recovered', tone: 'series-1', dot: 'filled' },
                    { label: 'untreated, did not recover', tone: 'series-1', dot: 'hollow' },
                ]}
            />
        </div>
    );
}

interface DifferenceDotsProps extends DotsProps {
    analysis: Analysis;
    truth: number;
}

// Each person's predicted risk difference as a dot, with their average marked.
function DifferenceDots({ study, analysis, selected, onSelect, truth }: DifferenceDotsProps) {
    const { dots, domain, binWidth } = useMemo(() => {
        const values = Array.from(analysis.risk1, (risk, i) => risk - analysis.risk0[i]);
        const lo = Math.floor(Math.min(...values) * 20) / 20;
        const hi = Math.max(lo + 0.05, Math.ceil(Math.max(...values) * 20) / 20);
        const dots: PersonDot[] = values.map((value, i) => ({
            value,
            lane: 0,
            tone: study.female[i] ? 'series-3' : 'ink-3',
            filled: true,
        }));

        return { dots, domain: [lo, hi] as [number, number], binWidth: (hi - lo) / 30 };
    }, [study, analysis]);
    const step = domain[1] - domain[0] > 0.5 ? 0.1 : 0.05;
    const ticks = Array.from(
        { length: Math.round((domain[1] - domain[0]) / step) + 1 },
        (_, i) => Math.round((domain[0] + i * step) * 100) / 100,
    );
    const average = analysis.marginal.difference;

    return (
        <PersonDots
            dots={dots}
            lanes={['']}
            domain={domain}
            binWidth={binWidth}
            ticks={ticks}
            format={(value) => fixed(value, 2)}
            xLabel="predicted risk difference"
            selected={selected}
            onSelect={onSelect}
            laneHeight={190}
            marks={[
                { value: average, label: `average ${fixed(average, 3)}`, tone: 'gold' },
                { value: truth, label: `true value ${fixed(truth, 3)}`, tone: 'ink' },
            ]}
            description={`Predicted risk difference for each of the ${study.n} people. Their average is the marginal risk difference of ${fixed(average, 3)}. The true value is ${fixed(truth, 3)}.`}
        />
    );
}

interface CurvesProps {
    coefficients: Coefficients;
    // 1 for women and 0 for men.
    sexes: number[];
    person?: { age: number; risk0: number; risk1: number };
    description: string;
}

// The model's probability of recovery at each age, untreated and treated.
function RiskCurves({ coefficients, sexes, person, description }: CurvesProps) {
    const lines: PlotLine[] = sexes.flatMap((female) =>
        [0, 1].map((treated) => ({
            points: AGES.map((a) => [a, expit(linearPredictor(coefficients, treated, a, female))] as [number, number]),
            tone: treated ? ('series-2' as const) : ('series-1' as const),
            dashed: female === 0,
        })),
    );

    return (
        <LinePlot
            xDomain={AGE_DOMAIN}
            yDomain={[0, 1]}
            xTicks={AGE_TICKS}
            yTicks={RISK_TICKS}
            formatY={(value) => fixed(value, 2)}
            xLabel="age"
            yLabel="probability of recovery"
            lines={lines}
            points={
                person && [
                    { x: person.age, y: person.risk0, tone: 'series-1' },
                    { x: person.age, y: person.risk1, tone: 'series-2' },
                ]
            }
            gap={
                person && {
                    x: person.age,
                    from: person.risk0,
                    to: person.risk1,
                    label: `difference ${fixed(person.risk1 - person.risk0, 3)}`,
                }
            }
            description={description}
        />
    );
}

interface DifferenceCurvesProps {
    coefficients: Coefficients;
    person: { age: number; female: number; difference: number };
}

// The predicted risk difference at each age, for women and for men.
function DifferenceCurves({ coefficients, person }: DifferenceCurvesProps) {
    const curve = (female: number) =>
        AGES.map(
            (a) =>
                [
                    a,
                    expit(linearPredictor(coefficients, 1, a, female)) -
                        expit(linearPredictor(coefficients, 0, a, female)),
                ] as [number, number],
        );
    const women = curve(1);
    const men = curve(0);
    const values = [...women, ...men].map(([, value]) => value);
    const lo = Math.min(0, Math.floor(Math.min(...values) * 10) / 10);
    const hi = Math.max(0.1, Math.ceil(Math.max(...values) * 10) / 10);
    const ticks = Array.from(
        { length: Math.round((hi - lo) / 0.1) + 1 },
        (_, i) => Math.round((lo + i * 0.1) * 10) / 10,
    );

    return (
        <LinePlot
            xDomain={AGE_DOMAIN}
            yDomain={[lo, hi]}
            xTicks={AGE_TICKS}
            yTicks={ticks}
            formatY={(value) => fixed(value, 1)}
            xLabel="age"
            yLabel="predicted risk difference"
            height={220}
            lines={[
                { points: women, tone: 'series-3' },
                { points: men, tone: 'ink-3', dashed: true },
            ]}
            points={[{ x: person.age, y: person.difference, tone: person.female ? 'series-3' : 'ink-3' }]}
            description="The fitted model's predicted risk difference at each age for women and men."
        />
    );
}

interface OddsProps {
    truth: Coefficients;
    fitted: Coefficients;
    marginal: number;
    trueMarginal: number;
    person: { age: number; oddsRatio: number; label: string };
}

// Each person's conditional odds ratio by age, against the marginal odds ratio.
function OddsRatioPlot({ truth, fitted, marginal, trueMarginal, person }: OddsProps) {
    const curve = (b: Coefficients) => AGES.map((a) => [a, Math.exp(b[1] + b[4] * a)] as [number, number]);
    const estimated = curve(fitted);
    const actual = curve(truth);
    const top = Math.max(
        marginal,
        trueMarginal,
        ...estimated.map(([, value]) => value),
        ...actual.map(([, value]) => value),
    );
    const step = top > 12 ? 5 : top > 6 ? 2 : 1;
    const hi = Math.ceil((top * 1.05) / step) * step;
    const ticks = Array.from({ length: Math.round(hi / step) + 1 }, (_, i) => i * step);

    return (
        <LinePlot
            xDomain={AGE_DOMAIN}
            yDomain={[0, hi]}
            xTicks={AGE_TICKS}
            yTicks={ticks}
            xLabel="age"
            yLabel="odds ratio for treatment"
            lines={[
                { points: actual, tone: 'ink-3', dashed: true, width: 1.8 },
                { points: estimated, tone: 'series-2' },
            ]}
            horizontals={[
                { value: trueMarginal, label: '', tone: 'ink' },
                { value: marginal, label: `marginal odds ratio ${fixed(marginal, 2)}`, tone: 'gold' },
            ]}
            points={[{ x: person.age, y: person.oddsRatio, tone: 'series-2', label: person.label }]}
            description={`Each person's estimated odds ratio for treatment runs from ${fixed(estimated[0][1], 2)} at age ${MIN_AGE} to ${fixed(estimated[estimated.length - 1][1], 2)} at age ${MAX_AGE}. The estimated marginal odds ratio is ${fixed(marginal, 2)} and the true value is ${fixed(trueMarginal, 2)}.`}
        />
    );
}

interface Summary {
    count: number;
    mean: number;
    sd: number;
    low: number;
    high: number;
    // Sorted finite values of the chosen quantity.
    sorted: Float64Array;
}

// Mean, SD, and the middle 95% of one quantity across the replicates computed so far.
function summarize(replicates: Replicates, column: number): Summary | undefined {
    const values: number[] = [];
    for (let r = 0; r < replicates.done; r++) {
        const value = replicates.values[r * 5 + column];
        if (Number.isFinite(value)) values.push(value);
    }
    if (values.length < 20) return undefined;

    const sorted = Float64Array.from(values).sort();
    const average = mean(sorted);
    let squares = 0;
    for (const value of sorted) squares += (value - average) ** 2;
    const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

    return {
        count: sorted.length,
        mean: average,
        sd: Math.sqrt(squares / (sorted.length - 1)),
        low: at(0.025),
        high: at(0.975),
        sorted,
    };
}

interface ReplicatePlotProps {
    summary: Summary;
    label: string;
    estimate: number;
    trueValue: number;
    places: number;
}

const BINS = 40;

// A histogram of the replicates with the study's estimate and the true value marked.
function ReplicatePlot({ summary, label, estimate, trueValue, places }: ReplicatePlotProps) {
    const { sorted } = summary;
    const at = (q: number) => sorted[Math.round(q * (sorted.length - 1))];
    const lo = Math.min(at(0.002), estimate, trueValue);
    const hi = Math.max(at(0.998), estimate, trueValue);
    const pad = (hi - lo) * 0.06 || 0.01;
    const domain: [number, number] = [lo - pad, hi + pad];
    const width = (domain[1] - domain[0]) / BINS;

    const counts = Array.from({ length: BINS }, () => 0);
    for (const value of sorted) {
        const bin = Math.floor((value - domain[0]) / width);
        if (bin >= 0 && bin < BINS) counts[bin]++;
    }
    const tallest = Math.max(1, ...counts);
    const outline: [number, number][] = [[domain[0], 0]];
    counts.forEach((count, bin) => {
        outline.push([domain[0] + bin * width, count], [domain[0] + (bin + 1) * width, count]);
    });
    outline.push([domain[1], 0]);

    return (
        <LinePlot
            xDomain={domain}
            yDomain={[0, tallest * 1.08]}
            xTicks={niceTicks(domain)}
            formatX={(value) => fixed(value, value % 1 === 0 ? 0 : places === 3 ? 2 : 1)}
            xLabel={label}
            height={270}
            areas={[{ points: outline, tone: 'series-1' }]}
            lines={[{ points: outline, tone: 'series-1', straight: true, width: 1.8 }]}
            verticals={[
                { value: trueValue, label: `true value ${fixed(trueValue, places)}`, tone: 'gold' },
                { value: estimate, label: `this study's estimate ${fixed(estimate, places)}`, tone: 'ink' },
            ]}
            description={`${summary.count} replicates of the ${label}. Their mean is ${fixed(summary.mean, places)} and the middle 95% runs from ${fixed(summary.low, places)} to ${fixed(summary.high, places)}. This study's estimate is ${fixed(estimate, places)} and the true value is ${fixed(trueValue, places)}.`}
        >
            {(x, y) => (
                <line
                    x1={x(summary.low)}
                    x2={x(summary.high)}
                    y1={y(0) - 5}
                    y2={y(0) - 5}
                    className="stroke-ink"
                    strokeWidth={4}
                    strokeLinecap="round"
                >
                    <title>Middle 95% of the replicates</title>
                </line>
            )}
        </LinePlot>
    );
}

// About six round tick values inside a domain.
function niceTicks([lo, hi]: [number, number]): number[] {
    const raw = (hi - lo) / 6;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * power).find((candidate) => candidate >= raw) ?? raw;
    const ticks: number[] = [];
    for (let tick = Math.ceil(lo / step) * step; tick <= hi + 1e-9; tick += step) {
        ticks.push(Math.round(tick / step) * step);
    }

    return ticks.map((tick) => Number(tick.toPrecision(10)));
}
