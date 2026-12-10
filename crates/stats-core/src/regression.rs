//! Linear regression: data simulated from a normal linear model, and least
//! squares estimates fitted to data.
//!
//! ```text
//! Y = β₀ + β₁·x + β₂·g + sd(x)·Z        Z ~ N(0, 1)
//! ```
//!
//! At every combination of the predictors, `Y` is normal around the conditional
//! mean `β₀ + β₁·x + β₂·g`. The predictor `x` is itself normal, and `g` is 0 or
//! 1 for two groups that alternate, so a sample always holds both.
//!
//! The model assumes one standard deviation σ at every `x`. `spread_growth`
//! breaks that assumption on purpose: `sd(x) = σ·exp(growth·(x − x̄))`.
//!
//! A sample is keyed by `(seed, sample_index)` and each observation consumes
//! two uniforms, one for `x` and one for the noise. A sample of `n + 1` therefore
//! extends the sample of `n`, and changing a coefficient moves the same points
//! instead of drawing new ones.

use statrs::distribution::{ContinuousCDF, Normal};

use crate::rng::DrawRng;
use crate::{Error, Result, finite, positive};

pub const MAX_SAMPLE_SIZE: u32 = 5_000;
pub const MAX_SAMPLES_PER_CALL: u32 = 100_000;
/// Values each fit contributes to a flat list: intercept, slope, group effect, residual SD.
pub const FIT_STRIDE: usize = 4;

/// The data-generating process for one sample.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Regression {
    pub intercept: f64,
    pub slope: f64,
    /// Added to the mean of the second group. Ignored unless `groups` is set.
    pub group_effect: f64,
    /// SD of `Y` around its conditional mean, at `x = x_mean` when the spread grows.
    pub sigma: f64,
    /// Rate at which the log of the SD rises with `x`. 0 is the model's assumption.
    pub spread_growth: f64,
    pub x_mean: f64,
    pub x_sd: f64,
    /// Whether observations alternate between two groups, the second predictor.
    pub groups: bool,
}

/// One simulated sample, a column per variable.
#[derive(Debug, Clone, PartialEq)]
pub struct Sample {
    pub x: Vec<f64>,
    /// 0 or 1 for each observation. All 0 without groups.
    pub group: Vec<f64>,
    pub y: Vec<f64>,
}

/// Least squares estimates.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Fit {
    pub intercept: f64,
    pub slope: f64,
    /// 0 when the fit had one predictor.
    pub group_effect: f64,
    /// Residual SD: √(RSS / (n − p − 1)) for `p` predictors.
    pub sigma: f64,
}

