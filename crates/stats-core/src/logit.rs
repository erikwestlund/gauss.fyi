//! The logit, the logistic function, and logistic regression with one predictor.
//!
//! - [`logit`] and [`logistic`] convert between a probability and its log-odds,
//!   and stay accurate at the extremes.
//! - [`simulate`] draws binary outcomes from a line on the log-odds scale
//!   through a latent variable, one generator per observation.
//! - [`fit`] finds the maximum likelihood line by iteratively reweighted least
//!   squares and keeps every iterate, so a page can show the fit converging.

use statrs::distribution::{ContinuousCDF, Normal};

use crate::rng::DrawRng;
use crate::{Error, finite};

/// The most observations a single call simulates or fits.
pub const MAX_OBSERVATIONS: usize = 1_000_000;
const MAX_ITERATIONS: u32 = 50;
/// The fit stops when one more iteration changes the log-likelihood by less than this fraction.
const TOLERANCE: f64 = 1e-12;

/// Errors for data that a logistic regression cannot use.
#[derive(Debug, Clone, PartialEq, thiserror::Error)]
pub enum FitError {
    #[error(transparent)]
    Invalid(#[from] Error),
    #[error("x has {x} values and y has {y}")]
    LengthMismatch { x: usize, y: usize },
    #[error("outcome {index} must be 0 or 1, got {value}")]
    NotBinary { index: usize, value: f64 },
    #[error("the outcomes must include both 0 and 1")]
    OneOutcome,
    #[error("x must take at least two different values")]
    ConstantPredictor,
}

/// The log-odds of a probability: `ln(p / (1 − p))`.
///
/// Returns −∞ at 0, +∞ at 1, and NaN outside 0 to 1. Writing it as
/// `ln(p) − ln(1 − p)` with `ln_1p` keeps full precision for `p` near 0,
/// where `1 − p` alone would round to 1.
pub fn logit(p: f64) -> f64 {
    if !(0.0..=1.0).contains(&p) {
        return f64::NAN;
    }

    p.ln() - (-p).ln_1p()
}

/// The probability with log-odds `eta`: `1 / (1 + e^(−eta))`.
///
/// Each branch only exponentiates a negative number, so a large `|eta|`
/// underflows to 0 instead of overflowing to infinity.
pub fn logistic(eta: f64) -> f64 {
    if eta >= 0.0 {
        1.0 / (1.0 + (-eta).exp())
    } else {
        let e = eta.exp();
        e / (1.0 + e)
    }
}

/// `ln(1 + e^eta)` without overflow, the term a log-likelihood sums.
pub fn log1p_exp(eta: f64) -> f64 {
    if eta > 0.0 {
        eta + (-eta).exp().ln_1p()
    } else {
        eta.exp().ln_1p()
    }
}

/// The density of the standard logistic distribution at `x`, which is `p(1 − p)` for `p = logistic(x)`.
pub fn logistic_density(x: f64) -> f64 {
    let p = logistic(x);

    p * (1.0 - p)
}

/// The log-odds of every probability in `ps`. Each must be between 0 and 1.
pub fn logit_grid(ps: &[f64]) -> crate::Result<Vec<f64>> {
    ps.iter()
        .map(|&p| {
            if (0.0..=1.0).contains(&p) {
                Ok(logit(p))
            } else {
                Err(Error::OutOfRange {
                    name: "p",
                    value: p,
                    min: 0.0,
                    max: 1.0,
                })
            }
        })
        .collect()
}

/// The probability at every log-odds in `etas`.
pub fn logistic_grid(etas: &[f64]) -> Vec<f64> {
    etas.iter().map(|&eta| logistic(eta)).collect()
}

/// The standard normal distribution function at every point in `xs`.
pub fn normal_cdf_grid(xs: &[f64]) -> Vec<f64> {
    let normal = Normal::standard();

    xs.iter().map(|&x| normal.cdf(x)).collect()
}

/// The largest difference between the standard normal distribution function
/// `Φ(x)` and the logistic function `logistic(scale · x)`, over all `x`.
///
/// Both functions are symmetric about 0 and agree in the tails, so a fine grid
/// from 0 to 10 finds the maximum.
pub fn max_cdf_gap(scale: f64) -> crate::Result<f64> {
    const STEPS: u32 = 10_000;
    let scale = crate::positive("scale", scale)?;
    let normal = Normal::standard();

    Ok((0..=STEPS)
        .map(|i| {
            let x = 10.0 * f64::from(i) / f64::from(STEPS);
            (normal.cdf(x) - logistic(scale * x)).abs()
        })
        .fold(0.0, f64::max))
}

/// A line on the log-odds scale: `eta = intercept + slope · x`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Line {
    pub intercept: f64,
    pub slope: f64,
}

