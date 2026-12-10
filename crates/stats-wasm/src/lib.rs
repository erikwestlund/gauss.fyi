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

pub mod collapsibility;

use stats_core::additive::{self, Process};
use stats_core::{BinnedPopulation, Dist, Moments, population as binned};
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

/// `[mean, sd, skewness]` of one observation from the table.
///
/// JS: `population_moments(0, 120, new Float64Array([3, 9, 14, …])) -> Float64Array(3)`
#[wasm_bindgen]
pub fn population_moments(lo: f64, hi: f64, weights: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(moments_array(population(lo, hi, weights)?.moments()))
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

    #[test]
    fn version_matches_the_crate() {
        assert_eq!(version(), "0.1.0");
    }
}
