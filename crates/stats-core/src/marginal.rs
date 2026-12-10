//! A simulated treatment study, a logistic regression fit to it, and the
//! marginal quantities computed from the fit.
//!
//! Each person has an age in whole years, a sex, a treatment `x`, and a binary
//! outcome `y` drawn from a known logistic model:
//!
//! ```text
//! logit P(y = 1) = β₀ + β₁·x + β₂·age + β₃·female + β₄·x·age
//! ```
//!
//! The model is fit by iteratively reweighted least squares. Marginalizing the
//! fit means predicting every person's risk with `x` set to 0 and with `x` set
//! to 1, then averaging each set of predictions over the people
//! (g-computation, or standardization). Weights on the people standardize to a
//! different population.
//!
//! Ages come from a normal curve cut to whole years between [`MIN_AGE`] and
//! [`MAX_AGE`], so the covariate distribution is a finite table and the true
//! marginal quantities are exact sums.

use crate::rng::DrawRng;
use crate::{Error, Result, finite, positive};

/// Terms in the model, in coefficient order: intercept, x, age, female, x·age.
pub const TERMS: usize = 5;
pub const MIN_AGE: u32 = 20;
pub const MAX_AGE: u32 = 85;
pub const MAX_PEOPLE: u32 = 200_000;
pub const MAX_REPLICATES_PER_CALL: u32 = 100_000;
/// Values per replicate from [`bootstrap`] and [`resimulate`]: the fields of [`Marginal::values`].
pub const QUANTITIES: usize = 5;

const MAX_ITERATIONS: u32 = 50;
const TOLERANCE: f64 = 1e-10;
// Bootstrap and repeated-study replicates get their own streams, apart from the people's.
const BOOTSTRAP_STREAM: u32 = 0xB007_57A9;
const STUDY_STREAM: u32 = 0x57D1_E5ED;

pub type Coefficients = [f64; TERMS];

/// How the covariates and the treatment are distributed.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Covariates {
    pub age_mean: f64,
    pub age_sd: f64,
    pub p_female: f64,
    /// Chance of treatment, the same for everyone: treatment is randomized.
    pub p_treated: f64,
}

impl Covariates {
    pub fn new(age_mean: f64, age_sd: f64, p_female: f64, p_treated: f64) -> Result<Self> {
        finite("age_mean", age_mean)?;
        positive("age_sd", age_sd)?;
        probability("p_female", p_female)?;
        probability("p_treated", p_treated)?;

        Ok(Covariates {
            age_mean,
            age_sd,
            p_female,
            p_treated,
        })
    }

    /// The same population with its age curve centered elsewhere.
    pub fn with_age_mean(self, age_mean: f64) -> Result<Self> {
        Covariates::new(age_mean, self.age_sd, self.p_female, self.p_treated)
    }

    /// The share of people at each whole age from [`MIN_AGE`] to [`MAX_AGE`].
    pub fn age_shares(&self) -> Vec<f64> {
        let heights: Vec<f64> = (MIN_AGE..=MAX_AGE)
            .map(|age| (-0.5 * ((f64::from(age) - self.age_mean) / self.age_sd).powi(2)).exp())
            .collect();
        let total: f64 = heights.iter().sum();

        heights.iter().map(|height| height / total).collect()
    }
}

/// The study's data, one entry per person in each column.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct People {
    pub age: Vec<f64>,
    /// 1 for a woman and 0 for a man.
    pub female: Vec<f64>,
    /// 1 if treated and 0 if not.
    pub x: Vec<f64>,
    /// 1 if the outcome occurred and 0 if not.
    pub y: Vec<f64>,
}