impl Line {
    pub fn new(intercept: f64, slope: f64) -> crate::Result<Self> {
        Ok(Line {
            intercept: finite("intercept", intercept)?,
            slope: finite("slope", slope)?,
        })
    }

    pub fn log_odds(&self, x: f64) -> f64 {
        self.intercept + self.slope * x
    }

    pub fn probability(&self, x: f64) -> f64 {
        logistic(self.log_odds(x))
    }
}

/// Simulated observations, one entry per observation in each column.
#[derive(Debug, Clone, PartialEq)]
pub struct Sample {
    pub x: Vec<f64>,
    /// The latent variable `eta + noise`, where the noise is standard logistic.
    pub latent: Vec<f64>,
    /// 1 when the latent variable is above 0, and 0 otherwise.
    pub y: Vec<f64>,
}

/// Observations `start .. start + count` from a logistic regression model.
///
/// Observation `i` has its own generator, keyed by `(seed, i)`. It takes `x`
/// uniformly between `lo` and `hi`, adds standard logistic noise to the line's
/// log-odds at `x`, and records 1 when that latent value is above 0. The
/// chance of a 1 is therefore `logistic(intercept + slope · x)`.
///
/// The uniforms do not depend on the line, so a new line keeps every `x` and
/// every noise value and only moves the outcomes.
pub fn simulate(line: Line, lo: f64, hi: f64, start: u32, count: u32, seed: u32) -> crate::Result<Sample> {
    let lo = finite("lo", lo)?;
    let hi = finite("hi", hi)?;
    if hi <= lo {
        return Err(Error::OutOfRange {
            name: "hi",
            value: hi,
            min: lo,
            max: f64::INFINITY,
        });
    }
    if count as usize > MAX_OBSERVATIONS {
        return Err(Error::OutOfRange {
            name: "count",
            value: f64::from(count),
            min: 0.0,
            max: MAX_OBSERVATIONS as f64,
        });
    }

    let n = count as usize;
    let mut sample = Sample {
        x: Vec::with_capacity(n),
        latent: Vec::with_capacity(n),
        y: Vec::with_capacity(n),
    };
    for index in 0..count {
        let mut rng = DrawRng::new(seed, start.wrapping_add(index));
        let x = lo + (hi - lo) * rng.uniform();
        // The logit of a uniform number follows the standard logistic distribution.
        let latent = line.log_odds(x) + logit(rng.uniform());

        sample.x.push(x);
        sample.latent.push(latent);
        sample.y.push(if latent > 0.0 { 1.0 } else { 0.0 });
    }

    Ok(sample)
}

/// The log-likelihood of a line: the sum of `ln p` over the 1s and `ln(1 − p)` over the 0s.
pub fn log_likelihood(line: Line, x: &[f64], y: &[f64]) -> f64 {
    x.iter()
        .zip(y)
        .map(|(&x, &y)| {
            let eta = line.log_odds(x);
            y * eta - log1p_exp(eta)
        })
        .sum()
}

