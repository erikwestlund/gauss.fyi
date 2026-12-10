//! Conditional and marginal effects of a binary treatment on a binary outcome.
//!
//! A [`Trial`] has a treatment `X`, a binary covariate `Z`, and an outcome `Y`
//! whose log odds are linear in both:
//!
//! ```text
//! logit P(Y = 1 | X = x, Z = z) = logit(baseline) + x·ln(or_x) + z·ln(or_z)
//! ```
//!
//! The odds ratio for `X` is therefore `or_x` in both strata of `Z`: the
//! conditional odds ratio. Averaging each arm's risk over `Z` gives the marginal
//! risks, and their odds ratio is the marginal odds ratio. The two differ
//! whenever `or_x` and `or_z` both differ from 1, even when `Z` has the same
//! distribution in both arms. That is the noncollapsibility of the odds ratio.
//! Risk differences and risk ratios do not behave this way: their marginal
//! values are weighted averages of the stratum values.
//!
//! `imbalance` moves `Z` between the arms, which adds confounding. The crude
//! measures compare the arms as observed. The marginal measures standardize
//! both arms to the whole population's distribution of `Z`, so they are free of
//! confounding by `Z`.
//!
//! The module also fits logistic regression by iteratively reweighted least
//! squares ([`fit_logistic`]) and simulates trials, fitting each one with and
//! without `Z` ([`simulate_trials`]).

use crate::rng::DrawRng;
use crate::{Error, Result, finite, positive};

pub const MAX_TRIAL_SIZE: u32 = 100_000;
pub const MAX_TRIALS_PER_CALL: u32 = 100_000;

/// A two-arm trial with one binary covariate and a constant conditional odds ratio.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Trial {
    /// P(Y = 1) for an untreated person with Z = 0.
    baseline: f64,
    /// Odds ratio for treatment within each stratum of Z.
    or_x: f64,
    /// Odds ratio for Z within each arm.
    or_z: f64,
    /// P(Z = 1) in the whole population. The arms are the same size.
    prevalence: f64,
    /// P(Z = 1) is `prevalence + imbalance` among the treated and
    /// `prevalence − imbalance` among the untreated. Zero under randomization.
    imbalance: f64,
}

/// The three effect measures that compare two risks.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Effect {
    pub control_risk: f64,
    pub treated_risk: f64,
    pub risk_difference: f64,
    pub risk_ratio: f64,
    pub odds_ratio: f64,
}

impl Effect {
    pub fn between(control_risk: f64, treated_risk: f64) -> Self {
        Effect {
            control_risk,
            treated_risk,
            risk_difference: treated_risk - control_risk,
            risk_ratio: treated_risk / control_risk,
            odds_ratio: odds(treated_risk) / odds(control_risk),
        }
    }
}

/// Every exact quantity of a trial, computed from its stratum risks.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Exact {
    /// The effect within Z = 0 and within Z = 1.
    pub strata: [Effect; 2],
    /// Both arms standardized to the whole population's distribution of Z.
    pub marginal: Effect,
    /// The arms as observed, each with its own distribution of Z.
    pub crude: Effect,
    /// P(Z = 1) among the untreated and among the treated.
    pub share: [f64; 2],
    /// Weights that average the stratum risk ratios into the marginal risk
    /// ratio: each stratum's share of the population times its control risk,
    /// scaled to sum to 1. The stratum risk differences use `1 − prevalence`
    /// and `prevalence`.
    pub risk_ratio_weights: [f64; 2],
}

impl Trial {
    pub fn new(baseline: f64, or_x: f64, or_z: f64, prevalence: f64, imbalance: f64) -> Result<Self> {
        open_unit("baseline", baseline)?;
        positive("or_x", or_x)?;
        positive("or_z", or_z)?;
        open_unit("prevalence", prevalence)?;
        finite("imbalance", imbalance)?;
        // Both arms need people in both strata.
        let room = prevalence.min(1.0 - prevalence);
        if imbalance.abs() >= room {
            return Err(Error::OutOfRange {
                name: "imbalance",
                value: imbalance,
                min: -room,
                max: room,
            });
        }

        Ok(Trial {
            baseline,
            or_x,
            or_z,
            prevalence,
            imbalance,
        })
    }