impl People {
    /// Columns from one flat array: all ages, then sexes, treatments, and outcomes.
    pub fn from_columns(columns: &[f64]) -> Result<Self> {
        if columns.is_empty() || !columns.len().is_multiple_of(4) {
            return Err(Error::OutOfRange {
                name: "data length",
                value: columns.len() as f64,
                min: 4.0,
                max: 4.0 * f64::from(MAX_PEOPLE),
            });
        }
        let n = columns.len() / 4;
        check_people(n)?;
        for &value in columns {
            finite("data", value)?;
        }

        Ok(People {
            age: columns[..n].to_vec(),
            female: columns[n..2 * n].to_vec(),
            x: columns[2 * n..3 * n].to_vec(),
            y: columns[3 * n..].to_vec(),
        })
    }

    pub fn to_columns(&self) -> Vec<f64> {
        [&self.age[..], &self.female, &self.x, &self.y].concat()
    }

    pub fn len(&self) -> usize {
        self.age.len()
    }

    pub fn is_empty(&self) -> bool {
        self.age.is_empty()
    }

    fn push(&mut self, age: f64, female: f64, x: f64, y: f64) {
        self.age.push(age);
        self.female.push(female);
        self.x.push(x);
        self.y.push(y);
    }

    fn with_capacity(n: usize) -> Self {
        People {
            age: Vec::with_capacity(n),
            female: Vec::with_capacity(n),
            x: Vec::with_capacity(n),
            y: Vec::with_capacity(n),
        }
    }

    // The model's design matrix, row by row.
    fn design(&self) -> Vec<f64> {
        let mut design = Vec::with_capacity(self.len() * TERMS);
        for i in 0..self.len() {
            design.extend_from_slice(&row(self.x[i], self.age[i], self.female[i]));
        }

        design
    }
}

fn row(x: f64, age: f64, female: f64) -> [f64; TERMS] {
    [1.0, x, age, female, x * age]
}

/// The linear predictor: the log-odds of the outcome for one person.
pub fn linear_predictor(coefficients: &Coefficients, x: f64, age: f64, female: f64) -> f64 {
    row(x, age, female)
        .iter()
        .zip(coefficients)
        .map(|(term, b)| term * b)
        .sum()
}

/// The inverse logit: a log-odds as a probability.
pub fn expit(log_odds: f64) -> f64 {
    1.0 / (1.0 + (-log_odds).exp())
}

/// Person `i` of a study depends only on the parameters, `i`, and `seed`, so a
/// study of `n + 1` people is the study of `n` plus one more person. Each
/// person consumes four uniforms in a fixed order (age, sex, treatment,
/// outcome), so changing a coefficient keeps everyone's covariates.
pub fn simulate(covariates: &Covariates, truth: &Coefficients, n: u32, seed: u32) -> Result<People> {
    check_people(n as usize)?;
    check_coefficients(truth)?;
    let cumulative = cumulative(&covariates.age_shares());
    let mut people = People::with_capacity(n as usize);

    for i in 0..n {
        let mut rng = DrawRng::new(seed, i);
        let u_age = rng.uniform();
        let step = cumulative.partition_point(|&share| share <= u_age);
        let age = f64::from(MIN_AGE + step.min(cumulative.len() - 1) as u32);
        let female = indicator(rng.uniform() < covariates.p_female);
        let x = indicator(rng.uniform() < covariates.p_treated);
        let y = indicator(rng.uniform() < expit(linear_predictor(truth, x, age, female)));
        people.push(age, female, x, y);
    }

    Ok(people)
}

/// A fitted logistic regression.
#[derive(Debug, Clone, PartialEq)]
pub struct Fit {
    pub coefficients: Vec<f64>,
    /// Square roots of the diagonal of the inverse information matrix.
    pub standard_errors: Vec<f64>,
    pub iterations: u32,
    /// False when the estimates were still moving at the last iteration, as
    /// they do when a term separates the outcomes perfectly.
    pub converged: bool,
}