/// The line after some number of iterations, with its log-likelihood.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Iterate {
    pub line: Line,
    pub log_likelihood: f64,
}

/// A fitted logistic regression.
#[derive(Debug, Clone, PartialEq)]
pub struct Fit {
    pub line: Line,
    pub se_intercept: f64,
    pub se_slope: f64,
    pub log_likelihood: f64,
    /// False when the estimates were still moving at the last iteration, as
    /// they do when a value of `x` separates the 0s from the 1s.
    pub converged: bool,
    /// The starting line (both coefficients 0) and the line after each iteration.
    pub path: Vec<Iterate>,
}

impl Fit {
    /// The number of iterations after the starting line.
    pub fn iterations(&self) -> usize {
        self.path.len() - 1
    }
}

/// Fits `y` (0 or 1) on `x` by maximum likelihood.
///
/// The method is iteratively reweighted least squares, which for the logit
/// link is Newton's method on the log-likelihood. It starts from a flat line
/// at log-odds 0.
pub fn fit(x: &[f64], y: &[f64]) -> Result<Fit, FitError> {
    validate(x, y)?;

    // Centering x leaves every iterate unchanged and keeps the 2×2 system well
    // conditioned when x is far from 0, such as a temperature near 70.
    let n = x.len() as f64;
    let center = x.iter().sum::<f64>() / n;
    let centered = |line: Line| Line {
        intercept: line.intercept - line.slope * center,
        slope: line.slope,
    };

    let mut line = Line {
        intercept: 0.0,
        slope: 0.0,
    };
    let mut ll = log_likelihood(centered(line), x, y);
    let mut path = vec![Iterate {
        line: centered(line),
        log_likelihood: ll,
    }];
    let mut converged = false;

    for _ in 0..MAX_ITERATIONS {
        let info = Information::at(line, x, y, center);
        let Some((step_intercept, step_slope)) = info.solve() else {
            break;
        };
        line = Line {
            intercept: line.intercept + step_intercept,
            slope: line.slope + step_slope,
        };
        if !(line.intercept.is_finite() && line.slope.is_finite()) {
            break;
        }

        let next = log_likelihood(centered(line), x, y);
        path.push(Iterate {
            line: centered(line),
            log_likelihood: next,
        });
        let settled = (next - ll).abs() <= TOLERANCE * (next.abs() + 0.1);
        ll = next;
        if settled {
            converged = true;
            break;
        }
    }

    // With separated data the log-likelihood creeps toward 0 and can pass the
    // tolerance while the slope still grows without bound.
    let last = path[path.len() - 1];
    let info = Information::at(
        Line {
            intercept: last.line.intercept + last.line.slope * center,
            slope: last.line.slope,
        },
        x,
        y,
        center,
    );
    let covariance = info.inverse();
    converged &= covariance.is_some() && last.log_likelihood < -1e-6;
    let (se_intercept, se_slope) = covariance.map_or((f64::NAN, f64::NAN), |(c00, c01, c11)| {
        ((c00 - 2.0 * center * c01 + center * center * c11).sqrt(), c11.sqrt())
    });

    Ok(Fit {
        line: last.line,
        se_intercept,
        se_slope,
        log_likelihood: last.log_likelihood,
        converged,
        path,
    })
}

fn validate(x: &[f64], y: &[f64]) -> Result<(), FitError> {
    if x.len() != y.len() {
        return Err(FitError::LengthMismatch { x: x.len(), y: y.len() });
    }
    if x.len() > MAX_OBSERVATIONS {
        return Err(Error::OutOfRange {
            name: "observations",
            value: x.len() as f64,
            min: 2.0,
            max: MAX_OBSERVATIONS as f64,
        }
        .into());
    }
    for &value in x {
        finite("x", value)?;
    }
    if let Some((index, &value)) = y.iter().enumerate().find(|&(_, &value)| value != 0.0 && value != 1.0) {
        return Err(FitError::NotBinary { index, value });
    }
    if !(y.contains(&0.0) && y.contains(&1.0)) {
        return Err(FitError::OneOutcome);
    }
    if x.iter().all(|&value| value == x[0]) {
        return Err(FitError::ConstantPredictor);
    }

    Ok(())
}