    /// P(Y = 1 | X, Z).
    pub fn risk(&self, treated: bool, z: bool) -> f64 {
        let mut odds = odds(self.baseline);
        if treated {
            odds *= self.or_x;
        }
        if z {
            odds *= self.or_z;
        }

        odds / (1.0 + odds)
    }

    /// P(Z = 1 | X).
    pub fn share(&self, treated: bool) -> f64 {
        if treated {
            self.prevalence + self.imbalance
        } else {
            self.prevalence - self.imbalance
        }
    }

    pub fn exact(&self) -> Exact {
        let strata = [false, true].map(|z| Effect::between(self.risk(false, z), self.risk(true, z)));
        let mix =
            |share: f64, treated: bool| (1.0 - share) * self.risk(treated, false) + share * self.risk(treated, true);
        let marginal = Effect::between(mix(self.prevalence, false), mix(self.prevalence, true));
        let crude = Effect::between(mix(self.share(false), false), mix(self.share(true), true));
        let weight = self.prevalence * strata[1].control_risk / marginal.control_risk;

        Exact {
            strata,
            marginal,
            crude,
            share: [self.share(false), self.share(true)],
            risk_ratio_weights: [1.0 - weight, weight],
        }
    }

    /// Risk against the log odds that treatment adds, at each `t` in `ts`.
    ///
    /// Each stratum's risk follows a logistic curve in `t`. The marginal risk
    /// is their average, weighted by the strata's shares of the population.
    /// It is not a logistic curve with the same slope, which is why the
    /// marginal odds ratio differs from the conditional one. For comparison,
    /// `logistic` is the logistic curve with the stratum curves' slope that
    /// passes through the marginal risk at `t = 0`.
    pub fn curves(&self, ts: &[f64]) -> Curves {
        let at = |start: f64, t: f64| expit(logit(start) + t);
        let lows = self.risk(false, false);
        let highs = self.risk(false, true);
        let average = |t: f64| (1.0 - self.prevalence) * at(lows, t) + self.prevalence * at(highs, t);
        let start = average(0.0);

        Curves {
            strata: [
                ts.iter().map(|&t| at(lows, t)).collect(),
                ts.iter().map(|&t| at(highs, t)).collect(),
            ],
            average: ts.iter().map(|&t| average(t)).collect(),
            logistic: ts.iter().map(|&t| at(start, t)).collect(),
        }
    }

    /// The eight cell counts of simulated trial `index` with `n` participants,
    /// as `[x][z]` pairs of (participants, successes).
    ///
    /// Each participant consumes two uniforms: one places them in an arm and a
    /// stratum, and one decides the outcome. A trial of `n + 1` participants
    /// therefore extends the trial of `n`.
    pub fn simulate_counts(&self, n: u32, index: u32, seed: u32) -> [[Cell; 2]; 2] {
        let mut rng = DrawRng::new(seed, index);
        let mut cells = [[Cell::default(); 2]; 2];
        let risks = [
            [self.risk(false, false), self.risk(false, true)],
            [self.risk(true, false), self.risk(true, true)],
        ];
        let shares = [self.share(false), self.share(true)];

        for _ in 0..n {
            // The first half of the unit interval is the control arm. Within
            // each half, the upper part is Z = 1.
            let u = rng.uniform() * 2.0;
            let x = usize::from(u >= 1.0);
            let z = usize::from(u - x as f64 >= 1.0 - shares[x]);
            let cell = &mut cells[x][z];
            cell.participants += 1;
            cell.successes += u32::from(rng.uniform() < risks[x][z]);
        }

        cells
    }
}

/// The curves of [`Trial::curves`], one value per `t`.
#[derive(Debug, Clone, PartialEq)]
pub struct Curves {
    pub strata: [Vec<f64>; 2],
    pub average: Vec<f64>,
    pub logistic: Vec<f64>,
}

