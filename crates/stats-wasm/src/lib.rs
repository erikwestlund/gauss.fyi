//! The boundary between Rust and JavaScript.
//!
//! Every function marked `#[wasm_bindgen]` becomes a JavaScript export of the
//! module that `wasm-pack build --target web` writes to `resources/js/wasm/`.
//! The rest of this crate is ordinary Rust.
//!
//! Rules for this boundary:
//!
//! - **Batch calls only.** Crossing the boundary has a fixed cost, so each export
//!   takes a whole grid or a whole chunk of draws. No export is called once per point.
//! - **Numbers in, typed arrays out.** A `&[f64]` argument accepts a JS
//!   `Float64Array`, which is copied into WASM memory. A `Vec<f64>` return value is
//!   copied out into a new JS-owned `Float64Array`. Both copies are cheap at the
//!   sizes used here (a few thousand values) and avoid views into WASM memory,
//!   which become invalid when that memory grows.
//! - **Errors become exceptions.** A `Result<T, JsError>` returns `T` to JS on
//!   success and throws a JS `Error` with the message on failure.
//! - **Seeds come from JS.** Simulations take an explicit `u32` seed, so the crate
//!   never needs OS entropy. A `u64` would arrive in JS as a `BigInt`.
//!
//! `JsError` only works inside a WASM runtime, so validation lives in plain
//! functions (like [`dist_from`]) that native `cargo test` can exercise.

#![forbid(unsafe_code)]

pub mod interaction;

use stats_core::additive::{self, Process};
use stats_core::{BinnedPopulation, Dist, Moments, Regression, population as binned, regression as linear};
use wasm_bindgen::prelude::*;

/// Distribution families that `pdf_grid` accepts.
///
/// A fieldless `#[wasm_bindgen]` enum crosses the boundary as a plain number,
/// and the generated `.d.ts` file declares a matching TypeScript enum.
#[wasm_bindgen]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DistKind {
    /// Parameters: `[mean, sd]`.
    Normal = 0,
    /// Student's t. Parameters: `[degrees of freedom]`.
    StudentT = 1,
}

/// The crate version, so the page can show which WASM build it loaded.
#[wasm_bindgen]
pub fn version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Density of a distribution at every point in `xs`.
///
/// JS: `pdf_grid(DistKind.Normal, new Float64Array([0, 1]), xs) -> Float64Array`
#[wasm_bindgen]
pub fn pdf_grid(dist: DistKind, params: &[f64], xs: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(stats_core::pdf_grid(dist_from(dist, params)?, xs))
}

/// Quantile of a distribution at every probability in `ps`, each strictly between 0 and 1.
///
/// JS: `quantile_grid(DistKind.StudentT, new Float64Array([4]), new Float64Array([0.975]))`
/// returns `Float64Array [2.776…]`, the multiplier for a 95% interval from a sample of 5.
#[wasm_bindgen]
pub fn quantile_grid(dist: DistKind, params: &[f64], ps: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(quantiles(dist, params, ps)?)
}

pub fn quantiles(dist: DistKind, params: &[f64], ps: &[f64]) -> Result<Vec<f64>, BoundaryError> {
    Ok(stats_core::quantile_grid(dist_from(dist, params)?, ps)?)
}

/// The shock distributions an additive process can sum.
#[wasm_bindgen]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShockKind {
    /// Uniform on (0, 1).
    Uniform = 0,
    /// Exponential with rate 1 (right-skewed).
    Exponential = 1,
    /// Equal mixture of N(-1, 0.3²) and N(1, 0.3²).
    Bimodal = 2,
    /// −1 or +1 with equal chance.
    Coin = 3,
}

impl From<ShockKind> for stats_core::ShockKind {
    fn from(kind: ShockKind) -> Self {
        match kind {
            ShockKind::Uniform => stats_core::ShockKind::Uniform,
            ShockKind::Exponential => stats_core::ShockKind::Exponential,
            ShockKind::Bimodal => stats_core::ShockKind::Bimodal,
            ShockKind::Coin => stats_core::ShockKind::Coin,
        }
    }
}

// Every process export takes the same four numbers that describe one draw:
//   value = noise_sd·Z + scale·(X₁ − μ) + … + scale·(X_k − μ)
// Passing them flat keeps the boundary to plain numbers; `process` validates them.

/// `[mean, sd, skewness]` of one draw. The mean is 0; the page adds its own center.
#[wasm_bindgen]
pub fn process_moments(kind: ShockKind, k: u32, scale: f64, noise_sd: f64) -> Result<Vec<f64>, JsError> {
    Ok(moments_array(process(kind, k, scale, noise_sd)?.moments()))
}