/// The score and the Fisher information of a line, with `x` measured from `center`.
struct Information {
    score: (f64, f64),
    // The symmetric 2×2 information matrix: [[i00, i01], [i01, i11]].
    i00: f64,
    i01: f64,
    i11: f64,
}

impl Information {
    /// `line` is in centered coordinates: its intercept is the log-odds at `center`.
    fn at(line: Line, x: &[f64], y: &[f64], center: f64) -> Self {
        let mut info = Information {
            score: (0.0, 0.0),
            i00: 0.0,
            i01: 0.0,
            i11: 0.0,
        };
        for (&x, &y) in x.iter().zip(y) {
            let d = x - center;
            let p = logistic(line.intercept + line.slope * d);
            let weight = p * (1.0 - p);
            info.score.0 += y - p;
            info.score.1 += (y - p) * d;
            info.i00 += weight;
            info.i01 += weight * d;
            info.i11 += weight * d * d;
        }

        info
    }

    /// The inverse of the information matrix, or `None` when it is singular.
    fn inverse(&self) -> Option<(f64, f64, f64)> {
        let det = self.i00 * self.i11 - self.i01 * self.i01;
        if !det.is_finite() || det <= f64::EPSILON * self.i00 * self.i11 {
            return None;
        }

        Some((self.i11 / det, -self.i01 / det, self.i00 / det))
    }

    /// The change in the intercept and slope for one iteration.
    fn solve(&self) -> Option<(f64, f64)> {
        let (c00, c01, c11) = self.inverse()?;

        Some((
            c00 * self.score.0 + c01 * self.score.1,
            c01 * self.score.0 + c11 * self.score.1,
        ))
    }
}

#[cfg(test)]
mod tests {
    use approx::assert_relative_eq;

    use super::*;

    // Launch temperature (°F) and whether any primary O-ring showed thermal
    // distress, for the 23 shuttle flights before Challenger, in flight order.
    const TEMPERATURE: [f64; 23] = [
        66.0, 70.0, 69.0, 68.0, 67.0, 72.0, 73.0, 70.0, 57.0, 63.0, 70.0, 78.0, 67.0, 53.0, 67.0, 75.0, 70.0, 81.0,
        76.0, 79.0, 75.0, 76.0, 58.0,
    ];
    const DISTRESS: [f64; 23] = [
        0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0,
        1.0,
    ];

    #[test]
    fn logit_matches_reference_values() {
        // R: qlogis(c(0.2, 0.8, 1e-10, 0.999))
        assert_relative_eq!(logit(0.2), -1.386_294_361_119_890_6, max_relative = 1e-15);
        assert_relative_eq!(logit(0.8), 1.386_294_361_119_890_8, max_relative = 1e-15);
        assert_relative_eq!(logit(1e-10), -23.025_850_929_840_455, max_relative = 1e-15);
        assert_relative_eq!(logit(0.999), 6.906_754_778_648_553, max_relative = 1e-14);
    }

    #[test]
    fn logit_is_zero_at_one_half_and_odd_about_it() {
        assert_eq!(logit(0.5), 0.0);
        for p in [0.01, 0.2, 0.37, 0.5] {
            assert_relative_eq!(logit(1.0 - p), -logit(p), epsilon = 1e-14);
        }
    }

    #[test]
    fn logit_handles_the_ends_of_the_interval() {
        assert_eq!(logit(0.0), f64::NEG_INFINITY);
        assert_eq!(logit(1.0), f64::INFINITY);
        assert!(logit(-0.1).is_nan());
        assert!(logit(1.1).is_nan());
        assert!(logit(f64::NAN).is_nan());
    }

