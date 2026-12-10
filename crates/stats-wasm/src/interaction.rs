//! Exports for the interaction-effects page: `E[Y | X, Z] = β₀ + β₁X + β₂Z + β₃XZ`.
//!
//! The data cross as three `Float64Array`s of equal length (x, z, y). A fit
//! crosses back as one flat array, [`FIT_LENGTH`] numbers long, and JS hands
//! that same array to the exports that need the fit again:
//!
//! ```text
//! [β₀, β₁, β₂, β₃, residual SD, degrees of freedom, then the 4×4 covariance row by row]
//! ```

use stats_core::interaction::{self, Error, Fit, Logistic, Model};
use wasm_bindgen::prelude::*;

pub const FIT_LENGTH: usize = 22;

/// Least squares with the product term. Returns the flat fit described above.
#[wasm_bindgen]
pub fn interaction_fit(x: &[f64], z: &[f64], y: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(pack(&interaction::fit(x, z, y)?))
}

/// Least squares without the product term: `[β₀, β₁, β₂, residual SD]`.
#[wasm_bindgen]
pub fn interaction_fit_additive(x: &[f64], z: &[f64], y: &[f64]) -> Result<Vec<f64>, JsError> {
    let fit = interaction::fit_additive(x, z, y)?;

    Ok([fit.coefficients, vec![fit.sigma]].concat())
}

/// The best `[β₀, β₁, β₂]` with β₃ held at `b3`: `[β₀, β₁, β₂, b3, residual SD]`.
#[wasm_bindgen]
pub fn interaction_fit_given_product(x: &[f64], z: &[f64], y: &[f64], b3: f64) -> Result<Vec<f64>, JsError> {
    Ok(interaction::fit_given_product(x, z, y, b3)?)
}

/// The slope of X at each `z`, four numbers per `z`: `[slope, standard error, lower, upper]`.
#[wasm_bindgen]
pub fn interaction_simple_slopes(fit: &[f64], zs: &[f64], level: f64) -> Result<Vec<f64>, JsError> {
    Ok(simple_slopes(fit, zs, level)?)
}

/// The Johnson–Neyman region as `[from, to]` pairs: the ranges of Z on which
/// the slope's confidence interval excludes zero. An end may be ±Infinity.
#[wasm_bindgen]
pub fn interaction_johnson_neyman(fit: &[f64], level: f64) -> Result<Vec<f64>, JsError> {
    Ok(johnson_neyman(fit, level)?)
}

/// The t value that puts `level` of a t distribution with `df` degrees of freedom within ±t.
#[wasm_bindgen]
pub fn interaction_critical_t(df: f64, level: f64) -> Result<f64, JsError> {
    Ok(interaction::critical_t(df, level)?)
}

/// `n` distinct row numbers below `total`, for a random subsample of the data.
#[wasm_bindgen]
pub fn interaction_sample_rows(total: u32, n: u32, draw_index: u32, seed: u32) -> Result<Vec<u32>, JsError> {
    Ok(interaction::sample_rows(total, n, draw_index, seed)?)
}

/// Fits of samples `start .. start + count`, each of `n` rows simulated from
/// the model `beta` and `sigma` at `(x, z)` pairs drawn from the data. Seven
/// numbers per sample: `[β̂₀, β̂₁, β̂₂, β̂₃, Var(β̂₁), Cov(β̂₁, β̂₃), Var(β̂₃)]`.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn interaction_simulate_fits(
    x: &[f64],
    z: &[f64],
    beta: &[f64],
    sigma: f64,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, JsError> {
    Ok(simulate_fits(x, z, beta, sigma, n, start, count, seed)?)
}

/// Probabilities from a logistic model `gamma` at `x` and each `z`.
#[wasm_bindgen]
pub fn interaction_logistic_probabilities(gamma: &[f64], x: f64, zs: &[f64]) -> Result<Vec<f64>, JsError> {
    let model = Logistic::new(gamma)?;

    Ok(zs.iter().map(|&z| model.probability(x, z)).collect())
}

/// At each `z`: the difference in probability between X = 1 and X = 0, then
/// how fast that difference changes with Z. Two numbers per `z`.
#[wasm_bindgen]
pub fn interaction_logistic_differences(gamma: &[f64], zs: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(logistic_differences(gamma, zs)?)
}

