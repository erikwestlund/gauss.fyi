import type { ReactNode } from 'react';

import { Cite } from '@/components/cite/Cite';
import { NumberControl } from '@/components/controls/NumberControl';
import { Tex } from '@/components/math/Tex';
import { TintedTex, tint } from '@/components/math/TintedTex';
import { BayesGrid, type Group, PersonIcon } from '@/components/viz/BayesGrid';
import { PosteriorCurve } from '@/components/viz/PosteriorCurve';
import { ShareBar } from '@/components/viz/ShareBar';
import {
    type BayesState,
    COLUMNS,
    type Counts,
    type Fraction,
    ROWS,
    TENTHS,
    countsOf,
    defaultBayesState,
    valueOf,
} from '@/lib/bayes';

import { type Step, Walkthrough } from './Walkthrough';

interface Props {
    state: BayesState;
    update: (change: Partial<BayesState>) => void;
    // Shown beside the step indicator, e.g. a Share button.
    actions?: ReactNode;
}

const frac = (n: number, d: number) => `\\frac{${n}}{${d}}`;
const texOf = ({ n, d }: Fraction) => (d === 1 ? `${n}` : frac(n, d));
const textOf = ({ n, d }: Fraction) => (d === 1 ? `${n}` : `${n}/${d}`);
// A percentage is exact when it needs at most one decimal place.
const isExact = ({ n, d }: Fraction) => (1000 * n) % d === 0;
const percentOf = (value: Fraction) => `${Number((100 * valueOf(value)).toFixed(1))}%`;
const texPercent = (value: Fraction) => `${isExact(value) ? '=' : '\\approx'} ${percentOf(value).replace('%', '\\%')}`;
const aboutPercent = (value: Fraction) => `${isExact(value) ? '' : 'about '}${percentOf(value)}`;
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const fits = (n: number) => (n === 1 ? 'fits' : 'fit');

const L = (tex: string) => tint('series-1', tex);
const F = (tex: string) => tint('series-2', tex);