/// The people in one arm and stratum of a simulated trial.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Cell {
    pub participants: u32,
    pub successes: u32,
}

/// The log odds ratios for treatment estimated from one simulated trial by
/// logistic regression: without Z in the model, and with it. An estimate is
/// `None` when the maximum-likelihood estimate does not exist, as when one arm
/// has no successes.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TrialEstimates {
    pub unadjusted: Option<f64>,
    pub adjusted: Option<f64>,
}

pub fn estimate(cells: &[[Cell; 2]; 2]) -> TrialEstimates {
    let arm = |x: usize| Cell {
        participants: cells[x][0].participants + cells[x][1].participants,
        successes: cells[x][0].successes + cells[x][1].successes,
    };
    let unadjusted = fit_groups(&[(&[1.0, 0.0], arm(0)), (&[1.0, 1.0], arm(1))]);
    let adjusted = fit_groups(&[
        (&[1.0, 0.0, 0.0], cells[0][0]),
        (&[1.0, 0.0, 1.0], cells[0][1]),
        (&[1.0, 1.0, 0.0], cells[1][0]),
        (&[1.0, 1.0, 1.0], cells[1][1]),
    ]);

    TrialEstimates { unadjusted, adjusted }
}

// The treatment coefficient from a fit to groups of people who share a row of the design.
fn fit_groups(groups: &[(&[f64], Cell)]) -> Option<f64> {
    let columns = groups[0].0.len();
    let occupied: Vec<_> = groups.iter().filter(|(_, cell)| cell.participants > 0).collect();
    let design: Vec<f64> = occupied.iter().flat_map(|(row, _)| row.iter().copied()).collect();
    let successes: Vec<f64> = occupied.iter().map(|(_, cell)| f64::from(cell.successes)).collect();
    let trials: Vec<f64> = occupied.iter().map(|(_, cell)| f64::from(cell.participants)).collect();

    fit_logistic(&design, columns, &successes, &trials).map(|fit| fit.coefficients[1])
}

/// Log odds ratios for trials `start .. start + count`, two per trial: the
/// estimate without Z, then the estimate with Z. A missing estimate is NaN.
///
/// Trial `i` depends only on the trial's parameters, `n`, `i`, and `seed`, so
/// any range can be computed in any chunk size.
pub fn simulate_trials(trial: &Trial, n: u32, start: u32, count: u32, seed: u32) -> Result<Vec<f64>> {
    if n == 0 || n > MAX_TRIAL_SIZE {
        return Err(Error::OutOfRange {
            name: "n",
            value: f64::from(n),
            min: 1.0,
            max: f64::from(MAX_TRIAL_SIZE),
        });
    }
    if count > MAX_TRIALS_PER_CALL {
        return Err(Error::OutOfRange {
            name: "count",
            value: f64::from(count),
            min: 0.0,
            max: f64::from(MAX_TRIALS_PER_CALL),
        });
    }

    let mut estimates = Vec::with_capacity(2 * count as usize);
    for index in start..start.saturating_add(count) {
        let fit = estimate(&trial.simulate_counts(n, index, seed));
        estimates.push(fit.unadjusted.unwrap_or(f64::NAN));
        estimates.push(fit.adjusted.unwrap_or(f64::NAN));
    }

    Ok(estimates)
}

/// A logistic regression fitted by maximum likelihood.
#[derive(Debug, Clone, PartialEq)]
pub struct LogisticFit {
    /// One coefficient per column of the design, on the log-odds scale.
    pub coefficients: Vec<f64>,
    /// Their standard errors, from the inverse of the information matrix.
    pub standard_errors: Vec<f64>,
    pub iterations: u32,
}

const MAX_ITERATIONS: u32 = 50;
const TOLERANCE: f64 = 1e-10;
// A coefficient past this size means the likelihood has no maximum (separation).
const MAX_COEFFICIENT: f64 = 30.0;