impl Regression {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        intercept: f64,
        slope: f64,
        group_effect: f64,
        sigma: f64,
        spread_growth: f64,
        x_mean: f64,
        x_sd: f64,
        groups: bool,
    ) -> Result<Self> {
        Ok(Regression {
            intercept: finite("intercept", intercept)?,
            slope: finite("slope", slope)?,
            group_effect: finite("group_effect", group_effect)?,
            sigma: positive("sigma", sigma)?,
            spread_growth: finite("spread_growth", spread_growth)?,
            x_mean: finite("x_mean", x_mean)?,
            x_sd: positive("x_sd", x_sd)?,
            groups,
        })
    }

    /// The conditional mean of `Y` at `x` in group `g`: the linear predictor.
    pub fn mean_at(&self, x: f64, group: f64) -> f64 {
        let shift = if self.groups { self.group_effect * group } else { 0.0 };

        self.intercept + self.slope * x + shift
    }

    /// The SD of `Y` around its conditional mean at `x`.
    pub fn sd_at(&self, x: f64) -> f64 {
        self.sigma * (self.spread_growth * (x - self.x_mean)).exp()
    }

    /// Predictors for a least squares fit of this process's samples.
    pub fn predictors(&self) -> usize {
        if self.groups { 2 } else { 1 }
    }

    /// Sample `sample_index`, in the order its observations were drawn.
    pub fn sample(&self, n: u32, sample_index: u32, seed: u32) -> Result<Sample> {
        check_sample_size(n, 1)?;
        let mut sample = Sample::with_capacity(n as usize);
        self.fill(&mut sample, n, sample_index, seed);

        Ok(sample)
    }

    /// Least squares fits of samples `start .. start + count`, each of `n`
    /// observations, as a flat list with [`FIT_STRIDE`] values per sample.
    pub fn fits(&self, n: u32, start: u32, count: u32, seed: u32) -> Result<Vec<f64>> {
        // Enough observations for every coefficient and one residual degree of freedom.
        check_sample_size(n, self.predictors() as u32 + 2)?;
        if count > MAX_SAMPLES_PER_CALL {
            return Err(Error::OutOfRange {
                name: "count",
                value: f64::from(count),
                min: 0.0,
                max: f64::from(MAX_SAMPLES_PER_CALL),
            });
        }
        let end = start.checked_add(count).ok_or(Error::OutOfRange {
            name: "start + count",
            value: f64::from(start) + f64::from(count),
            min: 0.0,
            max: f64::from(u32::MAX),
        })?;

        let mut sample = Sample::with_capacity(n as usize);
        let mut fits = Vec::with_capacity(count as usize * FIT_STRIDE);
        for index in start..end {
            self.fill(&mut sample, n, index, seed);
            let fit = if self.groups {
                least_squares(&sample.x, Some(&sample.group), &sample.y)?
            } else {
                least_squares(&sample.x, None, &sample.y)?
            };
            fits.extend([fit.intercept, fit.slope, fit.group_effect, fit.sigma]);
        }

        Ok(fits)
    }

    /// SD of the slope estimate across samples of `n`, when the spread is constant.
    ///
    /// Given the predictors the slope's variance is σ²/S, where S is the sum of
    /// squares of `x` about its mean (within groups, when there are two). S is
    /// `x_sd²` times a chi-square variable with `n − p` degrees of freedom, and
    /// the mean of its reciprocal is `1/(n − p − 2)`.
    pub fn slope_sd(&self, n: u32) -> Result<f64> {
        let p = self.predictors() as u32;
        check_sample_size(n, p + 3)?;

        Ok(self.sigma / (self.x_sd * f64::from(n - p - 2).sqrt()))
    }

    fn fill(&self, sample: &mut Sample, n: u32, sample_index: u32, seed: u32) {
        let normal = Normal::standard();
        let mut rng = DrawRng::new(seed, sample_index);
        sample.clear();
        for i in 0..n {
            let x = self.x_mean + self.x_sd * normal.inverse_cdf(rng.uniform());
            let z = normal.inverse_cdf(rng.uniform());
            let group = if self.groups { f64::from(i % 2) } else { 0.0 };
            sample.x.push(x);
            sample.group.push(group);
            sample.y.push(self.mean_at(x, group) + self.sd_at(x) * z);
        }
    }
}

impl Sample {
    fn with_capacity(n: usize) -> Self {
        Sample {
            x: Vec::with_capacity(n),
            group: Vec::with_capacity(n),
            y: Vec::with_capacity(n),
        }
    }

    fn clear(&mut self) {
        self.x.clear();
        self.group.clear();
        self.y.clear();
    }
}