/// Logistic regression by iteratively reweighted least squares.
///
/// `design` holds one row of `terms` values per observation. Each pass computes
/// every observation's fitted probability μ, its weight μ(1 − μ), and its
/// working response η + (y − μ) / (μ(1 − μ)), then solves the weighted least
/// squares problem for new coefficients. The passes repeat until the
/// coefficients stop changing.
pub fn fit_logistic(design: &[f64], terms: usize, y: &[f64]) -> Result<Fit> {
    let n = y.len();
    if terms == 0 || n == 0 || design.len() != n * terms {
        return Err(Error::OutOfRange {
            name: "design length",
            value: design.len() as f64,
            min: (n * terms) as f64,
            max: (n * terms) as f64,
        });
    }

    let mut beta = vec![0.0; terms];
    let mut information = vec![0.0; terms * terms];
    let mut iterations = 0;
    let mut converged = false;

    while iterations < MAX_ITERATIONS && !converged {
        iterations += 1;
        information.fill(0.0);
        let mut rhs = vec![0.0; terms];

        for (x, &outcome) in design.chunks_exact(terms).zip(y) {
            let eta: f64 = x.iter().zip(&beta).map(|(term, b)| term * b).sum();
            // Clamped so a fitted probability of exactly 0 or 1 cannot zero a weight's divisor.
            let mu = expit(eta).clamp(1e-12, 1.0 - 1e-12);
            let weight = mu * (1.0 - mu);
            let working = eta + (outcome - mu) / weight;

            for j in 0..terms {
                rhs[j] += x[j] * weight * working;
                for k in 0..=j {
                    information[j * terms + k] += x[j] * weight * x[k];
                }
            }
        }

        let factor = cholesky(&information, terms)?;
        let next = solve(&factor, terms, &rhs);
        let change = next.iter().zip(&beta).map(|(a, b)| (a - b).abs()).fold(0.0, f64::max);
        let scale = next.iter().map(|b| b.abs()).fold(1.0, f64::max);
        converged = change <= TOLERANCE * scale;
        beta = next;
    }

    // The information matrix from the last pass gives the standard errors.
    let factor = cholesky(&information, terms)?;
    let standard_errors = (0..terms)
        .map(|j| {
            let mut unit = vec![0.0; terms];
            unit[j] = 1.0;
            solve(&factor, terms, &unit)[j].sqrt()
        })
        .collect();

    Ok(Fit {
        coefficients: beta,
        standard_errors,
        iterations,
        converged,
    })
}

/// Fits the study's model: y on x, age, sex, and x·age.
pub fn fit(people: &People) -> Result<Fit> {
    fit_logistic(&people.design(), TERMS, &people.y)
}

// The lower triangle L of a symmetric positive-definite matrix A = L·Lᵀ. Only
// A's lower triangle is read.
fn cholesky(a: &[f64], n: usize) -> Result<Vec<f64>> {
    let mut l = vec![0.0; n * n];
    for i in 0..n {
        for j in 0..=i {
            let dot: f64 = (0..j).map(|k| l[i * n + k] * l[j * n + k]).sum();
            let value = a[i * n + j] - dot;
            if i == j {
                // A column that repeats another (everyone treated, one sex) leaves no pivot.
                if !(value > a[i * n + i].abs() * 1e-12 && value.is_finite()) {
                    return Err(Error::NotEstimable {
                        reason: "a term is constant or repeats another term",
                    });
                }
                l[i * n + i] = value.sqrt();
            } else {
                l[i * n + j] = value / l[j * n + j];
            }
        }
    }

    Ok(l)
}

// Solves L·Lᵀ·x = b by forward and back substitution.
fn solve(l: &[f64], n: usize, b: &[f64]) -> Vec<f64> {
    let mut x = b.to_vec();
    for i in 0..n {
        for k in 0..i {
            x[i] -= l[i * n + k] * x[k];
        }
        x[i] /= l[i * n + i];
    }
    for i in (0..n).rev() {
        for k in i + 1..n {
            x[i] -= l[k * n + i] * x[k];
        }
        x[i] /= l[i * n + i];
    }

    x
}

/// Every person's predicted risk with `x` set to 0 and with `x` set to 1.
pub fn predict(coefficients: &Coefficients, people: &People) -> (Vec<f64>, Vec<f64>) {
    let risk = |x: f64| -> Vec<f64> {
        (0..people.len())
            .map(|i| expit(linear_predictor(coefficients, x, people.age[i], people.female[i])))
            .collect()
    };

    (risk(0.0), risk(1.0))
}