/// Fits a logistic regression by iteratively reweighted least squares (IRLS).
///
/// `design` holds one row of `columns` covariates per group, row after row.
/// Group `i` has `successes[i]` successes among `trials[i]` people. Individual
/// outcomes are groups of one. Include a column of ones for an intercept.
///
/// Each iteration solves a weighted least-squares problem. With fitted
/// probabilities μ, the weights are `trials·μ(1 − μ)` and the working response
/// is `η + (successes/trials − μ) / (μ(1 − μ))`, where η is the current linear
/// predictor. The solution is the Newton step for the log likelihood.
///
/// Returns `None` when the estimate does not exist or the design is singular.
pub fn fit_logistic(design: &[f64], columns: usize, successes: &[f64], trials: &[f64]) -> Option<LogisticFit> {
    let rows = trials.len();
    if columns == 0 || rows == 0 || design.len() != rows * columns || successes.len() != rows {
        return None;
    }

    let mut beta = vec![0.0; columns];
    for iteration in 1..=MAX_ITERATIONS {
        // information = XᵀWX and score = XᵀWz, built row by row.
        let mut information = vec![0.0; columns * columns];
        let mut score = vec![0.0; columns];
        for (i, row) in design.chunks_exact(columns).enumerate() {
            let eta: f64 = row.iter().zip(&beta).map(|(x, b)| x * b).sum();
            let mu = expit(eta);
            let variance = mu * (1.0 - mu);
            let weight = trials[i] * variance;
            // weight · working response, written so that μ at 0 or 1 does not divide by zero.
            let weighted_response = weight * eta + successes[i] - trials[i] * mu;
            for (j, xj) in row.iter().enumerate() {
                score[j] += xj * weighted_response;
                for (k, xk) in row.iter().enumerate() {
                    information[j * columns + k] += weight * xj * xk;
                }
            }
        }

        let next = solve(&information, &score, columns)?;
        let change = next.iter().zip(&beta).map(|(a, b)| (a - b).abs()).fold(0.0, f64::max);
        beta = next;
        if beta.iter().any(|b| !b.is_finite() || b.abs() > MAX_COEFFICIENT) {
            return None;
        }
        if change < TOLERANCE {
            let standard_errors = (0..columns)
                .map(|j| {
                    let mut unit = vec![0.0; columns];
                    unit[j] = 1.0;
                    solve(&information, &unit, columns).map(|column| column[j].sqrt())
                })
                .collect::<Option<Vec<f64>>>()?;

            return Some(LogisticFit {
                coefficients: beta,
                standard_errors,
                iterations: iteration,
            });
        }
    }

    None
}

// Solves the `n × n` system `a·x = b` by Gaussian elimination with partial pivoting.
fn solve(a: &[f64], b: &[f64], n: usize) -> Option<Vec<f64>> {
    let mut a = a.to_vec();
    let mut x = b.to_vec();

    for column in 0..n {
        let pivot = (column..n).max_by(|&i, &j| a[i * n + column].abs().total_cmp(&a[j * n + column].abs()))?;
        if a[pivot * n + column].abs() < 1e-12 {
            return None;
        }
        if pivot != column {
            for k in 0..n {
                a.swap(column * n + k, pivot * n + k);
            }
            x.swap(column, pivot);
        }
        for row in column + 1..n {
            let factor = a[row * n + column] / a[column * n + column];
            for k in column..n {
                a[row * n + k] -= factor * a[column * n + k];
            }
            x[row] -= factor * x[column];
        }
    }
    for column in (0..n).rev() {
        for k in column + 1..n {
            x[column] -= a[column * n + k] * x[k];
        }
        x[column] /= a[column * n + column];
    }

    Some(x)
}

pub fn odds(probability: f64) -> f64 {
    probability / (1.0 - probability)
}

fn logit(probability: f64) -> f64 {
    odds(probability).ln()
}

fn expit(log_odds: f64) -> f64 {
    1.0 / (1.0 + (-log_odds).exp())
}