/// Ordinary least squares of `y` on `x`, and on a second predictor when given.
///
/// Every column is centered on its mean first, which removes the intercept
/// from the problem and keeps the sums small when the values sit far from zero
/// (heights near 69 inches). The second predictor is then made orthogonal to
/// the first, a Gram–Schmidt step, so each coefficient comes from one division
/// instead of from inverting a matrix of cross-products.
pub fn least_squares(x: &[f64], second: Option<&[f64]>, y: &[f64]) -> Result<Fit> {
    let n = y.len();
    let predictors = if second.is_some() { 2 } else { 1 };
    if x.len() != n || second.is_some_and(|second| second.len() != n) {
        return Err(Error::LengthMismatch {
            expected: n,
            got: second.map_or(x.len(), |second| if x.len() != n { x.len() } else { second.len() }),
        });
    }
    if n < predictors + 2 {
        return Err(Error::OutOfRange {
            name: "observations",
            value: n as f64,
            min: (predictors + 2) as f64,
            max: f64::INFINITY,
        });
    }
    for (name, column) in [("x", Some(x)), ("second predictor", second), ("y", Some(y))] {
        for &value in column.unwrap_or_default() {
            finite(name, value)?;
        }
    }

    let x_mean = mean(x);
    let y_mean = mean(y);
    let sxx: f64 = x.iter().map(|x| (x - x_mean).powi(2)).sum();
    let sxy: f64 = x.iter().zip(y).map(|(x, y)| (x - x_mean) * (y - y_mean)).sum();
    if sxx <= f64::EPSILON * sum_of_squares(x) {
        return Err(Error::NoVariation { name: "x" });
    }

    let Some(second) = second else {
        let slope = sxy / sxx;
        let intercept = y_mean - slope * x_mean;
        let rss: f64 = x.iter().zip(y).map(|(x, y)| (y - intercept - slope * x).powi(2)).sum();

        return Ok(Fit {
            intercept,
            slope,
            group_effect: 0.0,
            sigma: (rss / (n - 2) as f64).sqrt(),
        });
    };

    // What is left of the second predictor after removing its projection on x.
    let second_mean = mean(second);
    let overlap: f64 = x
        .iter()
        .zip(second)
        .map(|(x, g)| (x - x_mean) * (g - second_mean))
        .sum::<f64>()
        / sxx;
    let rest = |x: f64, g: f64| (g - second_mean) - overlap * (x - x_mean);
    let total: f64 = second.iter().map(|g| (g - second_mean).powi(2)).sum();
    let left: f64 = x.iter().zip(second).map(|(&x, &g)| rest(x, g).powi(2)).sum();
    if left <= 1e-12 * total || total <= f64::EPSILON * sum_of_squares(second) {
        return Err(Error::NoVariation {
            name: "second predictor",
        });
    }

    let group_effect = x
        .iter()
        .zip(second)
        .zip(y)
        .map(|((&x, &g), y)| rest(x, g) * (y - y_mean))
        .sum::<f64>()
        / left;
    let slope = sxy / sxx - group_effect * overlap;
    let intercept = y_mean - slope * x_mean - group_effect * second_mean;
    let rss: f64 = x
        .iter()
        .zip(second)
        .zip(y)
        .map(|((x, g), y)| (y - intercept - slope * x - group_effect * g).powi(2))
        .sum();

    Ok(Fit {
        intercept,
        slope,
        group_effect,
        sigma: (rss / (n - 3) as f64).sqrt(),
    })
}

fn mean(values: &[f64]) -> f64 {
    values.iter().sum::<f64>() / values.len() as f64
}

fn sum_of_squares(values: &[f64]) -> f64 {
    values.iter().map(|value| value * value).sum()
}

fn check_sample_size(n: u32, min: u32) -> Result<()> {
    if (min..=MAX_SAMPLE_SIZE).contains(&n) {
        Ok(())
    } else {
        Err(Error::OutOfRange {
            name: "n",
            value: f64::from(n),
            min: f64::from(min),
            max: f64::from(MAX_SAMPLE_SIZE),
        })
    }
}

#[cfg(test)]
mod tests {
    use approx::assert_relative_eq;

    use super::*;

    // Twelve made-up records in inches: a parents' height, daughter (1) or son (0), the child's height.
    const X: [f64; 12] = [64.5, 66.2, 67.0, 67.8, 68.3, 68.9, 69.4, 69.9, 70.6, 71.2, 72.0, 73.5];
    const G: [f64; 12] = [0.0, 1.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 1.0, 0.0];
    const Y: [f64; 12] = [66.1, 61.9, 63.4, 68.0, 70.2, 63.0, 69.5, 65.8, 64.1, 72.3, 66.0, 73.9];

    // One predictor with a mean of 69.2 and an SD of 1.8, on the scale of heights in inches.
    fn sons() -> Regression {
        Regression::new(19.91, 0.713, 0.0, 2.3, 0.0, 69.2, 1.8, false).unwrap()
    }