/// The marginal risk under each treatment, and the contrasts built from them.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Marginal {
    pub risk0: f64,
    pub risk1: f64,
}

impl Marginal {
    pub fn difference(&self) -> f64 {
        self.risk1 - self.risk0
    }

    pub fn ratio(&self) -> f64 {
        self.risk1 / self.risk0
    }

    pub fn odds_ratio(&self) -> f64 {
        (self.risk1 / (1.0 - self.risk1)) / (self.risk0 / (1.0 - self.risk0))
    }

    /// `[risk0, risk1, risk difference, risk ratio, odds ratio]`.
    pub fn values(&self) -> [f64; QUANTITIES] {
        [
            self.risk0,
            self.risk1,
            self.difference(),
            self.ratio(),
            self.odds_ratio(),
        ]
    }
}

/// Averages the two sets of predictions over the people. With `weights`, each
/// person counts in proportion to their weight, which standardizes the
/// averages to the population the weights describe.
pub fn marginal(risk0: &[f64], risk1: &[f64], weights: Option<&[f64]>) -> Result<Marginal> {
    if risk0.is_empty() || risk0.len() != risk1.len() {
        return Err(Error::OutOfRange {
            name: "predictions",
            value: risk1.len() as f64,
            min: risk0.len().max(1) as f64,
            max: risk0.len().max(1) as f64,
        });
    }
    let Some(weights) = weights else {
        let n = risk0.len() as f64;
        return Ok(Marginal {
            risk0: risk0.iter().sum::<f64>() / n,
            risk1: risk1.iter().sum::<f64>() / n,
        });
    };

    check_weights(weights, risk0.len())?;
    let total: f64 = weights.iter().sum();
    let average = |risks: &[f64]| risks.iter().zip(weights).map(|(risk, w)| risk * w).sum::<f64>() / total;

    Ok(Marginal {
        risk0: average(risk0),
        risk1: average(risk1),
    })
}

/// G-computation from start to finish: fit the model, predict everyone's risk
/// under each treatment, and average.
pub fn g_computation(people: &People, weights: Option<&[f64]>) -> Result<Marginal> {
    let fit = fit(people)?;
    let coefficients: Coefficients = fit.coefficients[..]
        .try_into()
        .expect("the study's model has TERMS coefficients");
    let (risk0, risk1) = predict(&coefficients, people);

    marginal(&risk0, &risk1, weights)
}

/// The true marginal quantities: the model's risk under each treatment summed
/// over every age and sex, each weighted by its share of the population.
pub fn exact(covariates: &Covariates, truth: &Coefficients) -> Result<Marginal> {
    check_coefficients(truth)?;
    let mut risk = [0.0, 0.0];

    for (step, share) in covariates.age_shares().iter().enumerate() {
        let age = f64::from(MIN_AGE) + step as f64;
        for (female, p_sex) in [(1.0, covariates.p_female), (0.0, 1.0 - covariates.p_female)] {
            for (x, total) in risk.iter_mut().enumerate() {
                *total += share * p_sex * expit(linear_predictor(truth, x as f64, age, female));
            }
        }
    }

    Ok(Marginal {
        risk0: risk[0],
        risk1: risk[1],
    })
}

/// Each person's weight for standardizing to `target`: the share of the target
/// population at the person's age divided by the share of the source population
/// at that age. Sex is distributed alike in both, so it adds no factor.
pub fn age_weights(source: &Covariates, target: &Covariates, ages: &[f64]) -> Result<Vec<f64>> {
    let from = source.age_shares();
    let to = target.age_shares();

    ages.iter()
        .map(|&age| {
            if !(f64::from(MIN_AGE)..=f64::from(MAX_AGE)).contains(&age) {
                return Err(Error::OutOfRange {
                    name: "age",
                    value: age,
                    min: f64::from(MIN_AGE),
                    max: f64::from(MAX_AGE),
                });
            }
            let step = (age - f64::from(MIN_AGE)).round() as usize;

            Ok(to[step] / from[step])
        })
        .collect()
}