/// Values for draws `start .. start + count`.
///
/// Draw `i` depends only on its parameters, `i`, and `seed`, so a worker can
/// stream any range in any chunk size and the results line up exactly.
///
/// JS: `simulate_process(ShockKind.Coin, 20, 1.45, 2.5, 0, 2000, 42) -> Float64Array(2000)`
#[wasm_bindgen]
pub fn simulate_process(
    kind: ShockKind,
    k: u32,
    scale: f64,
    noise_sd: f64,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, JsError> {
    Ok(additive::simulate(
        &process(kind, k, scale, noise_sd)?,
        start,
        count,
        seed,
    )?)
}

/// The parts of draw `draw_index`: `[noise, shock₁, …, shock_k]`, already scaled
/// and centered. They sum to `simulate_process(…, draw_index, 1, seed)[0]`.
#[wasm_bindgen]
pub fn draw_parts(
    kind: ShockKind,
    k: u32,
    scale: f64,
    noise_sd: f64,
    draw_index: u32,
    seed: u32,
) -> Result<Vec<f64>, JsError> {
    Ok(process(kind, k, scale, noise_sd)?.parts(draw_index, seed))
}

// Every population export takes the same table: equal-width bins from `lo` to
// `hi`, one weight per bin. The weights cross as a `Float64Array`, a few dozen
// numbers copied in per call, and `population` validates them.

/// `[mean, sd, skewness, excess kurtosis]` of one observation from the table.
///
/// JS: `population_moments(0, 120, new Float64Array([3, 9, 14, …])) -> Float64Array(4)`
#[wasm_bindgen]
pub fn population_moments(lo: f64, hi: f64, weights: &[f64]) -> Result<Vec<f64>, JsError> {
    let population = population(lo, hi, weights)?;
    let mut moments = moments_array(population.moments());
    moments.push(population.excess_kurtosis());

    Ok(moments)
}

/// The average and standard deviation of samples `start .. start + count`, each
/// of `n ≥ 2` observations, in one array of `2 × count` numbers: the averages
/// first, then the standard deviations (with `n − 1` in the denominator).
///
/// One array crosses the boundary in one copy; JS splits it with `subarray`.
///
/// JS: `simulate_sample_stats(0, 120, weights, 10, 0, 100, 42) -> Float64Array(200)`
#[wasm_bindgen]
pub fn simulate_sample_stats(
    lo: f64,
    hi: f64,
    weights: &[f64],
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, JsError> {
    Ok(sample_stats(lo, hi, weights, n, start, count, seed)?)
}

pub fn sample_stats(
    lo: f64,
    hi: f64,
    weights: &[f64],
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, BoundaryError> {
    let stats = binned::simulate_stats(&population(lo, hi, weights)?, n, start, count, seed)?;

    Ok(stats
        .iter()
        .map(|sample| sample.mean)
        .chain(stats.iter().map(|sample| sample.sd))
        .collect())
}

/// Averages of samples `start .. start + count`, each of `n` observations.
///
/// Sample `i` depends only on the table, `n`, `i`, and `seed`, so a worker can
/// stream any range in any chunk size and the results line up exactly.
///
/// JS: `simulate_sample_means(0, 120, weights, 10, 0, 2000, 42) -> Float64Array(2000)`
#[wasm_bindgen]
pub fn simulate_sample_means(
    lo: f64,
    hi: f64,
    weights: &[f64],
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, JsError> {
    Ok(sample_means(lo, hi, weights, n, start, count, seed)?)
}

/// The `n` observations of sample `draw_index`, in the order drawn. Their
/// average is `simulate_sample_means(…, n, draw_index, 1, seed)[0]`.
#[wasm_bindgen]
pub fn draw_sample(lo: f64, hi: f64, weights: &[f64], n: u32, draw_index: u32, seed: u32) -> Result<Vec<f64>, JsError> {
    Ok(sample(lo, hi, weights, n, draw_index, seed)?)
}

// Every regression export takes the same description of the data-generating
// process: seven numbers and a flag.
//   params = [intercept, slope, group_effect, sigma, spread_growth, x_mean, x_sd]
//   Y = intercept + slope·x + group_effect·g + sigma·exp(spread_growth·(x − x_mean))·Z
// With `groups`, observations alternate between g = 0 and g = 1.

/// One simulated sample, a typed array per column.
///
/// A `#[wasm_bindgen]` struct stays in WASM memory and JS holds a handle to
/// it. Each getter copies one column out as a `Float64Array`, and JS calls
/// `free()` on the handle when it has the columns it needs.
#[wasm_bindgen]
pub struct RegressionSample {
    x: Vec<f64>,
    group: Vec<f64>,
    y: Vec<f64>,
}

#[wasm_bindgen]
impl RegressionSample {
    #[wasm_bindgen(getter)]
    pub fn x(&self) -> Vec<f64> {
        self.x.clone()
    }

    /// 0 or 1 for each observation.
    #[wasm_bindgen(getter)]
    pub fn group(&self) -> Vec<f64> {
        self.group.clone()
    }

    #[wasm_bindgen(getter)]
    pub fn y(&self) -> Vec<f64> {
        self.y.clone()
    }
}

/// Sample `sample_index` of `n` observations. A sample of `n + 1` extends the sample of `n`.
///
/// JS: `regression_sample(params, false, 50, 0, 42) -> RegressionSample`
#[wasm_bindgen]
pub fn regression_sample(
    params: &[f64],
    groups: bool,
    n: u32,
    sample_index: u32,
    seed: u32,
) -> Result<RegressionSample, JsError> {
    let sample = regression(params, groups)?.sample(n, sample_index, seed)?;

    Ok(RegressionSample {
        x: sample.x,
        group: sample.group,
        y: sample.y,
    })
}

/// Least squares fits of samples `start .. start + count`, four numbers per
/// sample: `[intercept, slope, group_effect, residual_sd, intercept, …]`.
///
/// Sample `i` depends only on the parameters, `n`, `i`, and `seed`, so a worker
/// can stream any range in any chunk size and the results line up exactly.
///
/// JS: `regression_fits(params, false, 50, 0, 2000, 42) -> Float64Array(8000)`
#[wasm_bindgen]
pub fn regression_fits(
    params: &[f64],
    groups: bool,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, JsError> {
    Ok(fits(params, groups, n, start, count, seed)?)
}

/// SD of the slope estimate across samples of `n` when the spread is constant.
#[wasm_bindgen]
pub fn regression_slope_sd(params: &[f64], groups: bool, n: u32) -> Result<f64, JsError> {
    Ok(slope_sd(params, groups, n)?)
}

/// Least squares estimates for data the page already has:
/// `[intercept, slope, second_coefficient, residual_sd]`. An empty `second`
/// fits one predictor and reports 0 for the second coefficient.
///
/// JS: `least_squares(midparent, daughter, height) -> Float64Array(4)`
#[wasm_bindgen]
pub fn least_squares(x: &[f64], second: &[f64], y: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(fit(x, second, y)?)
}

/// Builds a validated data-generating process from the flat list JS sends.
pub fn regression(params: &[f64], groups: bool) -> Result<Regression, BoundaryError> {
    match *params {
        [intercept, slope, group_effect, sigma, spread_growth, x_mean, x_sd] => Ok(Regression::new(
            intercept,
            slope,
            group_effect,
            sigma,
            spread_growth,
            x_mean,
            x_sd,
            groups,
        )?),
        _ => Err(BoundaryError::ParamCount {
            expected: 7,
            got: params.len(),
        }),
    }
}

pub fn fits(
    params: &[f64],
    groups: bool,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, BoundaryError> {
    Ok(regression(params, groups)?.fits(n, start, count, seed)?)
}

pub fn slope_sd(params: &[f64], groups: bool, n: u32) -> Result<f64, BoundaryError> {
    Ok(regression(params, groups)?.slope_sd(n)?)
}

pub fn fit(x: &[f64], second: &[f64], y: &[f64]) -> Result<Vec<f64>, BoundaryError> {
    let second = (!second.is_empty()).then_some(second);
    let fit = linear::least_squares(x, second, y)?;

    Ok(vec![fit.intercept, fit.slope, fit.group_effect, fit.sigma])
}

/// Builds a validated population from the table JS sends.
pub fn population(lo: f64, hi: f64, weights: &[f64]) -> Result<BinnedPopulation, BoundaryError> {
    Ok(BinnedPopulation::new(lo, hi, weights)?)
}

pub fn sample_means(
    lo: f64,
    hi: f64,
    weights: &[f64],
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, BoundaryError> {
    Ok(binned::simulate_means(
        &population(lo, hi, weights)?,
        n,
        start,
        count,
        seed,
    )?)
}

pub fn sample(
    lo: f64,
    hi: f64,
    weights: &[f64],
    n: u32,
    draw_index: u32,
    seed: u32,
) -> Result<Vec<f64>, BoundaryError> {
    Ok(population(lo, hi, weights)?.observations(n, draw_index, seed)?)
}

/// Builds a validated process from the numbers JS sends.
pub fn process(kind: ShockKind, k: u32, scale: f64, noise_sd: f64) -> Result<Process, BoundaryError> {
    Ok(Process::new(kind.into(), k, scale, noise_sd)?)
}

fn moments_array(moments: Moments) -> Vec<f64> {
    vec![moments.mean, moments.sd, moments.skewness]
}

/// Builds a validated distribution from the flat parameter list JS sends.
pub fn dist_from(kind: DistKind, params: &[f64]) -> Result<Dist, BoundaryError> {
    match (kind, params) {
        (DistKind::Normal, &[mean, sd]) => Ok(Dist::normal(mean, sd)?),
        (DistKind::Normal, _) => Err(BoundaryError::ParamCount {
            expected: 2,
            got: params.len(),
        }),
        (DistKind::StudentT, &[df]) => Ok(Dist::student_t(df)?),
        (DistKind::StudentT, _) => Err(BoundaryError::ParamCount {
            expected: 1,
            got: params.len(),
        }),
    }
}

/// Errors raised at the boundary. `JsError` converts any `std::error::Error`,
/// so `?` turns these into thrown JS errors inside exported functions.
#[derive(Debug, PartialEq)]
pub enum BoundaryError {
    ParamCount { expected: usize, got: usize },
    Invalid(stats_core::Error),
}

impl std::fmt::Display for BoundaryError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            BoundaryError::ParamCount { expected, got } => write!(f, "expected {expected} parameters, got {got}"),
            BoundaryError::Invalid(error) => error.fmt(f),
        }
    }
}

impl std::error::Error for BoundaryError {}

impl From<stats_core::Error> for BoundaryError {
    fn from(error: stats_core::Error) -> Self {
        BoundaryError::Invalid(error)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normal_takes_mean_and_sd() {
        assert_eq!(
            dist_from(DistKind::Normal, &[1.0, 2.0]),
            Ok(Dist::Normal { mean: 1.0, sd: 2.0 })
        );
    }

    #[test]
    fn wrong_parameter_count_is_rejected() {
        assert_eq!(
            dist_from(DistKind::Normal, &[1.0]),
            Err(BoundaryError::ParamCount { expected: 2, got: 1 })
        );
    }

    #[test]
    fn invalid_parameters_are_rejected() {
        assert!(matches!(
            dist_from(DistKind::Normal, &[0.0, -1.0]),
            Err(BoundaryError::Invalid(_))
        ));
    }

    #[test]
    fn shock_kinds_map_to_the_core_kinds() {
        assert_eq!(
            stats_core::ShockKind::from(ShockKind::Coin),
            stats_core::ShockKind::Coin
        );
        assert_eq!(
            stats_core::ShockKind::from(ShockKind::Exponential),
            stats_core::ShockKind::Exponential
        );
    }

    #[test]
    fn processes_are_validated_at_the_boundary() {
        assert!(process(ShockKind::Coin, 20, 1.45, 2.5).is_ok());
        assert!(matches!(
            process(ShockKind::Coin, 0, 1.0, 0.0),
            Err(BoundaryError::Invalid(_))
        ));
        assert!(matches!(
            process(ShockKind::Coin, 5, f64::NAN, 0.0),
            Err(BoundaryError::Invalid(_))
        ));
    }

    #[test]
    fn populations_are_validated_at_the_boundary() {
        assert!(population(0.0, 120.0, &[1.0, 2.0, 0.0]).is_ok());
        assert!(matches!(
            population(0.0, 120.0, &[0.0, 0.0]),
            Err(BoundaryError::Invalid(_))
        ));
        assert!(matches!(
            population(0.0, 120.0, &[1.0, -1.0]),
            Err(BoundaryError::Invalid(_))
        ));
        assert!(matches!(population(5.0, 5.0, &[1.0]), Err(BoundaryError::Invalid(_))));
        assert!(matches!(population(0.0, 1.0, &[]), Err(BoundaryError::Invalid(_))));
    }

    #[test]
    fn sample_means_return_one_average_per_sample() {
        let weights = [1.0, 4.0, 2.0, 0.5];
        let means = sample_means(0.0, 8.0, &weights, 10, 5, 250, 42).unwrap();

        assert_eq!(means.len(), 250);
        assert!(means.iter().all(|&mean| (0.0..8.0).contains(&mean)));
        assert!(matches!(
            sample_means(0.0, 8.0, &weights, 0, 0, 10, 42),
            Err(BoundaryError::Invalid(_))
        ));
    }

    #[test]
    fn a_sample_has_n_observations_that_average_to_its_mean() {
        let weights = [1.0, 4.0, 2.0, 0.5];
        let observations = sample(0.0, 8.0, &weights, 10, 7, 42).unwrap();
        let mean = sample_means(0.0, 8.0, &weights, 10, 7, 1, 42).unwrap()[0];

        assert_eq!(observations.len(), 10);
        assert!((observations.iter().sum::<f64>() / 10.0 - mean).abs() < 1e-12);
    }

    const SONS: [f64; 7] = [19.91, 0.713, 0.0, 2.3, 0.0, 69.2, 1.8];

    #[test]
    fn regressions_are_validated_at_the_boundary() {
        assert!(regression(&SONS, false).is_ok());
        assert_eq!(
            regression(&SONS[..6], false),
            Err(BoundaryError::ParamCount { expected: 7, got: 6 })
        );
        let mut no_spread = SONS;
        no_spread[3] = 0.0;
        assert!(matches!(regression(&no_spread, false), Err(BoundaryError::Invalid(_))));
        assert!(matches!(slope_sd(&SONS, false, 3), Err(BoundaryError::Invalid(_))));
    }

    #[test]
    fn fits_come_four_numbers_to_a_sample() {
        let all = fits(&SONS, true, 20, 3, 50, 42).unwrap();

        assert_eq!(all.len(), 200);
        assert!(all.iter().all(|value| value.is_finite()));
        assert_eq!(all[..4], fits(&SONS, true, 20, 3, 1, 42).unwrap()[..]);
        assert!(matches!(
            fits(&SONS, true, 3, 0, 10, 42),
            Err(BoundaryError::Invalid(_))
        ));
    }

    #[test]
    fn a_fit_reports_zero_for_a_missing_second_predictor() {
        let x = [1.0, 2.0, 3.0, 4.0, 5.0];
        let g = [0.0, 1.0, 0.0, 1.0, 0.0];
        let y = [2.0, 9.0, 6.0, 13.0, 10.0];

        let one = fit(&x, &[], &y).unwrap();
        let two = fit(&x, &g, &y).unwrap();

        assert_eq!(one.len(), 4);
        assert_eq!(one[2], 0.0);
        assert!((two[0] - 0.0).abs() < 1e-9 && (two[1] - 2.0).abs() < 1e-9 && (two[2] - 5.0).abs() < 1e-9);
        assert!(matches!(fit(&x, &g[..3], &y), Err(BoundaryError::Invalid(_))));
    }

    #[test]
    fn sample_stats_return_the_averages_then_the_standard_deviations() {
        let weights = [1.0, 4.0, 2.0, 0.5];
        let stats = sample_stats(0.0, 8.0, &weights, 10, 5, 250, 42).unwrap();
        let means = sample_means(0.0, 8.0, &weights, 10, 5, 250, 42).unwrap();

        assert_eq!(stats.len(), 500);
        assert!(stats[..250].iter().zip(&means).all(|(a, b)| (a - b).abs() < 1e-12));
        assert!(stats[250..].iter().all(|&sd| sd > 0.0 && sd < 8.0));
        assert!(matches!(
            sample_stats(0.0, 8.0, &weights, 1, 0, 10, 42),
            Err(BoundaryError::Invalid(_))
        ));
    }

    #[test]
    fn quantiles_take_a_distribution_and_probabilities() {
        let z = quantiles(DistKind::Normal, &[0.0, 1.0], &[0.975]).unwrap()[0];
        let t = quantiles(DistKind::StudentT, &[4.0], &[0.975]).unwrap()[0];

        assert!((z - 1.959_964).abs() < 1e-6);
        assert!((t - 2.776_445).abs() < 1e-5);
        assert_eq!(
            quantiles(DistKind::StudentT, &[], &[0.975]),
            Err(BoundaryError::ParamCount { expected: 1, got: 0 })
        );
        assert!(matches!(
            quantiles(DistKind::Normal, &[0.0, 1.0], &[1.5]),
            Err(BoundaryError::Invalid(_))
        ));
    }

    #[test]
    fn version_matches_the_crate() {
        assert_eq!(version(), "0.1.0");
    }
}