fn open_unit(name: &'static str, value: f64) -> Result<f64> {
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

#[cfg(test)]
mod tests {
    use approx::assert_abs_diff_eq;

    use super::*;

    // Table 1 of the FDA's 2023 guidance on covariate adjustment: success rates
    // of 80.0% and 33.3% in one subgroup and 25.0% and 4.0% in the other, each
    // half of the population. The odds ratio is 8.0 in both and 4.8 combined.
    fn fda_table() -> Trial {
        Trial::new(0.04, 8.0, 12.0, 0.5, 0.0).unwrap()
    }

    #[test]
    fn stratum_risks_match_the_hand_computed_table() {
        let trial = fda_table();

        assert_abs_diff_eq!(trial.risk(false, false), 0.04, epsilon = 1e-12);
        assert_abs_diff_eq!(trial.risk(true, false), 0.25, epsilon = 1e-12);
        assert_abs_diff_eq!(trial.risk(false, true), 1.0 / 3.0, epsilon = 1e-12);
        assert_abs_diff_eq!(trial.risk(true, true), 0.8, epsilon = 1e-12);
    }

    #[test]
    fn the_marginal_odds_ratio_is_closer_to_one_than_the_conditional() {
        let exact = fda_table().exact();

        assert_abs_diff_eq!(exact.strata[0].odds_ratio, 8.0, epsilon = 1e-12);
        assert_abs_diff_eq!(exact.strata[1].odds_ratio, 8.0, epsilon = 1e-12);
        // Per 2,400 people: 630 of 1,200 treated and 224 of 1,200 untreated succeed.
        assert_abs_diff_eq!(exact.marginal.treated_risk, 630.0 / 1200.0, epsilon = 1e-12);
        assert_abs_diff_eq!(exact.marginal.control_risk, 224.0 / 1200.0, epsilon = 1e-12);
        assert_abs_diff_eq!(
            exact.marginal.odds_ratio,
            (630.0 * 976.0) / (570.0 * 224.0),
            epsilon = 1e-12
        );
        assert_abs_diff_eq!(exact.marginal.odds_ratio, 4.816, epsilon = 5e-4);
    }

    #[test]
    fn risk_differences_and_risk_ratios_collapse() {
        let exact = fda_table().exact();
        let [low, high] = exact.strata;

        assert_abs_diff_eq!(low.risk_difference, 0.21, epsilon = 1e-12);
        assert_abs_diff_eq!(high.risk_difference, 0.8 - 1.0 / 3.0, epsilon = 1e-12);
        assert_abs_diff_eq!(
            exact.marginal.risk_difference,
            0.5 * low.risk_difference + 0.5 * high.risk_difference,
            epsilon = 1e-12
        );

        assert_abs_diff_eq!(low.risk_ratio, 6.25, epsilon = 1e-12);
        assert_abs_diff_eq!(high.risk_ratio, 2.4, epsilon = 1e-12);
        assert_abs_diff_eq!(exact.marginal.risk_ratio, 2.8125, epsilon = 1e-12);
        let [w_low, w_high] = exact.risk_ratio_weights;
        assert_abs_diff_eq!(w_low + w_high, 1.0, epsilon = 1e-12);
        assert_abs_diff_eq!(
            exact.marginal.risk_ratio,
            w_low * low.risk_ratio + w_high * high.risk_ratio,
            epsilon = 1e-12
        );
    }

    #[test]
    fn without_confounding_the_crude_measures_equal_the_marginal_ones() {
        let exact = fda_table().exact();

        assert_eq!(exact.crude, exact.marginal);
        assert_eq!(exact.share, [0.5, 0.5]);
    }

    #[test]
    fn a_covariate_with_no_effect_leaves_no_gap() {
        let exact = Trial::new(0.04, 8.0, 1.0, 0.5, 0.0).unwrap().exact();

        assert_abs_diff_eq!(exact.marginal.odds_ratio, 8.0, epsilon = 1e-12);
    }

    #[test]
    fn the_gap_grows_with_the_covariates_effect() {
        let marginal = |or_z: f64| {
            Trial::new(0.04, 8.0, or_z, 0.5, 0.0)
                .unwrap()
                .exact()
                .marginal
                .odds_ratio
        };

        assert!(marginal(2.0) < 8.0);
        assert!(marginal(12.0) < marginal(2.0));
        assert!(marginal(50.0) < marginal(12.0));
        assert!(marginal(50.0) > 1.0);
        // The covariate's direction does not matter.
        assert!(marginal(0.5) < 8.0);
    }

    #[test]
    fn a_protective_treatment_is_also_pulled_toward_one() {
        let exact = Trial::new(0.3, 0.25, 6.0, 0.4, 0.0).unwrap().exact();

        assert!(exact.marginal.odds_ratio > 0.25);
        assert!(exact.marginal.odds_ratio < 1.0);
    }

    #[test]
    fn imbalance_confounds_the_crude_measures_and_leaves_the_marginal_ones() {
        let balanced = fda_table().exact();
        let exact = Trial::new(0.04, 8.0, 12.0, 0.5, 0.2).unwrap().exact();

        assert_eq!(exact.marginal, balanced.marginal);
        assert_eq!(exact.strata, balanced.strata);
        assert_abs_diff_eq!(exact.share[0], 0.3, epsilon = 1e-12);
        assert_abs_diff_eq!(exact.share[1], 0.7, epsilon = 1e-12);
        // Hand computed: the treated are 30% and 70% of the two strata.
        assert_abs_diff_eq!(exact.crude.treated_risk, 0.3 * 0.25 + 0.7 * 0.8, epsilon = 1e-12);
        assert_abs_diff_eq!(exact.crude.control_risk, 0.7 * 0.04 + 0.3 / 3.0, epsilon = 1e-12);
        assert!(exact.crude.odds_ratio > exact.marginal.odds_ratio);
        assert!(exact.crude.risk_difference > exact.marginal.risk_difference);
    }

    #[test]
    fn invalid_trials_are_rejected() {
        assert!(Trial::new(0.0, 8.0, 12.0, 0.5, 0.0).is_err());
        assert!(Trial::new(1.0, 8.0, 12.0, 0.5, 0.0).is_err());
        assert!(Trial::new(0.04, 0.0, 12.0, 0.5, 0.0).is_err());
        assert!(Trial::new(0.04, 8.0, f64::NAN, 0.5, 0.0).is_err());
        assert!(Trial::new(0.04, 8.0, 12.0, 1.0, 0.0).is_err());
        assert!(Trial::new(0.04, 8.0, 12.0, 0.5, 0.5).is_err());
        assert!(Trial::new(0.04, 8.0, 12.0, 0.2, -0.2).is_err());
    }

    #[test]
    fn curves_pass_through_the_table() {
        let trial = fda_table();
        let curves = trial.curves(&[0.0, 8.0_f64.ln()]);
        let exact = trial.exact();

        assert_abs_diff_eq!(curves.strata[0][0], 0.04, epsilon = 1e-12);
        assert_abs_diff_eq!(curves.strata[0][1], 0.25, epsilon = 1e-12);
        assert_abs_diff_eq!(curves.strata[1][1], 0.8, epsilon = 1e-12);
        assert_abs_diff_eq!(curves.average[0], exact.marginal.control_risk, epsilon = 1e-12);
        assert_abs_diff_eq!(curves.average[1], exact.marginal.treated_risk, epsilon = 1e-12);
        // The logistic curve applies the conditional odds ratio to the marginal control risk.
        assert_abs_diff_eq!(curves.logistic[0], exact.marginal.control_risk, epsilon = 1e-12);
        assert_abs_diff_eq!(odds(curves.logistic[1]) / odds(curves.logistic[0]), 8.0, epsilon = 1e-9);
        assert!(curves.average[1] < curves.logistic[1]);
    }

    // Reference fits from R 4's glm(family = binomial).

    #[test]
    fn irls_matches_glm_on_individual_outcomes() {
        let x = [0.5, 1.2, 1.9, 2.3, 3.1, 3.8, 4.4, 5.0, 5.7, 6.5];
        let y = [0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0];
        let design: Vec<f64> = x.iter().flat_map(|&x| [1.0, x]).collect();
        let fit = fit_logistic(&design, 2, &y, &[1.0; 10]).unwrap();

        assert_abs_diff_eq!(fit.coefficients[0], -2.472_888_715, epsilon = 1e-6);
        assert_abs_diff_eq!(fit.coefficients[1], 0.720_843_354, epsilon = 1e-6);
        assert_abs_diff_eq!(fit.standard_errors[0], 1.780_192_218, epsilon = 1e-5);
        assert_abs_diff_eq!(fit.standard_errors[1], 0.471_845_493, epsilon = 1e-5);
    }

    #[test]
    fn irls_matches_glm_on_grouped_outcomes() {
        let design = [1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0, 1.0, 1.0, 1.0, 1.0];
        let fit = fit_logistic(&design, 3, &[30.0, 140.0, 190.0, 470.0], &[500.0, 600.0, 650.0, 620.0]).unwrap();

        let coefficients = [-3.036_951_149_451, 1.912_463_642_474, 2.205_048_592_636];
        let standard_errors = [0.126_850_655_399, 0.110_758_070_549, 0.114_792_688_035];
        for j in 0..3 {
            assert_abs_diff_eq!(fit.coefficients[j], coefficients[j], epsilon = 1e-9);
            assert_abs_diff_eq!(fit.standard_errors[j], standard_errors[j], epsilon = 1e-9);
        }
    }

    #[test]
    fn fits_to_the_expected_counts_recover_both_odds_ratios() {
        // The FDA table at 2,400 people, 600 in each arm and stratum.
        let cells = [
            [
                Cell {
                    participants: 600,
                    successes: 24,
                },
                Cell {
                    participants: 600,
                    successes: 200,
                },
            ],
            [
                Cell {
                    participants: 600,
                    successes: 150,
                },
                Cell {
                    participants: 600,
                    successes: 480,
                },
            ],
        ];
        let fit = estimate(&cells);
        let exact = fda_table().exact();

        assert_abs_diff_eq!(fit.adjusted.unwrap(), 8.0_f64.ln(), epsilon = 1e-9);
        assert_abs_diff_eq!(fit.unadjusted.unwrap(), exact.marginal.odds_ratio.ln(), epsilon = 1e-9);
        // glm reports 2.07944154167984 and 1.57189999311503.
        assert_abs_diff_eq!(fit.adjusted.unwrap(), 2.079_441_541_680, epsilon = 1e-9);
        assert_abs_diff_eq!(fit.unadjusted.unwrap(), 1.571_899_993_115, epsilon = 1e-9);
    }

    #[test]
    fn the_unadjusted_fit_is_the_log_odds_ratio_of_the_pooled_table() {
        let cells = fda_table().simulate_counts(500, 3, 42);
        let [a, b] = [0, 1].map(|x| {
            let successes = f64::from(cells[x][0].successes + cells[x][1].successes);
            let people = f64::from(cells[x][0].participants + cells[x][1].participants);
            successes / (people - successes)
        });

        assert_abs_diff_eq!(estimate(&cells).unadjusted.unwrap(), (b / a).ln(), epsilon = 1e-9);
    }

    #[test]
    fn an_arm_with_no_successes_has_no_estimate() {
        let none = Cell {
            participants: 20,
            successes: 0,
        };
        let some = Cell {
            participants: 20,
            successes: 7,
        };
        let fit = estimate(&[[none, none], [some, some]]);

        assert_eq!(fit.unadjusted, None);
        assert_eq!(fit.adjusted, None);
    }

    #[test]
    fn a_singular_design_has_no_fit() {
        let design = [1.0, 1.0, 1.0, 1.0];

        assert_eq!(fit_logistic(&design, 2, &[3.0, 5.0], &[10.0, 10.0]), None);
        assert_eq!(fit_logistic(&design, 3, &[3.0, 5.0], &[10.0, 10.0]), None);
    }

    #[test]
    fn simulated_counts_follow_the_design() {
        let trial = Trial::new(0.04, 8.0, 12.0, 0.5, 0.2).unwrap();
        let cells = trial.simulate_counts(100_000, 0, 7);
        let people = |x: usize| f64::from(cells[x][0].participants + cells[x][1].participants);
        let rate = |x: usize, z: usize| f64::from(cells[x][z].successes) / f64::from(cells[x][z].participants);

        assert_eq!(people(0) + people(1), 100_000.0);
        assert_abs_diff_eq!(people(1) / 100_000.0, 0.5, epsilon = 0.01);
        assert_abs_diff_eq!(f64::from(cells[0][1].participants) / people(0), 0.3, epsilon = 0.01);
        assert_abs_diff_eq!(f64::from(cells[1][1].participants) / people(1), 0.7, epsilon = 0.01);
        assert_abs_diff_eq!(rate(0, 0), 0.04, epsilon = 0.01);
        assert_abs_diff_eq!(rate(0, 1), 1.0 / 3.0, epsilon = 0.015);
        assert_abs_diff_eq!(rate(1, 0), 0.25, epsilon = 0.015);
        assert_abs_diff_eq!(rate(1, 1), 0.8, epsilon = 0.01);
    }

    #[test]
    fn a_larger_trial_extends_a_smaller_one() {
        let trial = fda_table();
        let small = trial.simulate_counts(200, 5, 42);
        let large = trial.simulate_counts(201, 5, 42);
        let total = |cells: &[[Cell; 2]; 2]| cells.iter().flatten().map(|cell| cell.participants).sum::<u32>();
        let grew = (0..2)
            .flat_map(|x| (0..2).map(move |z| (x, z)))
            .filter(|&(x, z)| large[x][z].participants != small[x][z].participants)
            .count();

        assert_eq!(total(&small), 200);
        assert_eq!(total(&large), 201);
        assert_eq!(grew, 1);
    }

    #[test]
    fn trials_are_the_same_in_any_chunking() {
        let trial = fda_table();
        let whole = simulate_trials(&trial, 400, 0, 60, 42).unwrap();
        let mut parts = simulate_trials(&trial, 400, 0, 25, 42).unwrap();
        parts.extend(simulate_trials(&trial, 400, 25, 35, 42).unwrap());

        assert_eq!(whole.len(), 120);
        assert_eq!(whole, parts);
        assert_ne!(whole, simulate_trials(&trial, 400, 0, 60, 43).unwrap());
    }

    #[test]
    fn estimates_center_on_their_own_targets() {
        let trial = fda_table();
        let exact = trial.exact();
        let estimates = simulate_trials(&trial, 2_000, 0, 2_000, 42).unwrap();
        let median = |offset: usize| {
            let mut values: Vec<f64> = estimates.iter().skip(offset).step_by(2).copied().collect();
            values.sort_by(f64::total_cmp);
            values[values.len() / 2]
        };

        assert!(estimates.iter().all(|value| value.is_finite()));
        assert_abs_diff_eq!(median(0), exact.marginal.odds_ratio.ln(), epsilon = 0.02);
        assert_abs_diff_eq!(median(1), 8.0_f64.ln(), epsilon = 0.02);
    }

    #[test]
    fn simulation_sizes_are_limited() {
        let trial = fda_table();

        assert!(simulate_trials(&trial, 0, 0, 10, 42).is_err());
        assert!(simulate_trials(&trial, MAX_TRIAL_SIZE + 1, 0, 10, 42).is_err());
        assert!(simulate_trials(&trial, 100, 0, MAX_TRIALS_PER_CALL + 1, 42).is_err());
        assert_eq!(simulate_trials(&trial, 100, 0, 0, 42).unwrap(), Vec::<f64>::new());
    }
}
