// Every source the site cites. Pages cite by id with <Cite id="…" /> and list
// a step's sources with `sources: […]`; the id type makes a missing entry a
// compile error. `npm run refs:check` verifies each link: a DOI must resolve
// and its Crossref title must contain `verify.title`; any other URL must load
// and contain `verify.text`. A table page that renders in JavaScript names the
// data file behind it in `verify.at`, and the text is checked there.
// See .agents/skills/citations/SKILL.md.
//
// This file is plain data with type annotations only, so the checker can
// import it directly with Node's type stripping.

export interface Reference {
    // Short author list as cited: "Yengo et al.", "Hald", "NCD Risk Factor Collaboration".
    authors: string;
    year: number;
    title: string;
    // Journal, publisher, or site, with volume and pages where they exist.
    venue: string;
    url: string;
    doi?: string;
    // `at` is where `text` is checked when `url` itself cannot show it.
    verify: { title?: string; text?: string; at?: string };
    // The specific claims this source backs on the site, with pages or sections.
    supports: string[];
}

export const REFERENCES = {
    hald1998: {
        authors: 'Hald',
        year: 1998,
        title: 'A History of Mathematical Statistics from 1750 to 1930',
        venue: 'Wiley. Table of contents hosted by the University of York',
        url: 'https://www.york.ac.uk/depts/maths/histstat/haldcontents.htm',
        verify: { text: 'The Hypothesis of Elementary Errors by Hagen, 1837, and Bessel, 1838' },
        supports: [
            "De Moivre found the normal curve in 1733 as an approximation to the binomial (§2.3, De Moivre's Theorem, 1733).",
            "Gauss derived the normal distribution for measurement errors in 1809 (§18.1, Gauss's Derivation of the Normal Distribution and the Method of Least Squares, 1809, p. 351).",
            'Hagen proposed in 1837 that an error is the sum of many small elementary errors (§18.4, p. 365).',
        ],
    },
    teets1999: {
        authors: 'Teets and Whitehead',
        year: 1999,
        title: 'The Discovery of Ceres: How Gauss Became Famous',
        venue: 'Mathematics Magazine 72(2), 83–93',
        url: 'https://doi.org/10.1080/0025570X.1999.11996710',
        doi: '10.1080/0025570x.1999.11996710',
        verify: { title: 'The Discovery of Ceres' },
        supports: [
            'Piazzi discovered Ceres in 1801 and lost it behind the Sun.',
            'Gauss, then 24, computed its orbit from Piazzi’s observations, and Ceres was found again near his prediction.',
        ],
    },
    yengo2022: {
        authors: 'Yengo et al.',
        year: 2022,
        title: 'A saturated map of common genetic variants associated with human height',
        venue: 'Nature 610, 704–712',
        url: 'https://doi.org/10.1038/s41586-022-05275-y',
        doi: '10.1038/s41586-022-05275-y',
        verify: { title: 'A saturated map of common genetic variants associated with human height' },
        supports: [
            'A genome-wide association study of 5.4 million people (abstract).',
            '12,111 independent variants significantly associated with height (abstract).',
            'They account for 40% of the variance in height in populations of European ancestry (abstract).',
        ],
    },
    silventoinen2003: {
        authors: 'Silventoinen et al.',
        year: 2003,
        title: 'Heritability of adult body height: a comparative study of twin cohorts in eight countries',
        venue: 'Twin Research 6(5), 399–408',
        url: 'https://doi.org/10.1375/136905203770326402',
        doi: '10.1375/136905203770326402',
        verify: { title: 'Heritability of Adult Body Height' },
        supports: [
            'Heritability of height among women ranged from 0.68 to 0.84 across eight countries; among men, 0.87 to 0.93 (abstract).',
            'Mean height of women was 163 cm in Italy and 171 cm in the Netherlands; of men, 177 cm and 184 cm (abstract).',
        ],
    },
    jelenkovic2016: {
        authors: 'Jelenkovic et al.',
        year: 2016,
        title: 'Genetic and environmental influences on adult human height across birth cohorts from 1886 to 1994',
        venue: 'eLife 5, e20320',
        url: 'https://doi.org/10.7554/eLife.20320',
        doi: '10.7554/elife.20320',
        verify: { title: 'Genetic and environmental influences on adult human height across birth cohorts' },
        supports: [
            'Among women in 40 twin cohorts, the standard deviation of adult height was 7.00 cm for those born 1960–1969, 7.27 cm for 1970–1979, and 7.07 cm for 1980–1994 (Table 1, all cohorts).',
            'The standard deviation differs by region: among women born 1980–1994 it was 6.77 cm in Europe, 6.96 cm in North America and Australia, and 5.74 cm in East Asia (Table 1).',
            'Twins born 1980–1994, mean and SD of adult height in cm (Table 1): all cohorts, women 164.7 and 7.07, men 178.4 and 7.59; Europe, women 165.6 and 6.77, men 178.8 and 7.22; North America and Australia, women 164.9 and 6.96, men 179.4 and 7.49; East Asia, women 159.8 and 5.74, men 173.1 and 6.37.',
        ],
    },
    ncdrisc2016: {
        authors: 'NCD Risk Factor Collaboration',
        year: 2016,
        title: 'A century of trends in adult human height',
        venue: 'eLife 5, e13410',
        url: 'https://doi.org/10.7554/eLife.13410',
        doi: '10.7554/elife.13410',
        verify: { title: 'A century of trends in adult human height' },
        supports: [
            'Over the century of birth years studied, South Korean women became 20.2 cm taller on average, while adult height changed little in some countries (abstract).',
        ],
    },
    brown1828: {
        authors: 'Brown',
        year: 1828,
        title: 'A brief account of microscopical observations made in the months of June, July and August 1827, on the particles contained in the pollen of plants',
        venue: 'The Philosophical Magazine 4(21), 161–173',
        url: 'https://doi.org/10.1080/14786442808674769',
        doi: '10.1080/14786442808674769',
        verify: { title: 'A brief account of microscopical observations' },
        supports: ['In 1827 Brown observed particles from pollen moving in water under a microscope.'],
    },
    einstein1905: {
        authors: 'Einstein',
        year: 1905,
        title: 'Über die von der molekularkinetischen Theorie der Wärme geforderte Bewegung von in ruhenden Flüssigkeiten suspendierten Teilchen',
        venue: 'Annalen der Physik 322(8), 549–560',
        url: 'https://doi.org/10.1002/andp.19053220806',
        doi: '10.1002/andp.19053220806',
        verify: { title: 'molekularkinetischen Theorie der Wärme' },
        supports: [
            'Einstein explained the motion of suspended particles by collisions with molecules and predicted a mean displacement that grows with the square root of time.',
        ],
    },
    perrinNobel: {
        authors: 'NobelPrize.org',
        year: 1926,
        title: 'Jean Baptiste Perrin – Facts',
        venue: 'The Nobel Prize in Physics 1926',
        url: 'https://www.nobelprize.org/prizes/physics/1926/perrin/facts/',
        verify: { text: 'In 1908 he could substantiate this through experimentation' },
        supports: [
            'In 1908 Perrin confirmed in experiments that Brownian motion is caused by collisions with molecules, as Einstein proposed.',
        ],
    },
    acsTravelTime2025: {
        authors: 'U.S. Census Bureau',
        year: 2026,
        title: 'Travel Time to Work. 2025 1-Year Estimates, Table B08303',
        venue: 'American Community Survey',
        url: 'https://data.census.gov/table/ACSDT1Y2025.B08303?g=010XX00US',
        verify: {
            // The United States row: the total, its margin of error, then "Less than 5 minutes".
            text: '0100000US|143926060|174054|3944569|',
            at: 'https://www2.census.gov/programs-surveys/acs/summary_file/2025/table-based-SF/data/1YRData/acsdt1y2025-b08303.dat',
        },
        supports: [
            'The table covers workers 16 years and over who did not work from home: 143,926,060 in the United States (table shell and the US row of the summary file).',
            'Counts by travel time in the US row: under 5 minutes 3,944,569; 5 to 9, 13,254,656; 10 to 14, 18,492,055; 15 to 19, 21,567,485; 20 to 24, 20,084,377; 25 to 29, 10,137,366; 30 to 34, 19,662,888; 35 to 39, 4,996,250; 40 to 44, 5,930,301; 45 to 59, 12,174,408; 60 to 89, 9,269,392; 90 or more, 4,412,313.',
            'The last bracket is "90 or more minutes", with no upper limit (table shell).',
        ],
    },
    acsHouseholdIncome2025: {
        authors: 'U.S. Census Bureau',
        year: 2026,
        title: 'Household Income in the Past 12 Months (in 2025 Inflation-Adjusted Dollars). 2025 1-Year Estimates, Table B19001',
        venue: 'American Community Survey',
        url: 'https://data.census.gov/table/ACSDT1Y2025.B19001?g=010XX00US',
        verify: {
            // The United States row: the total, its margin of error, then "Less than $10,000".
            text: '0100000US|134063422|130863|6907494|',
            at: 'https://www2.census.gov/programs-surveys/acs/summary_file/2025/table-based-SF/data/1YRData/acsdt1y2025-b19001.dat',
        },
        supports: [
            'The table covers households: 134,063,422 in the United States (table shell and the US row of the summary file).',
            'Counts by income in the US row: under $10,000, 6,907,494; $10,000 to $14,999, 4,122,559; $15,000 to $19,999, 3,562,681; $20,000 to $24,999, 4,134,814; $25,000 to $29,999, 3,798,283; $30,000 to $34,999, 4,244,777; $35,000 to $39,999, 4,115,542; $40,000 to $44,999, 4,418,938; $45,000 to $49,999, 4,088,045; $50,000 to $59,999, 8,349,679; $60,000 to $74,999, 12,163,886; $75,000 to $99,999, 16,814,245; $100,000 to $124,999, 13,869,394; $125,000 to $149,999, 10,149,590; $150,000 to $199,999, 13,521,827; $200,000 or more, 19,801,668.',
            'The last bracket is "$200,000 or more", with no upper limit (table shell).',
        ],
    },
    nhanesBloodLead2023: {
        authors: 'National Center for Health Statistics',
        year: 2024,
        title: 'Lead, Cadmium, Total Mercury, Selenium, & Manganese – Blood (PBCD_L). National Health and Nutrition Examination Survey, August 2021–August 2023',
        venue: 'Centers for Disease Control and Prevention. Data documentation, codebook, and frequencies',
        url: 'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/PBCD_L.htm',
        verify: { text: '0.085 to 48.07' },
        supports: [
            'Blood lead (LBXBPB, in µg/dL) was measured for 7,586 participants, with values from 0.085 to 48.07 (codebook).',
            'Examined participants aged 1 year and older were eligible (Eligible Sample).',
            'The phlebotomy weight WTPH2YR is included in the file to address nonresponse to the blood draw (documentation text).',
            'The page links the public data file PBCD_L.xpt. The site bins LBXBPB from that file by 0.1 µg/dL, weighted by WTPH2YR; 0.6% of the weighted sample is at 5 µg/dL or more.',
        ],
    },
    mercer2016: {
        authors: 'Mercer',
        year: 2016,
        title: '5 key things to know about the margin of error in election polls',
        venue: 'Pew Research Center',
        url: 'https://www.pewresearch.org/short-reads/2016/09/08/understanding-the-margin-of-error-in-election-polls/',
        verify: { text: 'The margin of sampling error describes how close we can reasonably expect a survey result' },
        supports: [
            'The margin of sampling error describes how close a survey result can be expected to fall relative to the true population value ("What is the margin of error anyway?").',
            'A margin of error of plus or minus 3 percentage points at the 95% confidence level means that if the same survey were fielded 100 times, the result would be expected to be within 3 points of the true population value 95 of those times (same section).',
        ],
    },
    rethinkingHowell1: {
        authors: 'McElreath',
        year: 2026,
        title: 'Howell !Kung demography data (Howell1). rethinking: Statistical Rethinking book package, R package version 2.46',
        venue: 'GitHub. Data set documentation',
        url: 'https://github.com/rmcelreath/rethinking/blob/master/man/Howell1.Rd',
        verify: {
            text: 'Demographic data from Kalahari !Kung San people collected by Nancy Howell',
            at: 'https://raw.githubusercontent.com/rmcelreath/rethinking/master/man/Howell1.Rd',
        },
        supports: [
            'The data are "Demographic data from Kalahari !Kung San people collected by Nancy Howell" (description).',
            'The columns are height in cm, weight in kg, age in years, and an indicator for male (format).',
            'The site uses data/Howell1.csv from version 2.46 of the package: 544 people, of whom 352 are aged 18 or older (187 women and 165 men). The counts are computed from that file.',
        ],
    },
    mcelreath2026Geocentric: {
        authors: 'McElreath',
        year: 2026,
        title: 'Statistical Rethinking 2026, Lecture A03: Geocentric Models',
        venue: 'YouTube. Video lecture',
        url: 'https://www.youtube.com/watch?v=JX_UyidsQNg&list=PLDcUM9US4XdNOlqSyhe38US8mFgmqzI14&index=3',
        verify: {
            text: 'Statistical Rethinking 2026 - Lecture A03 - Geocentric Models',
            at: 'https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=JX_UyidsQNg&format=json',
        },
        supports: [
            "The lecture introduces linear regression with Howell's height and weight data. Erik supplied this link and description. The checker confirms the lecture's title and author only.",
        ],
    },
    tversky1974: {
        authors: 'Tversky and Kahneman',
        year: 1974,
        title: 'Judgment under Uncertainty: Heuristics and Biases',
        venue: 'Science 185(4157), 1124–1131',
        url: 'https://doi.org/10.1126/science.185.4157.1124',
        doi: '10.1126/science.185.4157.1124',
        verify: { title: 'Judgment under Uncertainty: Heuristics and Biases' },
        supports: [
            'The description, given as a former neighbor\'s: "Steve is very shy and withdrawn, invariably helpful, but with little interest in people, or in the world of reality. A meek and tidy soul, he has a need for order and structure, and a passion for detail." (p. 1124).',
            'The paper asks how people assess the probability that Steve has a particular occupation from a list: farmer, salesman, airline pilot, librarian, or physician (p. 1124).',
            'Research with problems of this type found that people order the occupations by probability and by similarity to the stereotype in exactly the same way (p. 1124).',
            'The fact that there are many more farmers than librarians in the population should enter into any reasonable estimate of the probability that Steve is a librarian rather than a farmer. The paper calls this the prior probability, or base-rate frequency (p. 1124). It gives no ratio.',
        ],
    },
    kahneman2011: {
        authors: 'Kahneman',
        year: 2011,
        title: 'Thinking, Fast and Slow',
        venue: 'Farrar, Straus and Giroux. Introduction, p. 7. The passage is quoted by Henderson (2024) at Econlib',
        url: 'https://www.econlib.org/kahneman-henderson-and-hooper-on-biases-and-bases/',
        verify: { text: 'more than 20 male farmers for each male librarian in the United States' },
        supports: [
            'The question asks the reader to assume that Steve was selected at random from a representative sample, and whether he is more likely to be a librarian or a farmer (Introduction, p. 7).',
            "The resemblance of Steve's personality to that of a stereotypical librarian strikes everyone immediately (p. 7).",
            'There are more than 20 male farmers for each male librarian in the United States (p. 7).',
            'Participants in the experiments ignored the relevant statistical facts and relied exclusively on resemblance (p. 7).',
        ],
    },
    sanderson2019: {
        authors: 'Sanderson',
        year: 2019,
        title: 'Bayes theorem, the geometry of changing beliefs',
        venue: '3Blue1Brown. Lesson and video, with a text adaptation by Josh Pullen',
        url: 'https://www.3blue1brown.com/lessons/bayes-theorem',
        verify: { text: 'Say, 200 farmers and 10 librarians' },
        supports: [
            'The lesson page embeds the video (YouTube id HZGCoVF3YvM) and is dated December 22, 2019.',
            'The presentation this page follows: a representative sample of 200 farmers and 10 librarians, the people in each group who fit the description, and the posterior as the librarians\' share of those who fit, 4/24 or 16.7% ("Thinking about a sample").',
            'The shares are stated as a guess for illustration: 40% of librarians and 10% of farmers fit the description ("Thinking about a sample").',
            'The same calculation drawn as areas of a 1×1 square, with the hypothesis filling the left part of the square at a width of P(H) ("Thinking with area").',
        ],
    },
    snowden2011: {
        authors: 'Snowden, Rose, and Mortimer',
        year: 2011,
        title: 'Implementation of G-Computation on a Simulated Data Set: Demonstration of a Causal Inference Technique',
        venue: 'American Journal of Epidemiology 173(7), 731–738',
        url: 'https://doi.org/10.1093/aje/kwq472',
        doi: '10.1093/aje/kwq472',
        verify: { title: 'Implementation of G-Computation on a Simulated Data Set' },
        supports: [
            'G-computation fits an outcome regression, predicts the outcome of each observation with the exposure set to 1 and then to 0 while "leaving their covariates at the observed values", and averages over the observed covariate distribution (main text and Question 2).',
            '"Implementation of the G-computation estimator is equivalent to using the marginal distribution of the covariates as the standard in standardization" (main text).',
            'The paper demonstrates the method on a simulated data set whose true marginal effect is known (abstract).',
            'Standard errors for the G-computation estimates came from a nonparametric bootstrap, because the standard errors that software reports are not correct for them (main text and the footnote of the results table).',
        ],
    },
    arelBundock2024: {
        authors: 'Arel-Bundock, Greifer, and Heiss',
        year: 2024,
        title: 'How to Interpret Statistical Models Using marginaleffects for R and Python',
        venue: 'Journal of Statistical Software 111(9)',
        url: 'https://doi.org/10.18637/jss.v111.i09',
        doi: '10.18637/jss.v111.i09',
        verify: { title: 'How to Interpret Statistical Models Using' },
        supports: [
            '"An average slope – or average marginal effect in the econometrics tradition – is simply the average of individual-level estimates of the slope" (section 3, “Average slopes”).',
            'When the comparison between average predictions (the "marginal" comparison) and the average of unit-level ("conditional") comparisons are not equal, the contrast is said to be "noncollapsible" (section 3, “Average comparisons”).',
            '"Contrasts specified as differences between (average) predictions are collapsible; most other contrasts, including ratios and ratios of odds, are noncollapsible" (section 3, “Average comparisons”).',
        ],
    },
    greenland1999: {
        authors: 'Greenland, Pearl, and Robins',
        year: 1999,
        title: 'Confounding and Collapsibility in Causal Inference',
        venue: 'Statistical Science 14(1), 29–46',
        url: 'https://doi.org/10.1214/ss/1009211805',
        doi: '10.1214/ss/1009211805',
        verify: { title: 'Confounding and Collapsibility in Causal Inference' },
        supports: [
            'The paper stresses "the importance of distinguishing confounding from noncollapsibility" (abstract).',
        ],
    },
    muller2014: {
        authors: 'Muller and MacLehose',
        year: 2014,
        title: 'Estimating predicted probabilities from logistic regression: different methods correspond to different target populations',
        venue: 'International Journal of Epidemiology 43(3), 962–970',
        url: 'https://doi.org/10.1093/ije/dyu029',
        doi: '10.1093/ije/dyu029',
        verify: { title: 'different methods correspond to different target populations' },
        supports: [
            'Marginal standardization sums predicted probabilities from a logistic regression "to a weighted average reflecting the confounder distribution in the target population" (abstract).',
            'To apply it, the exposure is set to one level for everyone in the data set and probabilities are predicted for everyone at their observed covariates; the method "has subsequently been explained as a special case of g-computation methods" (Methods).',
        ],
    },
    efron1979: {
        authors: 'Efron',
        year: 1979,
        title: 'Bootstrap Methods: Another Look at the Jackknife',
        venue: 'The Annals of Statistics 7(1), 1–26',
        url: 'https://doi.org/10.1214/aos/1176344552',
        doi: '10.1214/aos/1176344552',
        verify: { title: 'Bootstrap Methods: Another Look at the Jackknife' },
        supports: [
            'Given a random sample from an unknown distribution, the bootstrap estimates the sampling distribution of a quantity computed from the sample, using the observed data (abstract).',
        ],
    },
    daniel2020: {
        authors: 'Daniel et al.',
        year: 2020,
        title: 'Making apples from oranges: Comparing noncollapsible effect estimators and their standard errors after adjustment for different covariate sets',
        venue: 'Biometrical Journal 63(3), 528–557',
        url: 'https://doi.org/10.1002/bimj.201900297',
        doi: '10.1002/bimj.201900297',
        verify: { title: 'Making apples from oranges' },
        supports: [
            'Published online in December 2020 and in the March 2021 issue. Crossref gives 2020.',
            'Even in an ideal randomized trial, the odds ratio or hazard ratio comparing treated and untreated individuals changes upon including a baseline covariate in the model whenever that covariate is associated with the outcome (section 1.1).',
            'The marginal comparison first averages the two sigmoid curves over the distribution of the covariate and then compares the resulting odds. This explains the discrepancy between conditional and marginal effects and the attenuation of the marginal effect (section 1.1).',
            'With a common conditional log odds ratio, the marginal log odds ratio is closer to zero except when the covariates and outcome are conditionally independent given exposure or the conditional log odds ratio is zero (section 2.2).',
            'Both the conditional and the marginal odds ratio have a causal interpretation and neither is confounded, but they are in general not the same (section 2.2).',
            'Risk differences and risk ratios, from the identity and log links, are collapsible (section 1.1). Hazard ratios are noncollapsible (sections 1.1 and 2.2).',
            'Covariate adjustment increases the power to detect a non-null treatment effect but decreases the precision of the treatment effect estimator. The precision comparison is between estimators of different estimands (section 1.3).',
        ],
    },
    fda2023: {
        authors: 'FDA',
        year: 2023,
        title: 'Adjusting for Covariates in Randomized Clinical Trials for Drugs and Biological Products: Guidance for Industry',
        venue: 'US Food and Drug Administration, May 2023',
        url: 'https://www.fda.gov/regulatory-information/search-fda-guidance-documents/adjusting-covariates-randomized-clinical-trials-drugs-and-biological-products',
        verify: { text: 'Adjusting for Covariates in Randomized Clinical Trials for Drugs and Biological Products' },
        supports: [
            'Table 1 (section III.C, p. 6), a hypothetical target population: biomarker-positive and biomarker-negative subgroups are each 50% of the population. Success rates are 80.0% on the new drug and 33.3% on placebo in the positive subgroup, and 25.0% and 4.0% in the negative subgroup. The odds ratio is 8.0 in each subgroup. Combined, the rates are 52.5% and 18.7% and the odds ratio is 4.8.',
            'With odds ratios, the subgroup-specific conditional treatment effect can differ from the unconditional treatment effect even when all subgroup treatment effects are identical. "This is termed non-collapsibility (Agresti 2002), which is distinct from confounding and can occur despite randomization and large sample sizes" (section III.C, p. 5).',
            '"In trials with time-to-event outcomes, the hazard ratio can also be non-collapsible. Unlike the odds ratio or hazard ratio, the risk difference and relative risk are collapsible" (section III.C, p. 5).',
            'Sponsors should specify whether the treatment effect of interest in an analysis is a conditional or unconditional treatment effect (section III.C, p. 6).',
            'The PDF linked from the page (https://www.fda.gov/media/148910/download) was read for these claims.',
        ],
    },
    gail1984: {
        authors: 'Gail et al.',
        year: 1984,
        title: 'Biased estimates of treatment effect in randomized experiments with nonlinear regressions and omitted covariates',
        venue: 'Biometrika 71(3), 431–444',
        url: 'https://doi.org/10.1093/biomet/71.3.431',
        doi: '10.1093/biomet/71.3.431',
        verify: { title: 'Biased estimates of treatment effect in randomized experiments' },
        supports: [
            'Certain nonlinear regression models lead to biased estimates of treatment effect, even in randomized experiments, if needed covariates are omitted (summary).',
            'The asymptotic bias is zero if the regression of the response on treatment and covariates is linear or exponential (summary).',
        ],
    },
    nhanesBloodPressure2023: {
        authors: 'National Center for Health Statistics',
        year: 2024,
        title: 'Blood Pressure – Oscillometric Measurements (BPXO_L). National Health and Nutrition Examination Survey, August 2021–August 2023',
        venue: 'Centers for Disease Control and Prevention. Data documentation, codebook, and frequencies',
        url: 'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/BPXO_L.htm',
        verify: { text: 'three consecutive blood pressure (BP) and pulse measurements using an oscillometric device' },
        supports: [
            'The file holds three consecutive blood pressure readings per participant, taken with an oscillometric device (Component Description). The systolic readings are BPXOSY1, BPXOSY2, and BPXOSY3, in mmHg (codebook).',
            'Participants aged 8 years and older were eligible (Eligible Sample).',
            'The three readings were taken 60 seconds apart after five minutes of seated rest (Protocol and Procedure).',
            '"Exam sample weights should be used for analyses" (Analytic Notes). The site fits its models without them and says so.',
            'The page links the public data file BPXO_L.xpt. scripts/nhanes-blood-pressure.R joins it to DEMO_L.xpt and keeps the 5,543 participants aged 20 to 79 with at least one systolic reading. 5,527 of them have three readings, 12 have two, and 4 have one.',
        ],
    },
    nhanesDemographics2023: {
        authors: 'National Center for Health Statistics',
        year: 2024,
        title: 'Demographic Variables and Sample Weights (DEMO_L). National Health and Nutrition Examination Survey, August 2021–August 2023',
        venue: 'Centers for Disease Control and Prevention. Data documentation, codebook, and frequencies',
        url: 'https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2021/DataFiles/DEMO_L.htm',
        verify: { text: 'Individuals 80 and over are top-coded at 80 years of age' },
        supports: [
            'RIDAGEYR is age in years at screening, and everyone aged 80 and over is recorded as 80 (codebook). The site therefore stops at age 79.',
            'RIAGENDR records each participant as male or female (codebook).',
        ],
    },
    bauer2005: {
        authors: 'Bauer and Curran',
        year: 2005,
        title: 'Probing Interactions in Fixed and Multilevel Regression: Inferential and Graphical Techniques',
        venue: 'Multivariate Behavioral Research 40(3), 373–400',
        url: 'https://doi.org/10.1207/s15327906mbr4003_5',
        doi: '10.1207/s15327906mbr4003_5',
        verify: { title: 'Probing Interactions in Fixed and Multilevel Regression' },
        supports: [
            'The effect of a focal predictor at one value of a moderator is commonly called a simple slope (p. 374).',
            'The simple slope γ₁ + γ₃x₂ has variance Var(γ₁) + 2x₂·Cov(γ₁, γ₃) + x₂²·Var(γ₃) (Equations 12 and 13, p. 378).',
            'The Johnson–Neyman technique was developed to find the levels of a covariate at which a difference between group means is and is not statistically significant. It computes regions of significance and confidence bands (pp. 374–375).',
            'The boundaries of the regions of significance are the roots of a quadratic in the moderator (Equations 15 and 16, pp. 379–380), and they are the points where the confidence bands cross zero (p. 381).',
            'The confidence bands are narrowest at one value of the moderator, the center of accuracy (pp. 375 and 382).',
            'The bands use a pointwise critical value. Inferences for all values of the moderator at once need a larger critical value (pp. 382–383).',
        ],
    },
    gelman2020: {
        authors: 'Gelman, Hill, and Vehtari',
        year: 2020,
        title: 'Regression and Other Stories',
        venue: 'Cambridge University Press. Section 16.4, pp. 301–302',
        url: 'https://doi.org/10.1017/9781139161879',
        doi: '10.1017/9781139161879',
        verify: { title: 'Regression and Other Stories' },
        supports: [
            'With n people in two equal groups, the estimate of the main effect has standard error 2σ/√n. The interaction, a difference between two such differences across four equal groups, has standard error 4σ/√n. "The standard error of an interaction is roughly twice the standard error of the main effect" (p. 301).',
            'Estimating the interaction to the same accuracy as the main effect takes four times the sample size (p. 301). If the interaction is half the size of the main effect, the same relative precision takes 16 times the sample size (p. 302).',
            "The section was read in the authors' free PDF of the book at https://users.aalto.fi/~ave/ROS.pdf.",
        ],
    },
    aiNorton2003: {
        authors: 'Ai and Norton',
        year: 2003,
        title: 'Interaction terms in logit and probit models',
        venue: 'Economics Letters 80(1), 123–129',
        url: 'https://doi.org/10.1016/S0165-1765(03)00032-6',
        doi: '10.1016/s0165-1765(03)00032-6',
        verify: { title: 'Interaction terms in logit and probit models' },
        supports: [
            'In nonlinear models the magnitude of the interaction effect does not equal the marginal effect of the interaction term, and it can be of opposite sign (abstract).',
            'The interaction effect can be nonzero even when the coefficient of the interaction term is zero (introduction).',
            'The interaction effect depends on the values of the independent variables and may have different signs at different values (introduction).',
        ],
    },
    norton2004: {
        authors: 'Norton, Wang, and Ai',
        year: 2004,
        title: 'Computing interaction effects and standard errors in logit and probit models',
        venue: 'The Stata Journal 4(2), 154–167',
        url: 'https://doi.org/10.1177/1536867X0400400206',
        doi: '10.1177/1536867x0400400206',
        verify: { title: 'Computing Interaction Effects and Standard Errors in Logit and Probit Models' },
        supports: [
            'In logit and probit models the marginal effect of a change in both interacted variables is not equal to the marginal effect of changing the interaction term, and its sign may differ between observations (p. 154).',
            'The interaction effect could be nonzero even if the coefficient of the interaction term is zero, and the sign of that coefficient does not necessarily indicate the sign of the interaction effect (p. 156).',
        ],
    },
    vanderweele2014: {
        authors: 'VanderWeele and Knol',
        year: 2014,
        title: 'A Tutorial on Interaction',
        venue: 'Epidemiologic Methods 3(1), 33–72',
        url: 'https://doi.org/10.1515/em-2013-0005',
        doi: '10.1515/em-2013-0005',
        verify: { title: 'A Tutorial on Interaction' },
        supports: [
            'Interaction can be assessed on an additive scale or a multiplicative scale using risks, and the two relate to linear, log-linear, and logistic models (abstract).',
        ],
    },
    howell1979: {
        authors: 'Howell',
        year: 1979,
        title: 'Demography of the Dobe !Kung',
        venue: 'Academic Press. Reissued by Routledge, 2017',
        url: 'https://doi.org/10.4324/9780203793480',
        // The 1979 edition has no DOI. The link is the Routledge reissue's; its Crossref record confirms the title.
        verify: { text: 'Demography of the Dobe !Kung', at: 'https://api.crossref.org/works/10.4324/9780203793480' },
        supports: [
            "Nancy Howell's demographic study of the !Kung San of the Dobe area of the Kalahari, published in 1979 and reissued by Routledge in 2017 (title and publisher records).",
        ],
    },
    cramer2003: {
        authors: 'Cramer',
        year: 2003,
        title: 'The Origins of Logistic Regression',
        venue: 'Tinbergen Institute Discussion Paper 2002-119/4',
        url: 'https://doi.org/10.2139/ssrn.360300',
        doi: '10.2139/ssrn.360300',
        verify: { title: 'The Origins of Logistic Regression' },
        supports: [
            'In 1944 Berkson proposed the logistic function for bio-assay and coined the term "logit" by analogy to the "probit" of Bliss (§3, p. 9 of the discussion paper).',
            'Bliss introduced the term probit, short for "probability unit" (§3, p. 8).',
            'Verhulst named the logistic function in a paper in the Proceedings of the Belgian Royal Academy of 1845, as a model of population growth (§2, pp. 3–4).',
        ],
    },
    camilli1994: {
        authors: 'Camilli',
        year: 1994,
        title: "Teacher's Corner: Origin of the Scaling Constant d = 1.7 in Item Response Theory",
        venue: 'Journal of Educational and Behavioral Statistics 19(3), 293–295',
        url: 'https://doi.org/10.3102/10769986019003293',
        doi: '10.3102/10769986019003293',
        verify: { title: 'Origin of the Scaling Constant' },
        supports: [
            'The scaling constant d = 1.702 minimizes the maximum difference between the normal and logistic distribution functions (abstract).',
        ],
    },
    draper1993: {
        authors: 'Draper',
        year: 1993,
        title: 'Challenger USA Space Shuttle O-Ring',
        venue: 'UCI Machine Learning Repository. Data file o-ring-erosion-or-blowby.data',
        url: 'https://archive.ics.uci.edu/dataset/92/challenger+usa+space+shuttle+o+ring',
        verify: {
            // Flight 14: six O-rings, two with thermal distress, 53 °F, the coldest launch.
            text: '6 2 53 200 14',
            at: 'https://archive.ics.uci.edu/ml/machine-learning-databases/space-shuttle/o-ring-erosion-or-blowby.data',
        },
        supports: [
            'The data cover the 23 shuttle flights before Challenger, with the number of O-rings experiencing thermal distress and the launch temperature in °F for each (dataset page and variables table).',
            'The data file lists, in flight order, the O-rings at risk (6), the number with thermal distress, and the temperature: 0 at 66, 1 at 70, 0 at 69, 0 at 68, 0 at 67, 0 at 72, 0 at 73, 0 at 70, 1 at 57, 1 at 63, 1 at 70, 0 at 78, 0 at 67, 2 at 53, 0 at 67, 0 at 75, 0 at 70, 0 at 81, 0 at 76, 0 at 79, 2 at 75, 0 at 76, 1 at 58.',
            'This file is the "primary O-ring erosion and/or blowby" database (dataset page).',
            'Challenger exploded on 28 January 1986, and the explosion was traced to the failure of one of the three field joints on one of the two solid booster rockets. Each of the six field joints includes a primary and a secondary O-ring (dataset page).',
            'The temperature at launch was forecast to be 31 °F, and no previous liftoff temperature was under 53 °F (dataset page).',
        ],
    },
} satisfies Record<string, Reference>;

export type ReferenceId = keyof typeof REFERENCES;