// Bayes' rule on Tversky and Kahneman's description of Steve, one idea per
// step: the description, the prior as a grid of people, the likelihoods, the
// people the evidence leaves, the formula, a sandbox, the odds form, and a
// second piece of evidence. The grid presentation follows 3Blue1Brown.
export function BayesWalkthrough({ state, update, actions }: Props) {
    const counts = countsOf(state);
    const { librarians, farmers, people, fitLibrarians, fitFarmers, fit } = counts;
    const { prior, posterior, priorOdds, likelihoodRatio, posteriorOdds } = counts;

    const divide = (columns: number) =>
        update({ librarians: columns, farmers: state.librarians + state.farmers - columns });
    const setFit = (group: Group, tenths: number) =>
        update(group === 'librarians' ? { fitLibrarians: tenths } : { fitFarmers: tenths });

    const grid = (show: 'groups' | 'fit' | 'restricted') => (
        <BayesGrid
            librarians={state.librarians}
            farmers={state.farmers}
            fitLibrarians={state.fitLibrarians}
            fitFarmers={state.fitFarmers}
            show={show}
            onDivide={divide}
            onFit={setFit}
        />
    );

    const groupControls = (
        <>
            <NumberControl
                label="Librarians"
                value={librarians}
                min={COLUMNS.min * ROWS}
                max={COLUMNS.max * ROWS}
                step={ROWS}
                onChange={(value) => update({ librarians: value / ROWS })}
            />
            <NumberControl
                label="Farmers"
                value={farmers}
                min={COLUMNS.min * ROWS}
                max={COLUMNS.max * ROWS}
                step={ROWS}
                onChange={(value) => update({ farmers: value / ROWS })}
            />
        </>
    );
    const share = (label: string, tenths: number, key: keyof BayesState) => (
        <NumberControl
            label={label}
            value={tenths * 10}
            min={TENTHS.min * 10}
            max={TENTHS.max * 10}
            step={10}
            format={(value) => `${value}%`}
            onChange={(value) => update({ [key]: value / 10 })}
        />
    );
    const fitControls = (
        <>
            {share('Librarians who fit', state.fitLibrarians, 'fitLibrarians')}
            {share('Farmers who fit', state.fitFarmers, 'fitFarmers')}
        </>
    );

    // A likelihood times a prior, at full size inside the larger fraction.
    const product = (tenths: number, size: number) => `\\dfrac{${tenths}}{10} \\cdot \\dfrac{${size}}{${people}}`;
    const posteriorTex = `P(L \\mid E) = \\frac{${L(`${fitLibrarians}`)}}{${L(`${fitLibrarians}`)} + ${F(`${fitFarmers}`)}} = ${texOf(posterior)} ${texPercent(posterior)}`;
    const verdict =
        posterior.n * 2 === posterior.d
            ? 'A librarian and a farmer are equally likely.'
            : `Steve is more likely to be a ${posterior.n * 2 < posterior.d ? 'farmer' : 'librarian'}.`;

    const steps: Step[] = [
        {
            label: 'The description',
            title: 'The description of Steve resembles the stereotype of a librarian',
            body: (
                <>
                    <p>
                        Amos Tversky and Daniel Kahneman used the description below in a 1974 paper on how people judge
                        probabilities <Cite id="tversky1974" />. They asked how people assess the probability that Steve
                        has a particular occupation such as librarian or farmer. Research they cite found that people
                        rank the occupations by how closely Steve resembles the stereotype of each one.
                    </p>
                    <p>
                        The description resembles the stereotype of a librarian <Cite id="kahneman2011" />. In this
                        walkthrough Steve is either a librarian or a farmer. The following steps calculate the
                        probability of each.
                    </p>
                </>
            ),
            sources: ['tversky1974', 'kahneman2011'],
            figure: (
                <figure className="flex max-w-2xl flex-col gap-4 rounded-2xl bg-paper-2 px-6 py-5">
                    <blockquote className="text-lg leading-relaxed text-ink">
                        “Steve is very shy and withdrawn, invariably helpful, but with little interest in people, or in
                        the world of reality. A meek and tidy soul, he has a need for order and structure, and a passion
                        for detail.”
                    </blockquote>
                    <figcaption className="text-sm text-ink-2">
                        A former neighbor’s description of Steve <Cite id="tversky1974" />
                    </figcaption>
                    <div className="flex flex-wrap gap-8 border-t border-rule pt-4">
                        <span className="flex items-center gap-2 font-mono text-sm text-ink-2">
                            <PersonIcon group="librarians" filled={false} size={34} /> Librarian
                        </span>
                        <span className="flex items-center gap-2 font-mono text-sm text-ink-2">
                            <PersonIcon group="farmers" filled={false} size={34} /> Farmer
                        </span>
                    </div>
                </figure>
            ),
        },
        {
            label: 'The prior',
            title: 'The prior is the share of librarians before any evidence',
            slots: {
                priorFormula: (
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`P(L) = \\frac{${L(`${librarians}`)}}{${L(`${librarians}`)} + ${F(`${farmers}`)}} = ${texOf(prior)} ${texPercent(prior)}`}
                    </TintedTex>
                ),
            },
            body: (
                <>
                    <p>
                        Tversky and Kahneman noted that the population has many more farmers than librarians and that
                        this should enter any reasonable estimate of the probability <Cite id="tversky1974" />. Kahneman
                        later wrote that the United States has more than 20 male farmers for each male librarian{' '}
                        <Cite id="kahneman2011" />.
                    </p>
                    <p>
                        The share of librarians in a population is their base rate. Before taking the description into
                        account, the probability that a randomly chosen person is a librarian equals this base rate.
                        This probability is the prior, written <Tex>{'P(L)'}</Tex>.
                    </p>
                    <p>
                        The grid below starts with 10 librarians and 200 farmers, the sample in the 3Blue1Brown lesson{' '}
                        <Cite id="sanderson2019" />. Steve is one person chosen at random from the grid. Drag the
                        divider in the grid below to change the share of librarians. “Librarians” and “Farmers” below
                        set the size of each group.
                    </p>
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`P(L) = \\frac{${L(`${librarians}`)}}{${L(`${librarians}`)} + ${F(`${farmers}`)}} = ${texOf(prior)} ${texPercent(prior)}`}
                    </TintedTex>
                </>
            ),
            sources: ['tversky1974', 'kahneman2011', 'sanderson2019'],
            controls: groupControls,
            figure: (
                <Figure>
                    {grid('groups')}
                    <Legend counts={counts} />
                </Figure>
            ),
        },
        {
            label: 'The likelihood',
            title: 'The likelihood is the share of each group who fit the description',
            slots: {
                likelihoodFormula: (
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`${L(`P(E \\mid L) = ${frac(fitLibrarians, librarians)} = ${state.fitLibrarians * 10}\\%`)} \\qquad ${F(`P(E \\mid F) = ${frac(fitFarmers, farmers)} = ${state.fitFarmers * 10}\\%`)}`}
                    </TintedTex>
                ),
            },
            body: (
                <>
                    <p>
                        The description is the evidence, written <Tex>E</Tex>. In probability notation the vertical bar
                        means “given.” The share of librarians who fit the description is therefore the probability of
                        observing the evidence given that Steve is a librarian, <Tex>{'P(E \\mid L)'}</Tex>. This
                        probability is the likelihood. Farmers have their own likelihood, <Tex>{'P(E \\mid F)'}</Tex>.
                    </p>
                    <p>
                        These shares are assumptions. The 3Blue1Brown lesson uses 40% of librarians and 10% of farmers
                        as an illustration <Cite id="sanderson2019" />. This page starts with the same numbers. The
                        filled figures below represent the people who fit the description. Drag the handle beside each
                        group in the grid below to change the share who fit. “Librarians who fit” and “Farmers who fit”
                        below set the same shares.
                    </p>
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`${L(`P(E \\mid L) = ${frac(fitLibrarians, librarians)} = ${state.fitLibrarians * 10}\\%`)} \\qquad ${F(`P(E \\mid F) = ${frac(fitFarmers, farmers)} = ${state.fitFarmers * 10}\\%`)}`}
                    </TintedTex>
                </>
            ),
            sources: ['sanderson2019'],
            controls: fitControls,
            figure: (
                <Figure>
                    {grid('fit')}
                    <Legend counts={counts} fit />
                </Figure>
            ),
        },
        {
            label: 'The evidence',
            title: 'The posterior is the librarians’ share of the people who fit',
            slots: {
                fitLibrariansText: count(fitLibrarians, 'librarian'),
                fitFarmersText: count(fitFarmers, 'farmer'),
                posteriorFraction: `${fitLibrarians}/${fit}`,
                posteriorPercent: aboutPercent(posterior),
                verdictText: `${verdict}${
                    likelihoodRatio.n > likelihoodRatio.d && posterior.n * 2 < posterior.d
                        ? ' A librarian is more likely than a farmer to fit the description. Steve is still more likely to be a farmer because the grid has many more farmers.'
                        : ''
                }`,
                posteriorFormula: (
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {posteriorTex}
                    </TintedTex>
                ),
            },
            body: (
                <>
                    <p>
                        Steve fits the description. He must be one of the people represented by the filled figures. The
                        probability that Steve is a librarian is now the librarians’ share among the people who fit.
                        This updated probability of being a librarian given the evidence is the posterior, written{' '}
                        <Tex>{'P(L \\mid E)'}</Tex>. The grid below fades the people who do not fit.
                    </p>
                    <p>
                        {count(fitLibrarians, 'librarian')} and {count(fitFarmers, 'farmer')} fit the description. The
                        posterior is {fitLibrarians}/{fit} ({aboutPercent(posterior)}). {verdict}
                        {likelihoodRatio.n > likelihoodRatio.d &&
                            posterior.n * 2 < posterior.d &&
                            ' A librarian is more likely than a farmer to fit the description. Steve is still more likely to be a farmer because the grid has many more farmers.'}
                    </p>
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {posteriorTex}
                    </TintedTex>
                </>
            ),
            figure: (
                <Figure>
                    {grid('restricted')}
                    <Remaining counts={counts} />
                </Figure>
            ),
        },
        {
            label: 'Bayes’ formula',
            title: 'Bayes’ rule states the same calculation with probabilities',
            slots: {
                countsParagraph: (
                    <p>
                        Each count comes from a prior and a likelihood. The {count(fitLibrarians, 'librarian')} who{' '}
                        {fits(fitLibrarians)} {fitLibrarians === 1 ? 'is' : 'are'} the {people} people times the prior{' '}
                        {librarians}/{people} times the likelihood {state.fitLibrarians}/10. The{' '}
                        {count(fitFarmers, 'farmer')} who {fits(fitFarmers)} {fitFarmers === 1 ? 'is' : 'are'} {people}{' '}
                        × {farmers}/{people} × {state.fitFarmers}/10. Dividing the librarians who fit by everyone who
                        fits cancels the total count of {people}, leaving Bayes’ rule.
                    </p>
                ),
                bayesFormula: (
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`\\begin{aligned}
P(L \\mid E) &= \\frac{${L('P(E \\mid L)\\,P(L)')}}{${L('P(E \\mid L)\\,P(L)')} + ${F('P(E \\mid F)\\,P(F)')}} \\\\[1.2ex]
&= \\frac{${L(product(state.fitLibrarians, librarians))}}{${L(product(state.fitLibrarians, librarians))} + ${F(product(state.fitFarmers, farmers))}} \\\\[1.2ex]
&= \\frac{${L(`${fitLibrarians}`)}}{${L(`${fitLibrarians}`)} + ${F(`${fitFarmers}`)}} = ${texOf(posterior)} ${texPercent(posterior)}
\\end{aligned}`}
                    </TintedTex>
                ),
            },
            body: (
                <>
                    <p>
                        Each count comes from a prior and a likelihood. The {count(fitLibrarians, 'librarian')} who{' '}
                        {fits(fitLibrarians)} {fitLibrarians === 1 ? 'is' : 'are'} the {people} people times the prior{' '}
                        {librarians}/{people} times the likelihood {state.fitLibrarians}/10. The{' '}
                        {count(fitFarmers, 'farmer')} who {fits(fitFarmers)} {fitFarmers === 1 ? 'is' : 'are'} {people}{' '}
                        × {farmers}/{people} × {state.fitFarmers}/10. Dividing the librarians who fit by everyone who
                        fits cancels the total count of {people}, leaving Bayes’ rule.
                    </p>
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`\\begin{aligned}
P(L \\mid E) &= \\frac{${L('P(E \\mid L)\\,P(L)')}}{${L('P(E \\mid L)\\,P(L)')} + ${F('P(E \\mid F)\\,P(F)')}} \\\\[1.2ex]
&= \\frac{${L(product(state.fitLibrarians, librarians))}}{${L(product(state.fitLibrarians, librarians))} + ${F(product(state.fitFarmers, farmers))}} \\\\[1.2ex]
&= \\frac{${L(`${fitLibrarians}`)}}{${L(`${fitLibrarians}`)} + ${F(`${fitFarmers}`)}} = ${texOf(posterior)} ${texPercent(posterior)}
\\end{aligned}`}
                    </TintedTex>
                    <p>
                        Each prior is a width in the grid and each likelihood is a height. Each product is the area of a
                        filled region. The 3Blue1Brown lesson calls this view “thinking with area”{' '}
                        <Cite id="sanderson2019" />. The posterior is the librarians’ filled area as a share of all the
                        filled area. Drag the divider or either handle in the grid below to change the numbers in the
                        formula.
                    </p>
                </>
            ),
            sources: ['sanderson2019'],
            figure: (
                <Figure>
                    {grid('fit')}
                    <Areas state={state} counts={counts} />
                </Figure>
            ),
        },
        {
            label: 'Change the prior',
            title: 'The posterior changes with the prior and with both likelihoods',
            body: (
                <>
                    <p>
                        The posterior equals the prior when both groups fit the description equally often. The evidence
                        then favors neither group.
                    </p>
                    <p>
                        The curve below plots the posterior against the prior for the current likelihoods. The dashed
                        line marks where the posterior equals the prior. The dot marks the current prior and posterior.
                        Drag the divider in the grid below to move the dot along the curve. Drag the handle beside
                        either group to change the curve.
                    </p>
                </>
            ),
            controls: (
                <div className="flex w-full flex-col gap-2.5">
                    <div className="flex flex-wrap gap-2.5">{groupControls}</div>
                    <div className="flex flex-wrap gap-2.5">{fitControls}</div>
                    <div className="flex flex-wrap gap-2.5" role="group" aria-label="Presets">
                        <button type="button" className="btn" onClick={() => update({ librarians: 1, farmers: 20 })}>
                            20 farmers per librarian
                        </button>
                        <button type="button" className="btn" onClick={() => update({ librarians: 10, farmers: 10 })}>
                            Equal numbers
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ fitLibrarians: 9, fitFarmers: 1 })}
                        >
                            Strong description
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ fitLibrarians: 4, fitFarmers: 4 })}
                        >
                            Uninformative description
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => update({ ...defaultBayesState(), step: state.step })}
                        >
                            Reset
                        </button>
                    </div>
                </div>
            ),
            figure: (
                <Figure>
                    <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
                        <div className="flex min-w-0 flex-[3_1_20rem] flex-col gap-3">
                            {grid('fit')}
                            <Legend counts={counts} fit />
                        </div>
                        <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-2">
                            <PosteriorCurve
                                prior={valueOf(prior)}
                                likelihoodLibrarians={state.fitLibrarians / 10}
                                likelihoodFarmers={state.fitFarmers / 10}
                            />
                            <TintedTex className="overflow-x-auto text-[15px] text-ink">
                                {`\\begin{aligned} P(L) &= ${texOf(prior)} ${texPercent(prior)} \\\\[0.8ex] ${posteriorTex.replace('=', '&=')} \\end{aligned}`}
                            </TintedTex>
                        </div>
                    </div>
                </Figure>
            ),
        },
        {
            label: 'Odds',
            title: 'Posterior odds equal prior odds times the likelihood ratio',
            slots: {
                librariansCount: librarians,
                farmersCount: farmers,
                priorOdds: textOf(priorOdds),
                fitLibrariansTenths: `${state.fitLibrarians}/10`,
                fitFarmersTenths: `${state.fitFarmers}/10`,
                likelihoodRatio: textOf(likelihoodRatio),
                posteriorOdds: textOf(posteriorOdds),
                fitLibrariansText: count(fitLibrarians, 'librarian'),
                fitFarmersText: count(fitFarmers, 'farmer'),
                posteriorOddsN: posteriorOdds.n,
                posteriorOddsD: posteriorOdds.d,
                posteriorFraction: textOf(posterior),
                oddsFormula: (
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`\\begin{aligned}
\\underbrace{\\frac{P(L \\mid E)}{P(F \\mid E)}}_{\\text{posterior odds}} &= \\underbrace{\\frac{${L('P(L)')}}{${F('P(F)')}}}_{\\text{prior odds}} \\times \\underbrace{\\frac{${L('P(E \\mid L)')}}{${F('P(E \\mid F)')}}}_{\\text{likelihood ratio}} \\\\[1.2ex]
\\frac{${L(`${fitLibrarians}`)}}{${F(`${fitFarmers}`)}} &= \\frac{${L(`${librarians}`)}}{${F(`${farmers}`)}} \\times \\frac{${L(`${state.fitLibrarians}/10`)}}{${F(`${state.fitFarmers}/10`)}} = ${texOf(priorOdds)} \\times ${texOf(likelihoodRatio)} = ${texOf(posteriorOdds)}
\\end{aligned}`}
                    </TintedTex>
                ),
            },
            body: (
                <>
                    <p>
                        The odds of Steve being a librarian compared with a farmer equal the ratio of the two
                        probabilities. The prior odds are {librarians} to {farmers}, or {textOf(priorOdds)}. The
                        likelihood ratio divides the librarians’ likelihood by the farmers’ likelihood:{' '}
                        {state.fitLibrarians}/10 ÷ {state.fitFarmers}/10 = {textOf(likelihoodRatio)}. It measures how
                        many times as often a librarian fits the description as a farmer does.
                    </p>
                    <p>
                        The odds form of Bayes’ rule multiplies the prior odds by the likelihood ratio. The posterior
                        odds are {textOf(priorOdds)} × {textOf(likelihoodRatio)} = {textOf(posteriorOdds)}. That is the
                        same ratio as the {count(fitLibrarians, 'librarian')} to {count(fitFarmers, 'farmer')} who fit.
                        Odds of {posteriorOdds.n} to {posteriorOdds.d} correspond to a probability of {posteriorOdds.n}
                        /({posteriorOdds.n} + {posteriorOdds.d}) = {textOf(posterior)}. “Librarians who fit” and
                        “Farmers who fit” below change the likelihood ratio.
                    </p>
                    <TintedTex className="overflow-x-auto py-1 text-[13px] text-ink sm:text-base">
                        {`\\begin{aligned}
\\underbrace{\\frac{P(L \\mid E)}{P(F \\mid E)}}_{\\text{posterior odds}} &= \\underbrace{\\frac{${L('P(L)')}}{${F('P(F)')}}}_{\\text{prior odds}} \\times \\underbrace{\\frac{${L('P(E \\mid L)')}}{${F('P(E \\mid F)')}}}_{\\text{likelihood ratio}} \\\\[1.2ex]
\\frac{${L(`${fitLibrarians}`)}}{${F(`${fitFarmers}`)}} &= \\frac{${L(`${librarians}`)}}{${F(`${farmers}`)}} \\times \\frac{${L(`${state.fitLibrarians}/10`)}}{${F(`${state.fitFarmers}/10`)}} = ${texOf(priorOdds)} \\times ${texOf(likelihoodRatio)} = ${texOf(posteriorOdds)}
\\end{aligned}`}
                    </TintedTex>
                </>
            ),
            controls: fitControls,
            figure: (
                <Figure>
                    {grid('restricted')}
                    <Remaining counts={counts} />
                </Figure>
            ),
        },
        {
            label: 'A second fact',
            title: 'The posterior becomes the prior for a second fact',
            slots: {
                secondLibrariansPct: `${state.secondLibrarians * 10}%`,
                secondFarmersPct: `${state.secondFarmers * 10}%`,
                posteriorOdds: textOf(posteriorOdds),
                secondRatio: textOf(counts.secondRatio),
                secondOdds: textOf(counts.secondOdds),
                secondPosterior: textOf(counts.secondPosterior),
                secondPosteriorPct: aboutPercent(counts.secondPosterior),
                secondFormula: (
                    <Tex display className="overflow-x-auto py-1 text-ink">
                        {`\\underbrace{${texOf(priorOdds)}}_{\\text{prior odds}} \\times \\underbrace{${texOf(likelihoodRatio)}}_{\\text{description}} \\times \\underbrace{${texOf(counts.secondRatio)}}_{\\text{works indoors}} = ${texOf(counts.secondOdds)}`}
                    </Tex>
                ),
            },
            body: (
                <>
                    <p>
                        A second piece of evidence is that Steve works indoors. This page assumes as an illustration
                        that {state.secondLibrarians * 10}% of librarians and {state.secondFarmers * 10}% of farmers
                        work indoors. “Librarians who work indoors” and “Farmers who work indoors” below change these
                        shares.
                    </p>
                    <p>
                        The posterior from the description becomes the prior for the second piece of evidence. Its odds
                        of {textOf(posteriorOdds)} are multiplied by the new likelihood ratio of{' '}
                        {textOf(counts.secondRatio)}. The resulting posterior odds are {textOf(counts.secondOdds)}.
                        Those odds correspond to a probability of {textOf(counts.secondPosterior)} (
                        {aboutPercent(counts.secondPosterior)}).
                    </p>
                    <p>
                        This calculation assumes that librarians who fit the description are as likely to work indoors
                        as librarians who do not. It assumes the same for farmers. This assumption is conditional
                        independence. If the two facts tend to occur together within an occupation, multiplying both
                        likelihood ratios counts some of the same evidence twice.
                    </p>
                    <Tex display className="overflow-x-auto py-1 text-ink">
                        {`\\underbrace{${texOf(priorOdds)}}_{\\text{prior odds}} \\times \\underbrace{${texOf(likelihoodRatio)}}_{\\text{description}} \\times \\underbrace{${texOf(counts.secondRatio)}}_{\\text{works indoors}} = ${texOf(counts.secondOdds)}`}
                    </Tex>
                </>
            ),
            controls: (
                <>
                    {share('Librarians who work indoors', state.secondLibrarians, 'secondLibrarians')}
                    {share('Farmers who work indoors', state.secondFarmers, 'secondFarmers')}
                </>
            ),
            figure: (
                <Figure>
                    <Stage label="Before any evidence" value={prior} />
                    <Stage label="After the description" value={posterior} />
                    <Stage label="After the description and working indoors" value={counts.secondPosterior} />
                </Figure>
            ),
        },
    ];

    return <Walkthrough steps={steps} current={state.step} onChange={(step) => update({ step })} actions={actions} />;
}

