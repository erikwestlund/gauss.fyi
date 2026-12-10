//! Exports for the odds-ratio collapsibility page.
//!
//! Every export takes the same numbers that describe a trial: the success
//! probability of an untreated person with Z = 0, the odds ratios for treatment
//! and for Z, the share of the population with Z = 1, and the imbalance of Z
//! between the arms. `trial` validates them.

use stats_core::collapsibility::{self, Effect, Trial};
use wasm_bindgen::prelude::*;

use crate::BoundaryError;

/// How many numbers [`collapsibility_exact`] returns.
pub const EXACT_LEN: usize = 24;

/// Every exact quantity of the trial, as 24 numbers.
///
/// Four effects of five numbers each, `[control risk, treated risk, risk
/// difference, risk ratio, odds ratio]`: within Z = 0, within Z = 1, marginal
/// (both arms standardized to the population's Z), and crude (the arms as
/// observed). Then P(Z = 1) among the untreated and the treated, and the two
/// weights that average the stratum risk ratios into the marginal one.
///
/// JS: `collapsibility_exact(0.04, 8, 12, 0.5, 0) -> Float64Array(24)`
#[wasm_bindgen]
pub fn collapsibility_exact(
    baseline: f64,
    or_x: f64,
    or_z: f64,
    prevalence: f64,
    imbalance: f64,
) -> Result<Vec<f64>, JsError> {
    Ok(exact(baseline, or_x, or_z, prevalence, imbalance)?)
}

/// Risk against the log odds added by treatment, at each `t` in `ts`: the
/// Z = 0 stratum, the Z = 1 stratum, their population average, and the logistic
/// curve through the average's value at `t = 0`. Four runs of `ts.length` values.
///
/// JS: `collapsibility_curves(0.04, 12, 0.5, ts) -> Float64Array(4 * ts.length)`
#[wasm_bindgen]
pub fn collapsibility_curves(baseline: f64, or_z: f64, prevalence: f64, ts: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(curves(baseline, or_z, prevalence, ts)?)
}

/// Log odds ratios for treatment from simulated trials `start .. start + count`
/// of `n` participants each. Two numbers per trial: the logistic regression
/// estimate without Z, then with Z. NaN marks an estimate that does not exist.
///
/// Trial `i` depends only on the parameters, `n`, `i`, and `seed`, so a worker
/// can stream any range in any chunk size.
///
/// JS: `simulate_trials(0.04, 8, 12, 0.5, 0, 2000, 0, 500, 42) -> Float64Array(1000)`
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn simulate_trials(
    baseline: f64,
    or_x: f64,
    or_z: f64,
    prevalence: f64,
    imbalance: f64,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, JsError> {
    Ok(trials(
        baseline, or_x, or_z, prevalence, imbalance, n, start, count, seed,
    )?)
}

/// Builds a validated trial from the numbers JS sends.
pub fn trial(baseline: f64, or_x: f64, or_z: f64, prevalence: f64, imbalance: f64) -> Result<Trial, BoundaryError> {
    Ok(Trial::new(baseline, or_x, or_z, prevalence, imbalance)?)
}

pub fn exact(baseline: f64, or_x: f64, or_z: f64, prevalence: f64, imbalance: f64) -> Result<Vec<f64>, BoundaryError> {
    let exact = trial(baseline, or_x, or_z, prevalence, imbalance)?.exact();
    let effect = |e: Effect| {
        [
            e.control_risk,
            e.treated_risk,
            e.risk_difference,
            e.risk_ratio,
            e.odds_ratio,
        ]
    };

    let mut numbers = Vec::with_capacity(EXACT_LEN);
    for e in [exact.strata[0], exact.strata[1], exact.marginal, exact.crude] {
        numbers.extend(effect(e));
    }
    numbers.extend(exact.share);
    numbers.extend(exact.risk_ratio_weights);

    Ok(numbers)
}

pub fn curves(baseline: f64, or_z: f64, prevalence: f64, ts: &[f64]) -> Result<Vec<f64>, BoundaryError> {
    // The curves do not depend on the treatment's odds ratio or on imbalance.
    let curves = trial(baseline, 1.0, or_z, prevalence, 0.0)?.curves(ts);
    let [low, high] = curves.strata;

    Ok([low, high, curves.average, curves.logistic].concat())
}

#[allow(clippy::too_many_arguments)]
pub fn trials(
    baseline: f64,
    or_x: f64,
    or_z: f64,
    prevalence: f64,
    imbalance: f64,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, BoundaryError> {
    Ok(collapsibility::simulate_trials(
        &trial(baseline, or_x, or_z, prevalence, imbalance)?,
        n,
        start,
        count,
        seed,
    )?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_values_come_in_the_documented_order() {
        let numbers = exact(0.04, 8.0, 12.0, 0.5, 0.0).unwrap();

        assert_eq!(numbers.len(), EXACT_LEN);
        // Z = 0: 4.0% and 25.0%, odds ratio 8.
        assert!((numbers[0] - 0.04).abs() < 1e-12);
        assert!((numbers[1] - 0.25).abs() < 1e-12);
        assert!((numbers[4] - 8.0).abs() < 1e-12);
        // Z = 1: 33.3% and 80.0%.
        assert!((numbers[6] - 0.8).abs() < 1e-12);
        // Marginal: 18.7% and 52.5%, odds ratio 4.8.
        assert!((numbers[11] - 0.525).abs() < 1e-12);
        assert!((numbers[14] - 4.816).abs() < 5e-4);
        // Crude equals marginal without imbalance.
        assert_eq!(numbers[10..15], numbers[15..20]);
        assert_eq!(numbers[20..22], [0.5, 0.5]);
        assert!((numbers[22] + numbers[23] - 1.0).abs() < 1e-12);
    }

    #[test]
    fn trials_are_validated_at_the_boundary() {
        assert!(trial(0.04, 8.0, 12.0, 0.5, 0.0).is_ok());
        assert!(matches!(
            trial(0.0, 8.0, 12.0, 0.5, 0.0),
            Err(BoundaryError::Invalid(_))
        ));
        assert!(matches!(
            trial(0.04, -1.0, 12.0, 0.5, 0.0),
            Err(BoundaryError::Invalid(_))
        ));
        assert!(matches!(
            trial(0.04, 8.0, 12.0, 0.5, 0.6),
            Err(BoundaryError::Invalid(_))
        ));
    }

    #[test]
    fn curves_return_four_runs() {
        let ts = [-1.0, 0.0, 1.0, 2.0, 3.0];
        let values = curves(0.04, 12.0, 0.5, &ts).unwrap();

        assert_eq!(values.len(), 4 * ts.len());
        assert!(values.iter().all(|&p| p > 0.0 && p < 1.0));
        assert!((values[1] - 0.04).abs() < 1e-12);
    }

    #[test]
    fn simulated_trials_return_two_estimates_each() {
        let estimates = trials(0.04, 8.0, 12.0, 0.5, 0.0, 2_000, 10, 50, 42).unwrap();

        assert_eq!(estimates.len(), 100);
        assert!(estimates.iter().all(|value| value.is_finite()));
        assert!(matches!(
            trials(0.04, 8.0, 12.0, 0.5, 0.0, 0, 0, 10, 42),
            Err(BoundaryError::Invalid(_))
        ));
    }
}