    #[test]
    fn logistic_matches_reference_values() {
        // R: plogis(c(-40, -2, 0.5, 40))
        assert_relative_eq!(logistic(-40.0), 4.248_354_255_291_588_9e-18, max_relative = 1e-14);
        assert_relative_eq!(logistic(-2.0), 0.119_202_922_022_117_55, max_relative = 1e-15);
        assert_relative_eq!(logistic(0.5), 0.622_459_331_201_854_59, max_relative = 1e-15);
        assert_eq!(logistic(40.0), 1.0);
    }

    #[test]
    fn logistic_does_not_overflow() {
        assert_eq!(logistic(800.0), 1.0);
        assert_eq!(logistic(-800.0), 0.0);
        assert_eq!(logistic(f64::INFINITY), 1.0);
        assert_eq!(logistic(f64::NEG_INFINITY), 0.0);
    }

    #[test]
    fn logistic_inverts_logit() {
        for p in [1e-12, 0.001, 0.2, 0.5, 0.8, 0.999] {
            assert_relative_eq!(logistic(logit(p)), p, max_relative = 1e-13);
        }
    }

    #[test]
    fn log1p_exp_matches_reference_values() {
        // R: log1p(exp(c(-40, 0.5, 40)))
        assert_relative_eq!(log1p_exp(-40.0), 4.248_354_255_291_588_9e-18, max_relative = 1e-14);
        assert_relative_eq!(log1p_exp(0.5), 0.974_076_984_180_106_69, max_relative = 1e-15);
        assert_relative_eq!(log1p_exp(40.0), 40.0, max_relative = 1e-15);
        assert_eq!(log1p_exp(800.0), 800.0);
    }

    #[test]
    fn logistic_density_matches_reference_values() {
        // R: dlogis(c(0, 1.5))
        assert_eq!(logistic_density(0.0), 0.25);
        assert_relative_eq!(logistic_density(1.5), 0.149_146_452_070_332_84, max_relative = 1e-14);
    }

    #[test]
    fn grids_evaluate_every_point() {
        assert_eq!(logit_grid(&[0.5, 0.0]).unwrap(), vec![0.0, f64::NEG_INFINITY]);
        assert_eq!(logistic_grid(&[0.0, 800.0]), vec![0.5, 1.0]);
        assert!(matches!(logit_grid(&[0.5, 1.5]), Err(Error::OutOfRange { .. })));
    }

    #[test]
    fn normal_cdf_matches_reference_values() {
        // R: pnorm(c(-1.5, 0.3))
        let values = normal_cdf_grid(&[-1.5, 0.3]);

        assert_relative_eq!(values[0], 0.066_807_201_268_858_071, max_relative = 1e-10);
        assert_relative_eq!(values[1], 0.617_911_422_188_952_68, max_relative = 1e-10);
    }

    #[test]
    fn the_gap_between_normal_and_logistic_is_smallest_near_1_702() {
        // R: max(abs(pnorm(x) - plogis(s * x))) on a grid of step 0.0005.
        assert_relative_eq!(max_cdf_gap(1.702).unwrap(), 0.009_486_3, max_relative = 1e-4);
        assert_relative_eq!(max_cdf_gap(1.6).unwrap(), 0.017_265_6, max_relative = 1e-4);
        assert!(max_cdf_gap(1.702).unwrap() < max_cdf_gap(1.65).unwrap());
        assert!(max_cdf_gap(1.702).unwrap() < max_cdf_gap(1.75).unwrap());
        assert!(max_cdf_gap(0.0).is_err());
    }

    #[test]
    fn the_fit_matches_r_on_a_small_data_set() {
        // R: glm(y ~ x, family = binomial) with x = 1:8, y = c(0, 0, 1, 0, 1, 0, 1, 1)
        let x = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0];
        let y = [0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 1.0];

        let fit = fit(&x, &y).unwrap();