function Figure({ children }: { children: ReactNode }) {
    return <div className="flex flex-col gap-4 rounded-2xl bg-paper-2 px-3 py-4 sm:px-5">{children}</div>;
}

// The two groups, with their counts and, once there is evidence, the people who fit it.
function Legend({ counts, fit = false }: { counts: Counts; fit?: boolean }) {
    const rows: [Group, string, number, number][] = [
        ['librarians', 'librarian', counts.librarians, counts.fitLibrarians],
        ['farmers', 'farmer', counts.farmers, counts.fitFarmers],
    ];

    return (
        <ul className="flex flex-wrap gap-x-6 gap-y-1.5 font-mono text-[13px] text-ink-2">
            {rows.map(([group, one, size, fitting]) => (
                <li key={group} className="flex items-center gap-1.5">
                    <PersonIcon group={group} filled={fit} />
                    <span>
                        {fit ? `${fitting} of ${count(size, one)} ${fits(fitting)} the description` : count(size, one)}
                    </span>
                </li>
            ))}
        </ul>
    );
}

// The people who fit the evidence, as a bar split between the two groups.
function Remaining({ counts }: { counts: Counts }) {
    const { fitLibrarians, fitFarmers, fit, posterior } = counts;

    return (
        <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-ink-2">The {fit} people who fit the description</h3>
            <ShareBar
                share={valueOf(posterior)}
                description={`${count(fitLibrarians, 'librarian')} and ${count(fitFarmers, 'farmer')} fit the description.`}
            />
            <div className="flex justify-between gap-4 font-mono text-[13px]">
                <span className="text-series-1">{count(fitLibrarians, 'librarian')}</span>
                <span className="text-right text-series-2">{count(fitFarmers, 'farmer')}</span>
            </div>
        </div>
    );
}