    fn children() -> Regression {
        Regression::new(21.73, 0.687, -5.215, 2.17, 0.0, 69.2, 1.8, true).unwrap()
    }

    fn column(fits: &[f64], index: usize) -> Vec<f64> {
        fits.chunks(FIT_STRIDE).map(|fit| fit[index]).collect()
    }

    fn mean_and_sd(values: &[f64]) -> (f64, f64) {
        let mean = mean(values);
        let variance = values.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / (values.len() - 1) as f64;

        (mean, variance.sqrt())
    }

    #[test]
    fn one_predictor_matches_r() {
        // R: coef(lm(y ~ x)), sigma(lm(y ~ x))
        let fit = least_squares(&X, None, &Y).unwrap();

        assert_relative_eq!(fit.intercept, 11.487427019845768, max_relative = 1e-10);
        assert_relative_eq!(fit.slope, 0.803510039505427, max_relative = 1e-10);
        assert_relative_eq!(fit.sigma, 3.37117663405649, max_relative = 1e-10);
        assert_eq!(fit.group_effect, 0.0);
    }

    #[test]
    fn two_predictors_match_r() {
        // R: coef(lm(y ~ x + g)), sigma(lm(y ~ x + g))
        let fit = least_squares(&X, Some(&G), &Y).unwrap();

        assert_relative_eq!(fit.intercept, 14.75177252068525, max_relative = 1e-10);
        assert_relative_eq!(fit.slope, 0.79934739540846, max_relative = 1e-10);
        assert_relative_eq!(fit.group_effect, -5.95334421007653, max_relative = 1e-10);
        assert_relative_eq!(fit.sigma, 0.902012331264917, max_relative = 1e-10);
    }

    #[test]
    fn an_exact_line_is_recovered_with_no_residual_spread() {
        let x: Vec<f64> = (0..20).map(f64::from).collect();
        let g: Vec<f64> = (0..20).map(|i| f64::from(i % 3 == 0)).collect();
        let y: Vec<f64> = x.iter().zip(&g).map(|(x, g)| 2.0 + 3.0 * x - 4.0 * g).collect();
        let fit = least_squares(&x, Some(&g), &y).unwrap();

        assert_relative_eq!(fit.intercept, 2.0, epsilon = 1e-10);
        assert_relative_eq!(fit.slope, 3.0, epsilon = 1e-10);
        assert_relative_eq!(fit.group_effect, -4.0, epsilon = 1e-10);
        assert!(fit.sigma < 1e-10);
    }

    #[test]
    fn predictors_far_from_zero_keep_their_precision() {
        // The same data with x shifted by ten million. The slope and residual SD
        // do not depend on the shift, and R agrees to nine digits.
        let shifted: Vec<f64> = X.iter().map(|x| x + 1e7).collect();
        let fit = least_squares(&shifted, None, &Y).unwrap();

        assert_relative_eq!(fit.slope, 0.803510039505427, max_relative = 1e-8);
        assert_relative_eq!(fit.sigma, 3.37117663405649, max_relative = 1e-8);
        assert_relative_eq!(fit.intercept, -8.03508891556481e6, max_relative = 1e-8);
    }

    #[test]
    fn a_large_sample_recovers_the_coefficients_and_the_residual_sd() {
        let truth = children();
        let sample = truth.sample(MAX_SAMPLE_SIZE, 0, 2026).unwrap();
        let fit = least_squares(&sample.x, Some(&sample.group), &sample.y).unwrap();

        // Each tolerance is about four standard errors at n = 5,000.
        assert!((fit.slope - truth.slope).abs() < 4.0 * 2.17 / (1.8 * 5_000_f64.sqrt()));
        assert!((fit.group_effect - truth.group_effect).abs() < 4.0 * 2.17 * 2.0 / 5_000_f64.sqrt());
        assert!((fit.intercept - truth.intercept).abs() < 5.0);
        assert_relative_eq!(fit.sigma, truth.sigma, max_relative = 0.04);
    }