        assert!(fit.converged);
        assert_relative_eq!(fit.line.intercept, -2.673_379_620_893_594, max_relative = 1e-7);
        assert_relative_eq!(fit.line.slope, 0.594_084_360_198_576, max_relative = 1e-7);
        assert_relative_eq!(fit.se_intercept, 2.120_727_954_984_227, max_relative = 1e-5);
        assert_relative_eq!(fit.se_slope, 0.432_241_562_320_855, max_relative = 1e-5);
        assert_relative_eq!(fit.log_likelihood, -4.224_790_537_436_565, max_relative = 1e-10);
    }

    #[test]
    fn the_fit_matches_r_on_the_o_ring_data() {
        // R: glm(distress ~ temperature, family = binomial,
        //        control = glm.control(epsilon = 1e-14, maxit = 50))
        let fit = fit(&TEMPERATURE, &DISTRESS).unwrap();

        assert!(fit.converged);
        assert_relative_eq!(fit.line.intercept, 15.042_901_647_702_413, max_relative = 1e-9);
        assert_relative_eq!(fit.line.slope, -0.232_162_744_218_596_06, max_relative = 1e-9);
        assert_relative_eq!(fit.se_intercept, 7.378_636_384_911_243_5, max_relative = 1e-7);
        assert_relative_eq!(fit.se_slope, 0.108_236_521_649_207_15, max_relative = 1e-7);
        assert_relative_eq!(fit.log_likelihood, -10.157_596_343_933_415, max_relative = 1e-12);
        // R: predict(fit, data.frame(temperature = 31), type = "response")
        assert_relative_eq!(fit.line.probability(31.0), 0.999_608_782_88, max_relative = 1e-9);
    }

    #[test]
    fn the_path_starts_flat_and_ends_at_the_fit() {
        let fit = fit(&TEMPERATURE, &DISTRESS).unwrap();
        let start = fit.path[0];

        assert_eq!(
            start.line,
            Line {
                intercept: 0.0,
                slope: 0.0
            }
        );
        // A flat line at probability 0.5 gives every outcome a likelihood of one half.
        assert_relative_eq!(start.log_likelihood, 23.0 * 0.5_f64.ln(), max_relative = 1e-14);
        assert_eq!(fit.path[fit.iterations()].line, fit.line);
        assert!(fit.iterations() >= 4);
        assert!(
            fit.path
                .windows(2)
                .all(|pair| pair[1].log_likelihood >= pair[0].log_likelihood - 1e-12)
        );
    }

    #[test]
    fn the_fitted_line_maximizes_the_log_likelihood() {
        let fit = fit(&TEMPERATURE, &DISTRESS).unwrap();

        for (shift_intercept, shift_slope) in [(0.01, 0.0), (-0.01, 0.0), (0.0, 0.0002), (0.0, -0.0002)] {
            let nearby = Line {
                intercept: fit.line.intercept + shift_intercept,
                slope: fit.line.slope + shift_slope,
            };
            assert!(log_likelihood(nearby, &TEMPERATURE, &DISTRESS) < fit.log_likelihood);
        }
    }

    #[test]
    fn separated_data_do_not_converge() {
        let x = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0];
        let y = [0.0, 0.0, 0.0, 1.0, 1.0, 1.0];

        let fit = fit(&x, &y).unwrap();

        assert!(!fit.converged);
        assert!(fit.line.slope > 5.0);
    }

    #[test]
    fn unusable_data_are_rejected() {
        assert_eq!(fit(&[1.0, 2.0], &[0.0]), Err(FitError::LengthMismatch { x: 2, y: 1 }));
        assert_eq!(
            fit(&[1.0, 2.0], &[0.0, 0.5]),
            Err(FitError::NotBinary { index: 1, value: 0.5 })
        );
        assert_eq!(fit(&[1.0, 2.0, 3.0], &[1.0, 1.0, 1.0]), Err(FitError::OneOutcome));
        assert_eq!(fit(&[2.0, 2.0], &[0.0, 1.0]), Err(FitError::ConstantPredictor));
        assert!(matches!(
            fit(&[1.0, f64::NAN], &[0.0, 1.0]),
            Err(FitError::Invalid(Error::NotFinite { .. }))
        ));
    }

    fn line() -> Line {
        Line::new(-4.0, 0.8).unwrap()
    }

    #[test]
    fn simulation_is_deterministic_and_chunk_invariant() {
        let whole = simulate(line(), 0.0, 10.0, 0, 1000, 42).unwrap();
        let first = simulate(line(), 0.0, 10.0, 0, 400, 42).unwrap();
        let rest = simulate(line(), 0.0, 10.0, 400, 600, 42).unwrap();

        assert_eq!(whole, simulate(line(), 0.0, 10.0, 0, 1000, 42).unwrap());
        assert_eq!(whole.x, [first.x, rest.x].concat());
        assert_eq!(whole.y, [first.y, rest.y].concat());
        assert_ne!(whole.y, simulate(line(), 0.0, 10.0, 0, 1000, 43).unwrap().y);
    }

    #[test]
    fn outcomes_are_one_exactly_when_the_latent_value_is_positive() {
        let sample = simulate(line(), 0.0, 10.0, 0, 2000, 7).unwrap();

        assert!(sample.x.iter().all(|&x| (0.0..10.0).contains(&x)));
        assert!(
            sample
                .latent
                .iter()
                .zip(&sample.y)
                .all(|(&latent, &y)| y == f64::from(u8::from(latent > 0.0)))
        );
    }

    #[test]
    fn a_new_line_keeps_x_and_the_noise() {
        let before = simulate(line(), 0.0, 10.0, 0, 500, 42).unwrap();
        let after = simulate(Line::new(1.0, -0.3).unwrap(), 0.0, 10.0, 0, 500, 42).unwrap();
        let noise = |sample: &Sample, line: Line| -> Vec<f64> {
            sample
                .x
                .iter()
                .zip(&sample.latent)
                .map(|(&x, &latent)| latent - line.log_odds(x))
                .collect()
        };

        assert_eq!(before.x, after.x);
        for (a, b) in noise(&before, line())
            .iter()
            .zip(noise(&after, Line::new(1.0, -0.3).unwrap()))
        {
            assert_relative_eq!(*a, b, epsilon = 1e-12);
        }
    }

    #[test]
    fn the_share_of_ones_matches_the_logistic_function() {
        // A flat line makes every observation a 1 with the same probability.
        let flat = Line::new(logit(0.3), 0.0).unwrap();
        let sample = simulate(flat, 0.0, 1.0, 0, 200_000, 11).unwrap();
        let share = sample.y.iter().sum::<f64>() / 200_000.0;

        // Three standard errors of a proportion: 3 · sqrt(0.3 · 0.7 / 200,000).
        assert!((share - 0.3).abs() < 0.0031);
    }

    #[test]
    fn the_fit_recovers_the_line_from_a_large_sample() {
        let sample = simulate(line(), 0.0, 10.0, 0, 100_000, 3).unwrap();
        let fit = fit(&sample.x, &sample.y).unwrap();

        assert!(fit.converged);
        assert!((fit.line.intercept + 4.0).abs() < 4.0 * fit.se_intercept);
        assert!((fit.line.slope - 0.8).abs() < 4.0 * fit.se_slope);
        assert!(fit.se_slope < 0.02);
    }

    #[test]
    fn invalid_simulations_are_rejected() {
        assert!(simulate(line(), 5.0, 5.0, 0, 10, 1).is_err());
        assert!(simulate(line(), 0.0, f64::NAN, 0, 10, 1).is_err());
        assert!(simulate(line(), 0.0, 1.0, 0, 1_000_001, 1).is_err());
        assert!(Line::new(f64::INFINITY, 0.0).is_err());
    }
}