// Each filled region's area: its width (a prior) times its height (a likelihood).
function Areas({ state, counts }: { state: BayesState; counts: Counts }) {
    const { librarians, farmers, people, fitLibrarians, fitFarmers, fit, posterior } = counts;
    const cell = 'px-3 py-1.5 text-right font-mono tabular-nums';
    const rows = [
        {
            name: 'Librarians who fit',
            color: 'text-series-1',
            width: librarians,
            tenths: state.fitLibrarians,
            area: fitLibrarians,
        },
        { name: 'Farmers who fit', color: 'text-series-2', width: farmers, tenths: state.fitFarmers, area: fitFarmers },
    ];

    return (
        <div className="overflow-x-auto">
            <table className="text-[14px] text-ink-2">
                <caption className="pb-2 text-left text-ink-2">
                    Each row shows a filled region of the grid. The librarians’ share of the filled area is{' '}
                    {fitLibrarians}/{people} ÷ {fit}/{people} = {textOf(posterior)}.
                </caption>
                <thead className="border-b border-rule text-ink">
                    <tr>
                        <th className="py-1.5 pr-3 text-left font-semibold">Region</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Width (prior)</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Height (likelihood)</th>
                        <th className="px-3 py-1.5 text-right font-semibold">Area</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ name, color, width, tenths, area }) => (
                        <tr key={name} className="border-b border-rule/50">
                            <th scope="row" className={`py-1.5 pr-3 text-left font-semibold ${color}`}>
                                {name}
                            </th>
                            <td className={cell}>
                                {width}/{people}
                            </td>
                            <td className={cell}>{tenths}/10</td>
                            <td className={cell}>
                                {area}/{people}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// One stage of updating: the probability that Steve is a librarian, as a bar.
function Stage({ label, value }: { label: string; value: Fraction }) {
    return (
        <div className="flex flex-col gap-1">
            <div className="flex flex-wrap justify-between gap-x-4 text-sm">
                <h3 className="font-semibold text-ink-2">{label}</h3>
                <span className="font-mono text-series-1">
                    Librarian: {textOf(value)} {isExact(value) ? '=' : '≈'} {percentOf(value)}
                </span>
            </div>
            <ShareBar
                share={valueOf(value)}
                description={`${label}, the probability that Steve is a librarian is ${aboutPercent(value)}.`}
            />
        </div>
    );
}