    #[test]
    fn residuals_from_the_true_line_have_the_models_sd() {
        let truth = sons();
        let sample = truth.sample(MAX_SAMPLE_SIZE, 3, 7).unwrap();
        let residuals: Vec<f64> = sample
            .x
            .iter()
            .zip(&sample.y)
            .map(|(&x, y)| y - truth.mean_at(x, 0.0))
            .collect();
        let (mean, sd) = mean_and_sd(&residuals);

        assert!(mean.abs() < 4.0 * 2.3 / 5_000_f64.sqrt());
        assert_relative_eq!(sd, 2.3, max_relative = 0.04);
    }

    #[test]
    fn the_predictor_has_its_mean_and_sd() {
        let sample = sons().sample(MAX_SAMPLE_SIZE, 1, 11).unwrap();
        let (mean, sd) = mean_and_sd(&sample.x);

        assert!((mean - 69.2).abs() < 4.0 * 1.8 / 5_000_f64.sqrt());
        assert_relative_eq!(sd, 1.8, max_relative = 0.04);
    }

    #[test]
    fn estimates_across_samples_center_on_the_truth_with_the_expected_sd() {
        for (truth, n) in [(sons(), 10), (sons(), 50), (children(), 12), (children(), 80)] {
            let fits = truth.fits(n, 0, 20_000, 5).unwrap();
            let (slope, slope_sd) = mean_and_sd(&column(&fits, 1));
            let (sigma, _) = mean_and_sd(&column(&fits, 3));
            let expected = truth.slope_sd(n).unwrap();

            assert!((slope - truth.slope).abs() < 4.0 * expected / 20_000_f64.sqrt());
            assert_relative_eq!(slope_sd, expected, max_relative = 0.03);
            assert_relative_eq!(sigma, truth.sigma, max_relative = 0.05);
        }
    }

    #[test]
    fn the_slopes_sd_follows_the_formula() {
        assert_relative_eq!(sons().slope_sd(28).unwrap(), 2.3 / (1.8 * 5.0), max_relative = 1e-12);
        assert_relative_eq!(
            children().slope_sd(29).unwrap(),
            2.17 / (1.8 * 5.0),
            max_relative = 1e-12
        );
    }

    #[test]
    fn groups_alternate_and_shift_the_mean() {
        let truth = children();
        let sample = truth.sample(4_000, 0, 1).unwrap();
        let residual = |group: f64| {
            let values: Vec<f64> = (0..4_000)
                .filter(|&i| sample.group[i] == group)
                .map(|i| sample.y[i] - truth.intercept - truth.slope * sample.x[i])
                .collect();
            mean(&values)
        };

        assert!(sample.group.iter().enumerate().all(|(i, &g)| g == (i % 2) as f64));
        assert!(residual(0.0).abs() < 0.2);
        assert!((residual(1.0) - truth.group_effect).abs() < 0.2);
        assert!(sons().sample(10, 0, 1).unwrap().group.iter().all(|&g| g == 0.0));
    }

    #[test]
    fn a_growing_spread_widens_the_distribution_at_high_x() {
        let growth = 2_f64.ln() / 3.6;
        let truth = Regression::new(19.91, 0.713, 0.0, 2.3, growth, 69.2, 1.8, false).unwrap();
        let sample = truth.sample(MAX_SAMPLE_SIZE, 0, 9).unwrap();
        let spread = |keep: fn(f64) -> bool| {
            let residuals: Vec<f64> = (0..sample.x.len())
                .filter(|&i| keep(sample.x[i]))
                .map(|i| sample.y[i] - truth.mean_at(sample.x[i], 0.0))
                .collect();
            mean_and_sd(&residuals).1
        };

        assert_relative_eq!(truth.sd_at(69.2), 2.3, max_relative = 1e-12);
        assert_relative_eq!(truth.sd_at(72.8), 4.6, max_relative = 1e-12);
        assert!(spread(|x| x > 70.5) > 1.5 * spread(|x| x < 67.9));
    }