/// Marginal quantities from bootstrap replicates `start .. start + count`, as
/// [`QUANTITIES`] values per replicate.
///
/// A replicate draws as many people as the study has, with replacement, refits
/// the model, and averages the new predictions. Replicate `r` depends only on
/// the data, `r`, and `seed`, so chunks line up exactly. A replicate whose
/// model cannot be fit (everyone drawn has the same treatment) is all NaN.
pub fn bootstrap(people: &People, weights: Option<&[f64]>, start: u32, count: u32, seed: u32) -> Result<Vec<f64>> {
    check_replicates(count)?;
    if let Some(weights) = weights {
        check_weights(weights, people.len())?;
    }
    let n = people.len();
    let mut values = Vec::with_capacity(count as usize * QUANTITIES);

    for replicate in start..start.saturating_add(count) {
        let mut rng = DrawRng::new(seed ^ BOOTSTRAP_STREAM, replicate);
        let mut drawn = People::with_capacity(n);
        let mut drawn_weights = Vec::with_capacity(n);
        for _ in 0..n {
            let i = ((rng.uniform() * n as f64) as usize).min(n - 1);
            drawn.push(people.age[i], people.female[i], people.x[i], people.y[i]);
            if let Some(weights) = weights {
                drawn_weights.push(weights[i]);
            }
        }

        values.extend(replicate_values(&drawn, weights.map(|_| &drawn_weights[..])));
    }

    Ok(values)
}

