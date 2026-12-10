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
    greenland1999: {
        authors: 'Greenland et al.',
        year: 1999,
        title: 'Confounding and collapsibility in causal inference',
        venue: 'Statistical Science 14(1), 29–46',
        url: 'https://doi.org/10.1214/ss/1009211805',
        doi: '10.1214/ss/1009211805',
        verify: { title: 'Confounding and Collapsibility in Causal Inference' },
        supports: [
            'The paper gives special attention to "the importance of distinguishing confounding from noncollapsibility" (abstract). Only the abstract was read.',
        ],
    },
} satisfies Record<string, Reference>;

export type ReferenceId = keyof typeof REFERENCES;