    #[test]
    fn changing_a_coefficient_moves_the_same_points() {
        let steeper = Regression { slope: 0.9, ..sons() };
        let a = sons().sample(50, 4, 3).unwrap();
        let b = steeper.sample(50, 4, 3).unwrap();

        assert_eq!(a.x, b.x);
        for i in 0..50 {
            assert_relative_eq!(b.y[i] - a.y[i], (0.9 - 0.713) * a.x[i], epsilon = 1e-9);
        }
    }

    #[test]
    fn the_same_seed_gives_the_same_sample() {
        assert_eq!(sons().sample(40, 2, 7).unwrap(), sons().sample(40, 2, 7).unwrap());
        assert_ne!(sons().sample(40, 2, 7).unwrap(), sons().sample(40, 2, 8).unwrap());
        assert_ne!(sons().sample(40, 2, 7).unwrap(), sons().sample(40, 3, 7).unwrap());
    }

    #[test]
    fn a_larger_sample_extends_the_same_observations() {
        let shorter = children().sample(30, 5, 11).unwrap();
        let longer = children().sample(31, 5, 11).unwrap();

        assert_eq!(shorter.x[..], longer.x[..30]);
        assert_eq!(shorter.y[..], longer.y[..30]);
    }

    #[test]
    fn chunk_size_does_not_change_the_fits() {
        let whole = children().fits(25, 0, 2_000, 99).unwrap();
        let chunked: Vec<f64> = (0..10)
            .flat_map(|chunk| children().fits(25, chunk * 200, 200, 99).unwrap())
            .collect();

        assert_eq!(whole, chunked);
    }

    #[test]
    fn a_fit_in_the_list_is_the_fit_of_its_sample() {
        let truth = children();
        let sample = truth.sample(25, 123, 5).unwrap();
        let fit = least_squares(&sample.x, Some(&sample.group), &sample.y).unwrap();

        assert_eq!(
            truth.fits(25, 123, 1, 5).unwrap(),
            vec![fit.intercept, fit.slope, fit.group_effect, fit.sigma]
        );
    }

    #[test]
    fn fits_that_are_not_unique_are_rejected() {
        let flat = [70.0; 6];
        let y = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0];
        let x = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0];
        let doubled: Vec<f64> = x.iter().map(|x| 2.0 * x + 1.0).collect();

        assert_eq!(least_squares(&flat, None, &y), Err(Error::NoVariation { name: "x" }));
        assert_eq!(
            least_squares(&x, Some(&flat), &y),
            Err(Error::NoVariation {
                name: "second predictor"
            })
        );
        assert_eq!(
            least_squares(&x, Some(&doubled), &y),
            Err(Error::NoVariation {
                name: "second predictor"
            })
        );
    }

    #[test]
    fn invalid_inputs_are_rejected() {
        assert!(least_squares(&[1.0, 2.0], None, &[1.0, 2.0]).is_err());
        assert!(least_squares(&[1.0, 2.0, 3.0], None, &[1.0, 2.0]).is_err());
        assert!(least_squares(&X, Some(&G[..5]), &Y).is_err());
        assert!(least_squares(&[1.0, 2.0, f64::NAN], None, &[1.0, 2.0, 3.0]).is_err());
        assert!(least_squares(&[1.0, 2.0, 3.0], None, &[1.0, f64::INFINITY, 3.0]).is_err());

        assert!(Regression::new(0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, false).is_err());
        assert!(Regression::new(0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 0.0, false).is_err());
        assert!(Regression::new(f64::NAN, 1.0, 0.0, 1.0, 0.0, 0.0, 1.0, false).is_err());
        assert!(Regression::new(0.0, 1.0, 0.0, 1.0, f64::INFINITY, 0.0, 1.0, false).is_err());

        assert!(sons().sample(0, 0, 1).is_err());
        assert!(sons().sample(MAX_SAMPLE_SIZE + 1, 0, 1).is_err());
        assert!(sons().fits(2, 0, 10, 1).is_err());
        assert!(children().fits(3, 0, 10, 1).is_err());
        assert!(sons().fits(10, 0, MAX_SAMPLES_PER_CALL + 1, 1).is_err());
        assert!(sons().fits(10, u32::MAX, 2, 1).is_err());
        assert!(sons().slope_sd(3).is_err());
    }
}