/// Marginal quantities from new studies `start .. start + count`, each
/// simulated from the true model and then fit, as [`QUANTITIES`] values per study.
pub fn resimulate(
    covariates: &Covariates,
    truth: &Coefficients,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>> {
    check_replicates(count)?;
    check_people(n as usize)?;
    check_coefficients(truth)?;
    let mut values = Vec::with_capacity(count as usize * QUANTITIES);

    for replicate in start..start.saturating_add(count) {
        // Each study needs its own seed for its people: the first 32 bits of the replicate's stream.
        let study_seed = (DrawRng::new(seed ^ STUDY_STREAM, replicate).coins() >> 32) as u32;
        let people = simulate(covariates, truth, n, study_seed)?;

        values.extend(replicate_values(&people, None));
    }

    Ok(values)
}

fn replicate_values(people: &People, weights: Option<&[f64]>) -> [f64; QUANTITIES] {
    match g_computation(people, weights) {
        Ok(marginal) => marginal.values(),
        Err(_) => [f64::NAN; QUANTITIES],
    }
}

fn cumulative(shares: &[f64]) -> Vec<f64> {
    let mut running = 0.0;
    let mut cumulative: Vec<f64> = shares
        .iter()
        .map(|share| {
            running += share;
            running
        })
        .collect();
    // Rounding can leave the last share a hair under 1.
    if let Some(last) = cumulative.last_mut() {
        *last = 1.0;
    }

    cumulative
}

fn indicator(condition: bool) -> f64 {
    if condition { 1.0 } else { 0.0 }
}

fn probability(name: &'static str, value: f64) -> Result<f64> {
    if finite(name, value)? > 0.0 && value < 1.0 {
        Ok(value)
    } else {
        Err(Error::OutOfRange {
            name,
            value,
            min: 0.0,
            max: 1.0,
        })
    }
}

fn check_coefficients(coefficients: &Coefficients) -> Result<()> {
    for &coefficient in coefficients {
        finite("coefficient", coefficient)?;
    }

    Ok(())
}

fn check_people(n: usize) -> Result<()> {
    if n == 0 || n > MAX_PEOPLE as usize {
        return Err(Error::OutOfRange {
            name: "people",
            value: n as f64,
            min: 1.0,
            max: f64::from(MAX_PEOPLE),
        });
    }

    Ok(())
}

fn check_replicates(count: u32) -> Result<()> {
    if count > MAX_REPLICATES_PER_CALL {
        return Err(Error::OutOfRange {
            name: "count",
            value: f64::from(count),
            min: 0.0,
            max: f64::from(MAX_REPLICATES_PER_CALL),
        });
    }

    Ok(())
}

fn check_weights(weights: &[f64], n: usize) -> Result<()> {
    if weights.len() != n {
        return Err(Error::OutOfRange {
            name: "weights",
            value: weights.len() as f64,
            min: n as f64,
            max: n as f64,
        });
    }
    for &weight in weights {
        if finite("weight", weight)? < 0.0 {
            return Err(Error::OutOfRange {
                name: "weight",
                value: weight,
                min: 0.0,
                max: f64::INFINITY,
            });
        }
    }
    positive("total weight", weights.iter().sum())?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use approx::assert_abs_diff_eq;

    use super::*;

    const TRUTH: Coefficients = [1.5, 2.6, -0.05, 0.8, -0.03];

    fn covariates() -> Covariates {
        Covariates::new(50.0, 12.0, 0.5, 0.5).unwrap()
    }

    // Sixteen people, fit in R 4 with
    //   glm(y ~ x + age + f + x:age, family = binomial,
    //       control = glm.control(epsilon = 1e-12, maxit = 100))
    fn sixteen() -> People {
        People {
            x: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1].map(f64::from).to_vec(),
            age: [25, 32, 38, 44, 51, 57, 63, 70, 27, 34, 41, 46, 52, 58, 66, 72]
                .map(f64::from)
                .to_vec(),
            female: [0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1].map(f64::from).to_vec(),
            y: [1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0, 0].map(f64::from).to_vec(),
        }
    }

    #[test]
    fn the_fit_matches_glm_in_r() {
        let fit = fit(&sixteen()).unwrap();
        let estimates = [
            3.5985272404929,
            6.8311283308769,
            -0.1173908667479,
            3.4510971997205,
            -0.0953325949524,
        ];
        let standard_errors = [
            3.5040491999495,
            7.1066242864190,
            0.0880327592585,
            2.1262795324746,
            0.1296234888169,
        ];

        assert!(fit.converged);
        for j in 0..TERMS {
            assert_abs_diff_eq!(fit.coefficients[j], estimates[j], epsilon = 1e-7);
            assert_abs_diff_eq!(fit.standard_errors[j], standard_errors[j], epsilon = 1e-6);
        }
    }

    #[test]
    fn g_computation_matches_averaged_predictions_from_r() {
        // mean(predict(m, transform(d, x = 0), type = "response")), and the same with x = 1.
        let marginal = g_computation(&sixteen(), None).unwrap();

        assert_abs_diff_eq!(marginal.risk0, 0.454770802391, epsilon = 1e-8);
        assert_abs_diff_eq!(marginal.risk1, 0.664564867176, epsilon = 1e-8);
    }

    #[test]
    fn one_binary_term_gives_the_log_odds_of_a_two_by_two_table() {
        // 30 of 100 untreated and 60 of 100 treated had the outcome.
        let mut design = Vec::new();
        let mut y = Vec::new();
        for (x, events) in [(0.0, 30), (1.0, 60)] {
            for i in 0..100 {
                design.extend([1.0, x]);
                y.push(indicator(i < events));
            }
        }
        let fit = fit_logistic(&design, 2, &y).unwrap();

        assert_abs_diff_eq!(fit.coefficients[0], (0.3_f64 / 0.7).ln(), epsilon = 1e-9);
        assert_abs_diff_eq!(
            fit.coefficients[1],
            ((0.6_f64 / 0.4) / (0.3 / 0.7)).ln(),
            epsilon = 1e-9
        );
        // The log odds ratio's standard error is √(1/a + 1/b + 1/c + 1/d).
        let expected = (1.0_f64 / 30.0 + 1.0 / 70.0 + 1.0 / 60.0 + 1.0 / 40.0).sqrt();
        assert_abs_diff_eq!(fit.standard_errors[1], expected, epsilon = 1e-9);
    }

    #[test]
    fn a_constant_term_cannot_be_fit() {
        let mut people = sixteen();
        people.x = vec![1.0; 16];

        assert!(matches!(fit(&people), Err(Error::NotEstimable { .. })));
    }

    #[test]
    fn perfect_separation_stops_without_converging() {
        let design = [1.0, 0.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0];
        let fit = fit_logistic(&design, 2, &[0.0, 0.0, 1.0, 1.0]).unwrap();

        assert!(!fit.converged);
        assert_eq!(fit.iterations, MAX_ITERATIONS);
    }

    #[test]
    fn the_exact_value_is_the_sum_over_ages_and_sexes() {
        let covariates = covariates();
        let exact = exact(&covariates, &TRUTH).unwrap();
        let mut risk1 = 0.0;
        for (step, share) in covariates.age_shares().iter().enumerate() {
            let age = 20.0 + step as f64;
            risk1 += share * 0.5 * (expit(1.5 + 2.6 - 0.08 * age + 0.8) + expit(1.5 + 2.6 - 0.08 * age));
        }

        assert_abs_diff_eq!(covariates.age_shares().iter().sum::<f64>(), 1.0, epsilon = 1e-12);
        assert_abs_diff_eq!(exact.risk1, risk1, epsilon = 1e-12);
        assert!(exact.risk0 > 0.0 && exact.risk0 < exact.risk1);
    }

    #[test]
    fn g_computation_on_a_large_study_is_close_to_the_exact_value() {
        let covariates = covariates();
        let people = simulate(&covariates, &TRUTH, 200_000, 42).unwrap();
        let estimate = g_computation(&people, None).unwrap();
        let exact = exact(&covariates, &TRUTH).unwrap();

        // The standard error of each risk is about 0.0015 at this size.
        assert_abs_diff_eq!(estimate.risk0, exact.risk0, epsilon = 0.006);
        assert_abs_diff_eq!(estimate.risk1, exact.risk1, epsilon = 0.006);
        assert_abs_diff_eq!(estimate.difference(), exact.difference(), epsilon = 0.008);
    }

    #[test]
    fn the_fit_recovers_the_true_coefficients_on_a_large_study() {
        let people = simulate(&covariates(), &TRUTH, 200_000, 7).unwrap();
        let fit = fit(&people).unwrap();

        for (j, truth) in TRUTH.iter().enumerate() {
            assert!((fit.coefficients[j] - truth).abs() < 4.0 * fit.standard_errors[j]);
        }
    }

    #[test]
    fn weights_standardize_to_the_target_population() {
        let source = covariates();
        let target = source.with_age_mean(60.0).unwrap();
        let people = simulate(&source, &TRUTH, 200_000, 3).unwrap();
        let weights = age_weights(&source, &target, &people.age).unwrap();
        let estimate = g_computation(&people, Some(&weights)).unwrap();
        let exact_target = exact(&target, &TRUTH).unwrap();

        assert_abs_diff_eq!(estimate.difference(), exact_target.difference(), epsilon = 0.01);
        assert!(exact_target.difference() < exact(&source, &TRUTH).unwrap().difference());
    }

    #[test]
    fn weights_to_the_same_population_are_all_one() {
        let source = covariates();
        let weights = age_weights(&source, &source, &[20.0, 50.0, 85.0]).unwrap();

        assert_eq!(weights, vec![1.0, 1.0, 1.0]);
        assert!(age_weights(&source, &source, &[19.0]).is_err());
    }

    #[test]
    fn the_same_seed_gives_the_same_people_and_more_people_extend_them() {
        let covariates = covariates();
        let small = simulate(&covariates, &TRUTH, 100, 42).unwrap();
        let large = simulate(&covariates, &TRUTH, 150, 42).unwrap();

        assert_eq!(small, simulate(&covariates, &TRUTH, 100, 42).unwrap());
        assert_eq!(small.age[..], large.age[..100]);
        assert_eq!(small.y[..], large.y[..100]);
        assert_ne!(small, simulate(&covariates, &TRUTH, 100, 43).unwrap());
        assert!(
            small
                .age
                .iter()
                .all(|&age| (20.0..=85.0).contains(&age) && age.fract() == 0.0)
        );
    }

    #[test]
    fn changing_a_coefficient_keeps_the_covariates() {
        let covariates = covariates();
        let before = simulate(&covariates, &TRUTH, 200, 42).unwrap();
        let after = simulate(&covariates, &[1.5, 0.0, -0.05, 0.8, 0.0], 200, 42).unwrap();

        assert_eq!(before.age, after.age);
        assert_eq!(before.female, after.female);
        assert_eq!(before.x, after.x);
        assert_ne!(before.y, after.y);
    }

    #[test]
    fn replicates_are_the_same_in_one_chunk_or_several() {
        let covariates = covariates();
        let people = simulate(&covariates, &TRUTH, 200, 42).unwrap();
        let whole = bootstrap(&people, None, 0, 30, 42).unwrap();
        let parts = [
            bootstrap(&people, None, 0, 10, 42).unwrap(),
            bootstrap(&people, None, 10, 20, 42).unwrap(),
        ]
        .concat();
        assert_eq!(whole.len(), 30 * QUANTITIES);
        assert_eq!(whole, parts);

        let studies = resimulate(&covariates, &TRUTH, 200, 0, 12, 42).unwrap();
        let later = resimulate(&covariates, &TRUTH, 200, 8, 4, 42).unwrap();
        assert_eq!(studies[8 * QUANTITIES..], later[..]);
    }

    #[test]
    fn bootstrap_replicates_spread_around_the_estimate() {
        let people = simulate(&covariates(), &TRUTH, 400, 42).unwrap();
        let estimate = g_computation(&people, None).unwrap().difference();
        let values = bootstrap(&people, None, 0, 400, 42).unwrap();
        let differences: Vec<f64> = values.as_chunks::<QUANTITIES>().0.iter().map(|row| row[2]).collect();
        let mean = differences.iter().sum::<f64>() / 400.0;
        let sd = (differences.iter().map(|d| (d - mean).powi(2)).sum::<f64>() / 399.0).sqrt();

        assert_abs_diff_eq!(mean, estimate, epsilon = 0.02);
        assert!(sd > 0.02 && sd < 0.08, "sd was {sd}");
    }

    #[test]
    fn repeated_studies_center_on_the_exact_value() {
        let covariates = covariates();
        let values = resimulate(&covariates, &TRUTH, 400, 0, 600, 42).unwrap();
        let mean = values.as_chunks::<QUANTITIES>().0.iter().map(|row| row[2]).sum::<f64>() / 600.0;

        assert_abs_diff_eq!(mean, exact(&covariates, &TRUTH).unwrap().difference(), epsilon = 0.01);
    }

    #[test]
    fn the_columns_round_trip() {
        let people = sixteen();

        assert_eq!(People::from_columns(&people.to_columns()).unwrap(), people);
        assert!(People::from_columns(&[1.0, 2.0, 3.0]).is_err());
        assert!(People::from_columns(&[]).is_err());
    }

    #[test]
    fn invalid_parameters_are_rejected() {
        assert!(Covariates::new(50.0, 0.0, 0.5, 0.5).is_err());
        assert!(Covariates::new(50.0, 12.0, 1.0, 0.5).is_err());
        assert!(Covariates::new(50.0, 12.0, 0.5, 0.0).is_err());
        assert!(simulate(&covariates(), &TRUTH, 0, 1).is_err());
        assert!(simulate(&covariates(), &[f64::NAN, 0.0, 0.0, 0.0, 0.0], 10, 1).is_err());
        assert!(marginal(&[0.5], &[0.5, 0.6], None).is_err());
        assert!(marginal(&[0.5], &[0.6], Some(&[0.0])).is_err());
    }
}
