//! Exports for the logit page: the two transformations on grids, simulated
//! binary outcomes, and a logistic regression fit.
//!
//! The simulation and the fit each return several columns, so they cross the
//! boundary as a `#[wasm_bindgen]` struct. JS holds a handle to the struct in
//! WASM memory, and each getter copies one column out as a `Float64Array`.
//! The handle must be released with `.free()` once the columns are read.

use stats_core::logit::{self, Fit, FitError, Line, Sample};
use wasm_bindgen::prelude::*;

/// The log-odds `ln(p / (1 − p))` of every probability in `ps`.
///
/// JS: `logit_grid(new Float64Array([0.2, 0.5])) -> Float64Array([-1.386…, 0])`
#[wasm_bindgen]
pub fn logit_grid(ps: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(logit::logit_grid(ps)?)
}

/// The probability `1 / (1 + e^(−eta))` at every log-odds in `etas`.
#[wasm_bindgen]
pub fn logistic_grid(etas: &[f64]) -> Vec<f64> {
    logit::logistic_grid(etas)
}

/// The standard normal distribution function at every point in `xs`.
#[wasm_bindgen]
pub fn normal_cdf_grid(xs: &[f64]) -> Vec<f64> {
    logit::normal_cdf_grid(xs)
}

/// The largest difference between `Φ(x)` and `logistic(scale · x)` over all `x`.
#[wasm_bindgen]
pub fn logistic_normal_gap(scale: f64) -> Result<f64, JsError> {
    Ok(logit::max_cdf_gap(scale)?)
}

/// Simulated observations from a logistic regression model.
#[wasm_bindgen]
pub struct LogitSample(Sample);

#[wasm_bindgen]
impl LogitSample {
    #[wasm_bindgen(getter)]
    pub fn x(&self) -> Vec<f64> {
        self.0.x.clone()
    }

    /// The latent variable: the log-odds at `x` plus standard logistic noise.
    #[wasm_bindgen(getter)]
    pub fn latent(&self) -> Vec<f64> {
        self.0.latent.clone()
    }

    /// 1 where the latent variable is above 0, and 0 elsewhere.
    #[wasm_bindgen(getter)]
    pub fn y(&self) -> Vec<f64> {
        self.0.y.clone()
    }
}

/// Observations `start .. start + count`, with `x` uniform between `lo` and `hi`.
///
/// Observation `i` depends only on the line, the range, `i`, and `seed`.
///
/// JS: `simulate_logit(-4, 0.8, 0, 10, 0, 200, 42)` returns a handle with `x`, `latent`, and `y`.
#[wasm_bindgen]
pub fn simulate_logit(
    intercept: f64,
    slope: f64,
    lo: f64,
    hi: f64,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<LogitSample, JsError> {
    Ok(LogitSample(sample(intercept, slope, lo, hi, start, count, seed)?))
}

/// A fitted logistic regression of `y` on `x`.
#[wasm_bindgen]
pub struct LogitFit(Fit);

#[wasm_bindgen]
impl LogitFit {
    #[wasm_bindgen(getter)]
    pub fn intercept(&self) -> f64 {
        self.0.line.intercept
    }

    #[wasm_bindgen(getter)]
    pub fn slope(&self) -> f64 {
        self.0.line.slope
    }

    #[wasm_bindgen(getter)]
    pub fn se_intercept(&self) -> f64 {
        self.0.se_intercept
    }

    #[wasm_bindgen(getter)]
    pub fn se_slope(&self) -> f64 {
        self.0.se_slope
    }

    #[wasm_bindgen(getter)]
    pub fn log_likelihood(&self) -> f64 {
        self.0.log_likelihood
    }

    /// False when the estimates were still moving at the last iteration.
    #[wasm_bindgen(getter)]
    pub fn converged(&self) -> bool {
        self.0.converged
    }

    /// `[intercept, slope, log-likelihood]` for the starting line and after
    /// each iteration, flattened into one array of length `3 · (iterations + 1)`.
    #[wasm_bindgen(getter)]
    pub fn path(&self) -> Vec<f64> {
        path(&self.0)
    }
}

/// The maximum likelihood line for outcomes `y` (0 or 1) at `x`.
///
/// JS: `fit_logit(xs, ys)` returns a handle with the estimates, their standard
/// errors, and the path of the iterations.
#[wasm_bindgen]
pub fn fit_logit(x: &[f64], y: &[f64]) -> Result<LogitFit, JsError> {
    Ok(LogitFit(fit(x, y)?))
}

pub fn sample(
    intercept: f64,
    slope: f64,
    lo: f64,
    hi: f64,
    start: u32,
    count: u32,
    seed: u32,
) -> stats_core::Result<Sample> {
    logit::simulate(Line::new(intercept, slope)?, lo, hi, start, count, seed)
}

pub fn fit(x: &[f64], y: &[f64]) -> Result<Fit, FitError> {
    logit::fit(x, y)
}

pub fn path(fit: &Fit) -> Vec<f64> {
    fit.path
        .iter()
        .flat_map(|iterate| [iterate.line.intercept, iterate.line.slope, iterate.log_likelihood])
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_sample_has_one_entry_per_observation_in_each_column() {
        let sample = sample(-4.0, 0.8, 0.0, 10.0, 0, 250, 42).unwrap();

        assert_eq!(sample.x.len(), 250);
        assert_eq!(sample.latent.len(), 250);
        assert_eq!(sample.y.len(), 250);
        assert!(sample.y.iter().all(|&y| y == 0.0 || y == 1.0));
    }

    #[test]
    fn simulations_are_validated_at_the_boundary() {
        assert!(sample(f64::NAN, 0.8, 0.0, 10.0, 0, 10, 42).is_err());
        assert!(sample(-4.0, 0.8, 10.0, 0.0, 0, 10, 42).is_err());
    }

    #[test]
    fn the_path_has_three_numbers_per_iterate() {
        let sample = sample(-4.0, 0.8, 0.0, 10.0, 0, 500, 42).unwrap();
        let fit = fit(&sample.x, &sample.y).unwrap();
        let path = path(&fit);

        assert_eq!(path.len(), 3 * (fit.iterations() + 1));
        assert_eq!(&path[..2], &[0.0, 0.0]);
        assert_eq!(path[path.len() - 3], fit.line.intercept);
        assert_eq!(path[path.len() - 1], fit.log_likelihood);
    }

    #[test]
    fn fits_are_validated_at_the_boundary() {
        assert_eq!(fit(&[1.0, 2.0], &[1.0]), Err(FitError::LengthMismatch { x: 2, y: 1 }));
        assert_eq!(fit(&[1.0, 2.0], &[1.0, 1.0]), Err(FitError::OneOutcome));
    }
}