/// Average marginal effects over `zs`: the mean difference in probability
/// between X = 1 and X = 0, then the mean slope along Z at X = 0 and at X = 1.
#[wasm_bindgen]
pub fn interaction_logistic_average_marginal_effects(gamma: &[f64], zs: &[f64]) -> Result<Vec<f64>, JsError> {
    Ok(Logistic::new(gamma)?.average_marginal_effects(zs).to_vec())
}

pub fn simple_slopes(fit: &[f64], zs: &[f64], level: f64) -> Result<Vec<f64>, Error> {
    Ok(interaction::simple_slopes(&unpack(fit)?, zs, level)?
        .iter()
        .flat_map(|slope| [slope.slope, slope.se, slope.lower, slope.upper])
        .collect())
}

pub fn johnson_neyman(fit: &[f64], level: f64) -> Result<Vec<f64>, Error> {
    Ok(interaction::johnson_neyman(&unpack(fit)?, level)?
        .iter()
        .flat_map(|&(from, to)| [from, to])
        .collect())
}

#[allow(clippy::too_many_arguments)]
pub fn simulate_fits(
    x: &[f64],
    z: &[f64],
    beta: &[f64],
    sigma: f64,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>, Error> {
    interaction::simulate_fits(x, z, &Model::new(beta, sigma)?, n, start, count, seed)
}

pub fn logistic_differences(gamma: &[f64], zs: &[f64]) -> Result<Vec<f64>, Error> {
    let model = Logistic::new(gamma)?;

    Ok(zs
        .iter()
        .flat_map(|&z| [model.difference(z), model.difference_slope(z)])
        .collect())
}

pub fn pack(fit: &Fit) -> Vec<f64> {
    let mut values = fit.coefficients.clone();
    values.push(fit.sigma);
    values.push(fit.df as f64);
    values.extend(&fit.covariance);

    values
}

pub fn unpack(values: &[f64]) -> Result<Fit, Error> {
    if values.len() != FIT_LENGTH {
        return Err(Error::Length {
            name: "the fit",
            expected: FIT_LENGTH,
            got: values.len(),
        });
    }

    Ok(Fit {
        coefficients: values[..4].to_vec(),
        sigma: values[4],
        df: values[5] as usize,
        covariance: values[6..].to_vec(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const X: [f64; 8] = [0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0];
    const Z: [f64; 8] = [23.0, 31.0, 38.0, 44.0, 52.0, 57.0, 61.0, 78.0];
    const Y: [f64; 8] = [118.0, 104.3, 121.7, 112.0, 127.3, 119.7, 124.0, 141.7];

    #[test]
    fn a_fit_survives_the_round_trip() {
        let fit = interaction::fit(&X, &Z, &Y).unwrap();
        let packed = pack(&fit);

        assert_eq!(packed.len(), FIT_LENGTH);
        assert_eq!(unpack(&packed).unwrap(), fit);
        assert!(matches!(unpack(&packed[..5]), Err(Error::Length { .. })));
    }

    #[test]
    fn slopes_and_regions_come_back_flat() {
        let fit = pack(&interaction::fit(&X, &Z, &Y).unwrap());
        let slopes = simple_slopes(&fit, &[20.0, 50.0, 80.0], 0.95).unwrap();

        assert_eq!(slopes.len(), 12);
        assert!(slopes.chunks(4).all(|s| s[2] < s[0] && s[0] < s[3] && s[1] > 0.0));
        assert_eq!(johnson_neyman(&fit, 0.95).unwrap().len() % 2, 0);
        assert!(simple_slopes(&fit, &[20.0], 1.5).is_err());
    }

    #[test]
    fn simulated_fits_have_seven_numbers_each() {
        let fits = simulate_fits(&X, &Z, &[110.0, -18.0, 0.25, 0.26], 16.0, 40, 0, 25, 42).unwrap();

        assert_eq!(fits.len(), 25 * 7);
        assert!(simulate_fits(&X, &Z, &[110.0, -18.0, 0.25], 16.0, 40, 0, 25, 42).is_err());
        assert!(simulate_fits(&X, &Z, &[110.0, -18.0, 0.25, 0.26], -1.0, 40, 0, 25, 42).is_err());
    }

    #[test]
    fn logistic_differences_pair_a_difference_with_its_slope() {
        let values = logistic_differences(&[-0.95, -0.6, 0.033, 0.0], &[-20.0, 0.0, 20.0]).unwrap();

        assert_eq!(values.len(), 6);
        assert!(values.chunks(2).all(|pair| pair[0] < 0.0));
        assert!(logistic_differences(&[0.0, 1.0], &[0.0]).is_err());
    }
}
