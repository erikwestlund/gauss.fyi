// Every source the site cites. Pages cite by id with <Cite id="…" /> and list
// a step's sources with `sources: […]`; the id type makes a missing entry a
// compile error. `npm run refs:check` verifies each link: a DOI must resolve
// and its Crossref title must contain `verify.title`; any other URL must load
// and contain `verify.text`. See .agents/skills/citations/SKILL.md.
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
    verify: { title?: string; text?: string };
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
} satisfies Record<string, Reference>;

export type ReferenceId = keyof typeof REFERENCES;
