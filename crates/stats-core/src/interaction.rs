//! Regression with a product term: `E[Y | X, Z] = β₀ + β₁X + β₂Z + β₃XZ`.
//!
//! The slope of X is `β₁ + β₃Z`, so it depends on Z. This module fits the
//! model by least squares, reports that slope at any Z with its confidence
//! interval, finds where the interval excludes zero (the Johnson–Neyman
//! region), and simulates repeated samples from a known model.
//!
//! The logistic half computes exact probabilities from given coefficients on
//! the log-odds scale. It fits nothing.
//!
//! Coefficients are always in the order `[β₀, β₁, β₂, β₃]`: intercept, X, Z, XZ.

use statrs::distribution::{ContinuousCDF, Normal, StudentsT};

use crate::rng::DrawRng;
use crate::{finite, positive};

pub const MAX_ROWS: usize = 100_000;
pub const MAX_FITS_PER_CALL: u32 = 100_000;

// A column whose remaining length falls below this share of its full length
// is a combination of the columns before it.
const RANK_TOLERANCE: f64 = 1e-10;

#[derive(Debug, Clone, PartialEq, thiserror::Error)]
pub enum Error {
    #[error(transparent)]
    Invalid(#[from] crate::Error),
    #[error("{name} has {got} values, expected {expected}")]
    Length {
        name: &'static str,
        expected: usize,
        got: usize,
    },
    #[error("{rows} rows cannot estimate {columns} coefficients")]
    TooFewRows { rows: usize, columns: usize },
    #[error("the predictors are collinear, so the coefficients are not determined")]
    Collinear,
}

pub type Result<T> = std::result::Result<T, Error>;

/// A least-squares fit.
#[derive(Debug, Clone, PartialEq)]
pub struct Fit {
    pub coefficients: Vec<f64>,
    /// The coefficients' covariance matrix, row by row.
    pub covariance: Vec<f64>,
    /// The residual standard deviation, with `rows − columns` degrees of freedom.
    pub sigma: f64,
    pub df: usize,
}

impl Fit {
    pub fn variance(&self, i: usize, j: usize) -> f64 {
        self.covariance[i * self.coefficients.len() + j]
    }

    pub fn standard_error(&self, i: usize) -> f64 {
        self.variance(i, i).sqrt()
    }
}

/// Least squares of `y` on `columns` by Householder QR.
///
/// QR works on the columns themselves. Solving the normal equations instead
/// would square the condition number, which a product column such as
/// age × sex makes large.
pub fn least_squares(columns: &[&[f64]], y: &[f64]) -> Result<Fit> {
    let (n, p) = (y.len(), columns.len());
    if n <= p {
        return Err(Error::TooFewRows { rows: n, columns: p });
    }
    for column in columns {
        check_length("a predictor", column, n)?;
        check_finite("a predictor", column)?;
    }
    check_finite("y", y)?;

    let mut a: Vec<Vec<f64>> = columns.iter().map(|column| column.to_vec()).collect();
    let mut rhs = y.to_vec();
    let scale = a.iter().map(|column| norm(column)).fold(0.0, f64::max);

    // Each step reflects column j so that it is zero below the diagonal, and
    // applies the same reflection to the later columns and to y.
    for j in 0..p {
        let length = norm(&a[j][j..]);
        if length <= RANK_TOLERANCE * scale {
            return Err(Error::Collinear);
        }
        let alpha = if a[j][j] > 0.0 { -length } else { length };
        let mut v = a[j][j..].to_vec();
        v[0] -= alpha;
        let v_squared: f64 = v.iter().map(|value| value * value).sum();

        a[j][j] = alpha;
        a[j][j + 1..].fill(0.0);
        for column in a.iter_mut().skip(j + 1) {
            reflect(&v, v_squared, &mut column[j..]);
        }
        reflect(&v, v_squared, &mut rhs[j..]);
    }

    // `a` now holds R above the diagonal: R[i][j] is a[j][i].
    let mut coefficients = vec![0.0; p];
    for i in (0..p).rev() {
        let known: f64 = (i + 1..p).map(|j| a[j][i] * coefficients[j]).sum();
        coefficients[i] = (rhs[i] - known) / a[i][i];
    }

    let df = n - p;
    let rss: f64 = rhs[p..].iter().map(|value| value * value).sum();
    let variance = rss / df as f64;
    let inverse = invert_upper(&a, p);

    // (XᵀX)⁻¹ = R⁻¹R⁻ᵀ.
    let mut covariance = vec![0.0; p * p];
    for i in 0..p {
        for j in 0..p {
            let dot: f64 = (i.max(j)..p).map(|k| inverse[i][k] * inverse[j][k]).sum();
            covariance[i * p + j] = variance * dot;
        }
    }

    Ok(Fit {
        coefficients,
        covariance,
        sigma: variance.sqrt(),
        df,
    })
}

/// The model with the product term: `y` on 1, X, Z, and XZ.
pub fn fit(x: &[f64], z: &[f64], y: &[f64]) -> Result<Fit> {
    check_length("z", z, x.len())?;
    check_length("y", y, x.len())?;
    let ones = vec![1.0; x.len()];
    let product = product(x, z);

    least_squares(&[&ones, x, z, &product], y)
}

/// The model without the product term: `y` on 1, X, and Z.
pub fn fit_additive(x: &[f64], z: &[f64], y: &[f64]) -> Result<Fit> {
    check_length("z", z, x.len())?;
    check_length("y", y, x.len())?;
    let ones = vec![1.0; x.len()];

    least_squares(&[&ones, x, z], y)
}

/// The best-fitting `[β₀, β₁, β₂]` when β₃ is held at `b3`, then `b3`, then
/// the residual standard deviation. At `b3 = 0` the coefficients are the
/// additive fit's, and at the least-squares β₃ they are the full fit's.
///
/// The residual SD always counts four coefficients, held or not, so it is
/// comparable across values of `b3` and equals the full fit's at its β₃.
pub fn fit_given_product(x: &[f64], z: &[f64], y: &[f64], b3: f64) -> Result<Vec<f64>> {
    finite("b3", b3)?;
    check_length("z", z, x.len())?;
    check_length("y", y, x.len())?;
    if y.len() <= 4 {
        return Err(Error::TooFewRows {
            rows: y.len(),
            columns: 4,
        });
    }
    let remainder: Vec<f64> = y
        .iter()
        .zip(product(x, z))
        .map(|(y, product)| y - b3 * product)
        .collect();
    let rest = fit_additive(x, z, &remainder)?;
    let rss = rest.sigma.powi(2) * rest.df as f64;

    let mut values = rest.coefficients;
    values.push(b3);
    values.push((rss / (y.len() - 4) as f64).sqrt());

    Ok(values)
}

/// The slope of X at one value of Z, with its confidence interval.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SimpleSlope {
    pub slope: f64,
    pub se: f64,
    pub lower: f64,
    pub upper: f64,
}

/// The slope of X, `β₁ + β₃z`, at each `z`. Its variance is
/// `Var(β₁) + 2z·Cov(β₁, β₃) + z²·Var(β₃)`.
pub fn simple_slopes(fit: &Fit, zs: &[f64], level: f64) -> Result<Vec<SimpleSlope>> {
    let t = critical_value(fit, level)?;
    let [b1, b3, v11, v13, v33] = slope_terms(fit);

    Ok(zs
        .iter()
        .map(|&z| {
            let slope = b1 + b3 * z;
            let se = (v11 + 2.0 * z * v13 + z * z * v33).max(0.0).sqrt();

            SimpleSlope {
                slope,
                se,
                lower: slope - t * se,
                upper: slope + t * se,
            }
        })
        .collect())
}

/// The Johnson–Neyman region: the intervals of Z on which the confidence
/// interval of X's slope excludes zero. An end may be infinite.
///
/// The interval excludes zero where `(β₁ + β₃z)² > t²·Var(β₁ + β₃z)`. Both
/// sides are quadratics in z, so the boundaries are the roots of
/// `a·z² + b·z + c = 0`.
pub fn johnson_neyman(fit: &Fit, level: f64) -> Result<Vec<(f64, f64)>> {
    let t2 = critical_value(fit, level)?.powi(2);
    let [b1, b3, v11, v13, v33] = slope_terms(fit);
    let a = b3 * b3 - t2 * v33;
    let b = 2.0 * (b1 * b3 - t2 * v13);
    let c = b1 * b1 - t2 * v11;
    let everywhere = vec![(f64::NEG_INFINITY, f64::INFINITY)];

    if a == 0.0 {
        return Ok(match b {
            b if b > 0.0 => vec![(-c / b, f64::INFINITY)],
            b if b < 0.0 => vec![(f64::NEG_INFINITY, -c / b)],
            _ if c > 0.0 => everywhere,
            _ => vec![],
        });
    }

    let discriminant = b * b - 4.0 * a * c;
    if discriminant <= 0.0 {
        return Ok(if a > 0.0 { everywhere } else { vec![] });
    }

    // The stable form of the quadratic formula: it never subtracts two nearly equal numbers.
    let q = -0.5 * (b + b.signum() * discriminant.sqrt());
    let (first, second) = (q / a, if q == 0.0 { 0.0 } else { c / q });
    let (low, high) = (first.min(second), first.max(second));

    Ok(if a > 0.0 {
        vec![(f64::NEG_INFINITY, low), (high, f64::INFINITY)]
    } else {
        vec![(low, high)]
    })
}

/// `n` distinct row numbers below `total`, in random order.
pub fn sample_rows(total: u32, n: u32, draw_index: u32, seed: u32) -> Result<Vec<u32>> {
    check_count("n", n as usize, 1, total as usize)?;
    let mut rng = DrawRng::new(seed, draw_index);
    let mut rows: Vec<u32> = (0..total).collect();

    // A partial Fisher–Yates shuffle: only the first n places are settled.
    for i in 0..n as usize {
        let j = i + pick(&mut rng, rows.len() - i);
        rows.swap(i, j);
    }
    rows.truncate(n as usize);

    Ok(rows)
}

/// A known model to simulate from: its four coefficients and the SD of its normal errors.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Model {
    pub beta: [f64; 4],
    pub sigma: f64,
}

impl Model {
    pub fn new(beta: &[f64], sigma: f64) -> Result<Self> {
        let beta: [f64; 4] = beta.try_into().map_err(|_| Error::Length {
            name: "beta",
            expected: 4,
            got: beta.len(),
        })?;
        for value in beta {
            finite("beta", value)?;
        }

        Ok(Model {
            beta,
            sigma: positive("sigma", sigma)?,
        })
    }

    pub fn mean(&self, x: f64, z: f64) -> f64 {
        let [b0, b1, b2, b3] = self.beta;

        b0 + b1 * x + b2 * z + b3 * x * z
    }
}

/// One simulated sample of `n` rows, as `[x₁, z₁, y₁, x₂, z₂, y₂, …]`.
///
/// Each row takes its `(x, z)` from a random row of the data, with
/// replacement, and its `y` from the model with a normal error. A row uses two
/// uniforms in order, so the sample of `n + 1` extends the sample of `n`.
pub fn simulate_sample(x: &[f64], z: &[f64], model: &Model, n: u32, draw_index: u32, seed: u32) -> Result<Vec<f64>> {
    check_design(x, z, n)?;
    let mut rows = Vec::with_capacity(3 * n as usize);
    each_row(x, z, model, n, draw_index, seed, |x, z, y| rows.extend([x, z, y]));

    Ok(rows)
}

/// Values per fit in [`simulate_fits`]: `β̂₀, β̂₁, β̂₂, β̂₃`, then `Var(β̂₁)`,
/// `Cov(β̂₁, β̂₃)`, and `Var(β̂₃)`.
pub const FIT_VALUES: usize = 7;

/// Fits the model to samples `start .. start + count`, each simulated as in
/// [`simulate_sample`]. Returns [`FIT_VALUES`] numbers per sample. A sample
/// whose predictors are collinear (every row the same X, say) gives NaNs.
pub fn simulate_fits(
    x: &[f64],
    z: &[f64],
    model: &Model,
    n: u32,
    start: u32,
    count: u32,
    seed: u32,
) -> Result<Vec<f64>> {
    check_design(x, z, n)?;
    check_count("count", count as usize, 0, MAX_FITS_PER_CALL as usize)?;
    let size = n as usize;
    let (mut xs, mut zs, mut ys) = (
        Vec::with_capacity(size),
        Vec::with_capacity(size),
        Vec::with_capacity(size),
    );
    let mut values = Vec::with_capacity(FIT_VALUES * count as usize);

    for index in 0..count {
        xs.clear();
        zs.clear();
        ys.clear();
        each_row(x, z, model, n, start.wrapping_add(index), seed, |x, z, y| {
            xs.push(x);
            zs.push(z);
            ys.push(y);
        });

        match fit(&xs, &zs, &ys) {
            Ok(fit) => {
                values.extend(&fit.coefficients);
                values.extend(&slope_terms(&fit)[2..]);
            }
            Err(_) => values.extend([f64::NAN; FIT_VALUES]),
        }
    }

    Ok(values)
}

/// A logistic model: `log-odds = γ₀ + γ₁X + γ₂Z + γ₃XZ`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Logistic {
    pub gamma: [f64; 4],
}

impl Logistic {
    pub fn new(gamma: &[f64]) -> Result<Self> {
        let gamma: [f64; 4] = gamma.try_into().map_err(|_| Error::Length {
            name: "gamma",
            expected: 4,
            got: gamma.len(),
        })?;
        for value in gamma {
            finite("gamma", value)?;
        }

        Ok(Logistic { gamma })
    }

    pub fn log_odds(&self, x: f64, z: f64) -> f64 {
        let [g0, g1, g2, g3] = self.gamma;

        g0 + g1 * x + g2 * z + g3 * x * z
    }

    pub fn probability(&self, x: f64, z: f64) -> f64 {
        1.0 / (1.0 + (-self.log_odds(x, z)).exp())
    }

    /// The difference in probability between X = 1 and X = 0 at `z`.
    pub fn difference(&self, z: f64) -> f64 {
        self.probability(1.0, z) - self.probability(0.0, z)
    }

    /// The slope of the probability along Z at `(x, z)`: `(γ₂ + γ₃x)·p(1 − p)`.
    pub fn slope_of_z(&self, x: f64, z: f64) -> f64 {
        let p = self.probability(x, z);

        (self.gamma[2] + self.gamma[3] * x) * p * (1.0 - p)
    }

    /// How fast [`difference`](Self::difference) changes with Z: the
    /// interaction on the probability scale. It can be nonzero when γ₃ is
    /// zero, and it can have the opposite sign to γ₃.
    pub fn difference_slope(&self, z: f64) -> f64 {
        self.slope_of_z(1.0, z) - self.slope_of_z(0.0, z)
    }

    /// Average marginal effects over the `zs` given: the mean difference in
    /// probability between X = 1 and X = 0, then the mean slope of the
    /// probability along Z at X = 0 and at X = 1.
    pub fn average_marginal_effects(&self, zs: &[f64]) -> [f64; 3] {
        let mean = |value: &dyn Fn(f64) -> f64| zs.iter().map(|&z| value(z)).sum::<f64>() / zs.len() as f64;

        [
            mean(&|z| self.difference(z)),
            mean(&|z| self.slope_of_z(0.0, z)),
            mean(&|z| self.slope_of_z(1.0, z)),
        ]
    }
}

fn each_row(
    x: &[f64],
    z: &[f64],
    model: &Model,
    n: u32,
    draw_index: u32,
    seed: u32,
    mut visit: impl FnMut(f64, f64, f64),
) {
    let mut rng = DrawRng::new(seed, draw_index);
    let normal = Normal::standard();

    for _ in 0..n {
        let row = pick(&mut rng, x.len());
        let error = model.sigma * normal.inverse_cdf(rng.uniform());
        visit(x[row], z[row], model.mean(x[row], z[row]) + error);
    }
}

// A whole number below `below`, each equally likely.
fn pick(rng: &mut DrawRng, below: usize) -> usize {
    ((rng.uniform() * below as f64) as usize).min(below - 1)
}

// β₁, β₃, Var(β₁), Cov(β₁, β₃), Var(β₃): everything the slope of X depends on.
fn slope_terms(fit: &Fit) -> [f64; 5] {
    [
        fit.coefficients[1],
        fit.coefficients[3],
        fit.variance(1, 1),
        fit.variance(1, 3),
        fit.variance(3, 3),
    ]
}

fn critical_value(fit: &Fit, level: f64) -> Result<f64> {
    if fit.coefficients.len() != 4 {
        return Err(Error::Length {
            name: "the fit's coefficients",
            expected: 4,
            got: fit.coefficients.len(),
        });
    }

    critical_t(fit.df as f64, level)
}

/// The t value that puts `level` of a t distribution with `df` degrees of
/// freedom within ±t: 1.96 for a 95% interval when `df` is large.
pub fn critical_t(df: f64, level: f64) -> Result<f64> {
    positive("df", df)?;
    if !(level > 0.0 && level < 1.0) {
        return Err(crate::Error::OutOfRange {
            name: "level",
            value: level,
            min: 0.0,
            max: 1.0,
        }
        .into());
    }
    let t = StudentsT::new(0.0, 1.0, df).expect("df is positive");

    Ok(t.inverse_cdf(0.5 + level / 2.0))
}

fn check_design(x: &[f64], z: &[f64], n: u32) -> Result<()> {
    check_count("the data's rows", x.len(), 1, MAX_ROWS)?;
    check_length("z", z, x.len())?;
    check_finite("x", x)?;
    check_finite("z", z)?;

    check_count("n", n as usize, 1, MAX_ROWS)
}

fn check_length(name: &'static str, values: &[f64], expected: usize) -> Result<()> {
    if values.len() == expected {
        Ok(())
    } else {
        Err(Error::Length {
            name,
            expected,
            got: values.len(),
        })
    }
}

fn check_finite(name: &'static str, values: &[f64]) -> Result<()> {
    for &value in values {
        finite(name, value)?;
    }

    Ok(())
}

fn check_count(name: &'static str, value: usize, min: usize, max: usize) -> Result<()> {
    if (min..=max).contains(&value) {
        Ok(())
    } else {
        Err(crate::Error::OutOfRange {
            name,
            value: value as f64,
            min: min as f64,
            max: max as f64,
        }
        .into())
    }
}

fn product(x: &[f64], z: &[f64]) -> Vec<f64> {
    x.iter().zip(z).map(|(x, z)| x * z).collect()
}

fn norm(values: &[f64]) -> f64 {
    values.iter().map(|value| value * value).sum::<f64>().sqrt()
}

// Applies the Householder reflection I − 2vvᵀ/vᵀv to `values`.
fn reflect(v: &[f64], v_squared: f64, values: &mut [f64]) {
    let dot: f64 = v.iter().zip(values.iter()).map(|(v, value)| v * value).sum();
    let factor = 2.0 * dot / v_squared;
    for (value, v) in values.iter_mut().zip(v) {
        *value -= factor * v;
    }
}

// The inverse of the upper-triangular R stored in `a` (R[i][j] is a[j][i]), as rows.
fn invert_upper(a: &[Vec<f64>], p: usize) -> Vec<Vec<f64>> {
    let mut inverse = vec![vec![0.0; p]; p];
    for j in 0..p {
        inverse[j][j] = 1.0 / a[j][j];
        for i in (0..j).rev() {
            let known: f64 = (i + 1..=j).map(|k| a[k][i] * inverse[k][j]).sum();
            inverse[i][j] = -known / a[i][i];
        }
    }

    inverse
}

#[cfg(test)]
mod tests {
    use approx::assert_relative_eq;

    use super::*;

    // Twelve rows with a binary X and a Z between 21 and 78.
    const X: [f64; 12] = [0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0];
    const Z: [f64; 12] = [23.0, 31.0, 38.0, 44.0, 52.0, 57.0, 61.0, 66.0, 70.0, 74.0, 21.0, 78.0];
    const Y: [f64; 12] = [
        118.0, 104.3, 121.7, 112.0, 127.3, 119.7, 124.0, 131.3, 133.7, 136.0, 112.3, 141.7,
    ];

    fn reference() -> Fit {
        fit(&X, &Z, &Y).unwrap()
    }

    #[test]
    fn the_fit_matches_r() {
        // R: m <- lm(y ~ x * z); coef(m); vcov(m); sigma(m)
        let fit = reference();
        let coefficients = [
            107.885_617_167_663_3,
            -30.101_986_697_647_1,
            0.338_438_856_581_2,
            0.456_698_906_789_9,
        ];
        let covariance = [
            [
                8.814_453_028_731_9,
                -8.814_453_028_731_9,
                -0.170_014_560_929_758,
                0.170_014_560_929_758,
            ],
            [
                -8.814_453_028_731_9,
                26.319_370_660_693_9,
                0.170_014_560_929_758,
                -0.447_719_264_546_235,
            ],
            [
                -0.170_014_560_929_758,
                0.170_014_560_929_758,
                0.003_849_386_285_202,
                -0.003_849_386_285_202,
            ],
            [
                0.170_014_560_929_758,
                -0.447_719_264_546_235,
                -0.003_849_386_285_202,
                0.008_610_038_347_199,
            ],
        ];

        for (got, expected) in fit.coefficients.iter().zip(coefficients) {
            assert_relative_eq!(*got, expected, max_relative = 1e-9);
        }
        for (i, row) in covariance.iter().enumerate() {
            for (j, expected) in row.iter().enumerate() {
                assert_relative_eq!(fit.variance(i, j), *expected, max_relative = 1e-8);
            }
        }
        assert_relative_eq!(fit.sigma, 2.798_724_624_897, max_relative = 1e-9);
        assert_eq!(fit.df, 8);
    }

    #[test]
    fn an_exact_model_is_recovered() {
        let model = Model::new(&[3.0, -2.0, 0.5, 0.25], 1.0).unwrap();
        let y: Vec<f64> = X.iter().zip(Z).map(|(&x, z)| model.mean(x, z)).collect();
        let fit = fit(&X, &Z, &y).unwrap();

        for (got, expected) in fit.coefficients.iter().zip(model.beta) {
            assert_relative_eq!(*got, expected, epsilon = 1e-10);
        }
        assert!(fit.sigma < 1e-10);
    }

    #[test]
    fn a_far_off_predictor_keeps_its_precision() {
        // The intercept and a column near 1e6 are almost collinear. The normal
        // equations would lose about 12 of 16 digits here.
        let x: Vec<f64> = (0..50).map(|i| 1e6 + f64::from(i)).collect();
        let y: Vec<f64> = x.iter().map(|x| 4.0 + 0.5 * (x - 1e6)).collect();
        let ones = vec![1.0; x.len()];
        let fit = least_squares(&[&ones, &x], &y).unwrap();

        assert_relative_eq!(fit.coefficients[1], 0.5, max_relative = 1e-8);
        assert_relative_eq!(fit.coefficients[0], 4.0 - 0.5e6, max_relative = 1e-8);
    }

    #[test]
    fn collinear_predictors_are_rejected() {
        let twice: Vec<f64> = Z.iter().map(|z| 2.0 * z).collect();
        let ones = [1.0; 12];

        assert_eq!(least_squares(&[&ones, &Z, &twice], &Y), Err(Error::Collinear));
        assert_eq!(fit(&[1.0; 12], &Z, &Y), Err(Error::Collinear));
    }

    #[test]
    fn bad_shapes_are_rejected() {
        assert!(matches!(
            fit(&X[..4], &Z[..4], &Y[..4]),
            Err(Error::TooFewRows { rows: 4, columns: 4 })
        ));
        assert!(matches!(fit(&X, &Z[..5], &Y), Err(Error::Length { .. })));
        assert!(matches!(fit(&X, &Z, &[f64::NAN; 12]), Err(Error::Invalid(_))));
    }

    #[test]
    fn the_additive_fit_matches_r() {
        // R: coef(lm(y ~ x + z)); sigma(lm(y ~ x + z))
        let fit = fit_additive(&X, &Z, &Y).unwrap();

        assert_relative_eq!(fit.coefficients[0], 98.867_601_105_022_4, max_relative = 1e-9);
        assert_relative_eq!(fit.coefficients[1], -6.353_788_324_804_1, max_relative = 1e-9);
        assert_relative_eq!(fit.coefficients[2], 0.542_620_352_339_1, max_relative = 1e-9);
        assert_relative_eq!(fit.sigma, 5.295_805_444_307, max_relative = 1e-9);
    }

    #[test]
    fn holding_the_product_term_spans_the_additive_and_full_fits() {
        let full = reference();
        let additive = fit_additive(&X, &Z, &Y).unwrap();

        let at_zero = fit_given_product(&X, &Z, &Y, 0.0).unwrap();
        assert_relative_eq!(at_zero[0], additive.coefficients[0], max_relative = 1e-12);
        assert_relative_eq!(at_zero[3], 0.0);

        let at_estimate = fit_given_product(&X, &Z, &Y, full.coefficients[3]).unwrap();
        for (got, expected) in at_estimate.iter().zip(&full.coefficients) {
            assert_relative_eq!(*got, *expected, max_relative = 1e-9);
        }

        // The residual SD is smallest at the least-squares β₃.
        let sigma = |b3: f64| fit_given_product(&X, &Z, &Y, b3).unwrap()[4];
        assert_relative_eq!(sigma(full.coefficients[3]), full.sigma, max_relative = 1e-9);
        assert!(sigma(full.coefficients[3]) < sigma(full.coefficients[3] + 0.05));
        assert!(sigma(full.coefficients[3]) < sigma(full.coefficients[3] - 0.05));
    }

    #[test]
    fn centering_z_changes_the_first_slope_and_no_prediction() {
        let raw = reference();
        let centered: Vec<f64> = Z.iter().map(|z| z - 50.0).collect();
        let shifted = fit(&X, &centered, &Y).unwrap();

        // β₁ becomes the slope of X at Z = 50, and β₃ is unchanged.
        assert_relative_eq!(
            shifted.coefficients[1],
            raw.coefficients[1] + 50.0 * raw.coefficients[3],
            max_relative = 1e-9
        );
        assert_relative_eq!(shifted.coefficients[3], raw.coefficients[3], max_relative = 1e-9);
        assert_relative_eq!(shifted.sigma, raw.sigma, max_relative = 1e-9);

        let at_fifty = simple_slopes(&raw, &[50.0], 0.95).unwrap()[0];
        assert_relative_eq!(shifted.standard_error(1), at_fifty.se, max_relative = 1e-8);
    }

    #[test]
    fn simple_slopes_match_r() {
        // R: b <- coef(m); V <- vcov(m); z <- c(0, 40, 75)
        //    est <- b[2] + b[4] * z; se <- sqrt(V[2,2] + 2 * z * V[2,4] + z^2 * V[4,4])
        //    est + qt(.975, 8) * se
        let slopes = simple_slopes(&reference(), &[0.0, 40.0, 75.0], 0.95).unwrap();
        let expected = [
            (-30.101_986_697_647, 5.130_240_799_484, -18.271_630_199_443),
            (-11.834_030_426_049, 2.068_306_276_283, -7.064_507_600_071),
            (4.150_431_311_599, 2.755_530_199_753, 10.504_695_346_909),
        ];

        for (got, (slope, se, upper)) in slopes.iter().zip(expected) {
            assert_relative_eq!(got.slope, slope, max_relative = 1e-9);
            assert_relative_eq!(got.se, se, max_relative = 1e-8);
            assert_relative_eq!(got.upper, upper, max_relative = 1e-8);
            assert_relative_eq!(got.lower, 2.0 * slope - upper, max_relative = 1e-8);
        }
    }

    #[test]
    fn the_johnson_neyman_boundaries_are_where_an_interval_limit_is_zero() {
        let fit = reference();
        let region = johnson_neyman(&fit, 0.95).unwrap();

        // β₃ is clearly nonzero here, so the slope is distinguishable from
        // zero everywhere except between two boundaries.
        assert_eq!(region.len(), 2);
        let (low, high) = (region[0].1, region[1].0);
        assert_eq!(region[0].0, f64::NEG_INFINITY);
        assert_eq!(region[1].1, f64::INFINITY);
        // R: the roots of the quadratic, from polyroot().
        assert_relative_eq!(low, 56.825_335_024_52, max_relative = 1e-8);
        assert_relative_eq!(high, 82.824_768_191_85, max_relative = 1e-8);

        let at = simple_slopes(&fit, &[low, high], 0.95).unwrap();
        assert_relative_eq!(at[0].upper, 0.0, epsilon = 1e-8);
        assert_relative_eq!(at[1].lower, 0.0, epsilon = 1e-8);

        let inside = simple_slopes(&fit, &[(low + high) / 2.0], 0.95).unwrap()[0];
        assert!(inside.lower < 0.0 && inside.upper > 0.0);
    }

    #[test]
    fn a_weak_product_term_gives_one_bounded_region_or_none() {
        // With β₃ near zero and β₁ clear, the slope is distinguishable from
        // zero only near the middle of the data.
        let y: Vec<f64> = X
            .iter()
            .zip(Z)
            .zip(Y)
            .map(|((x, z), y)| y - 0.357 * x * z + 12.0 * x)
            .collect();
        let fit = fit(&X, &Z, &y).unwrap();
        let region = johnson_neyman(&fit, 0.95).unwrap();

        assert_eq!(region.len(), 1);
        assert!(region[0].0.is_finite() && region[0].1.is_finite());
        let middle = simple_slopes(&fit, &[(region[0].0 + region[0].1) / 2.0], 0.95).unwrap()[0];
        assert!(middle.lower > 0.0 || middle.upper < 0.0);

        // With nothing but noise around a flat mean, no interval excludes zero.
        let flat = [1.0, -1.0, -1.0, 1.0, 0.5, -0.5, -1.0, 1.0, 1.0, -1.0, 0.5, -0.5];
        let fit = super::fit(&X, &Z, &flat).unwrap();
        assert!(johnson_neyman(&fit, 0.95).unwrap().is_empty());
    }

    #[test]
    fn critical_values_match_r() {
        // R: qt(.975, c(8, 496)); qt(.95, 30)
        assert_relative_eq!(critical_t(8.0, 0.95).unwrap(), 2.306_004_135_204, max_relative = 1e-8);
        assert_relative_eq!(critical_t(496.0, 0.95).unwrap(), 1.964_758_283_237, max_relative = 1e-8);
        assert_relative_eq!(critical_t(30.0, 0.90).unwrap(), 1.697_260_886_594, max_relative = 1e-8);
        assert!(critical_t(0.0, 0.95).is_err());
    }

    #[test]
    fn the_level_must_be_a_proportion() {
        assert!(simple_slopes(&reference(), &[1.0], 1.0).is_err());
        assert!(johnson_neyman(&reference(), 0.0).is_err());
    }

    #[test]
    fn sampled_rows_are_distinct_and_repeatable() {
        let rows = sample_rows(500, 120, 3, 42).unwrap();
        let mut sorted = rows.clone();
        sorted.sort_unstable();
        sorted.dedup();

        assert_eq!(sorted.len(), 120);
        assert!(rows.iter().all(|&row| row < 500));
        assert_eq!(rows, sample_rows(500, 120, 3, 42).unwrap());
        assert_ne!(rows, sample_rows(500, 120, 4, 42).unwrap());
        assert_eq!(sample_rows(10, 10, 0, 1).unwrap().len(), 10);
        assert!(sample_rows(10, 11, 0, 1).is_err());
    }

    fn design() -> (Vec<f64>, Vec<f64>) {
        let x = (0..400).map(|i| f64::from(i % 2)).collect();
        let z = (0..400).map(|i| 20.0 + f64::from(i * 7 % 60)).collect();

        (x, z)
    }

    #[test]
    fn a_simulated_sample_is_repeatable_and_nested() {
        let (x, z) = design();
        let model = Model::new(&[110.0, -18.0, 0.25, 0.26], 16.0).unwrap();
        let sample = simulate_sample(&x, &z, &model, 50, 9, 42).unwrap();

        assert_eq!(sample.len(), 150);
        assert_eq!(sample, simulate_sample(&x, &z, &model, 50, 9, 42).unwrap());
        assert_eq!(sample[..90], simulate_sample(&x, &z, &model, 30, 9, 42).unwrap()[..]);
        assert_ne!(sample, simulate_sample(&x, &z, &model, 50, 10, 42).unwrap());
    }

    #[test]
    fn simulated_fits_do_not_depend_on_the_chunk_size() {
        let (x, z) = design();
        let model = Model::new(&[110.0, -18.0, 0.25, 0.26], 16.0).unwrap();
        let whole = simulate_fits(&x, &z, &model, 80, 0, 60, 42).unwrap();
        let mut parts = simulate_fits(&x, &z, &model, 80, 0, 25, 42).unwrap();
        parts.extend(simulate_fits(&x, &z, &model, 80, 25, 35, 42).unwrap());

        assert_eq!(whole.len(), 60 * FIT_VALUES);
        assert_eq!(whole, parts);

        // Fit 12 is the fit of sample 12.
        let rows = simulate_sample(&x, &z, &model, 80, 12, 42).unwrap();
        let column = |offset: usize| -> Vec<f64> { rows.iter().skip(offset).step_by(3).copied().collect() };
        let direct = fit(&column(0), &column(1), &column(2)).unwrap();
        assert_relative_eq!(whole[12 * FIT_VALUES + 3], direct.coefficients[3]);
        assert_relative_eq!(whole[12 * FIT_VALUES + 6], direct.variance(3, 3));
    }

    #[test]
    fn simulated_estimates_center_on_the_model_with_the_reported_spread() {
        let (x, z) = design();
        let model = Model::new(&[110.0, -18.0, 0.25, 0.26], 16.0).unwrap();
        let fits = simulate_fits(&x, &z, &model, 200, 0, 4000, 7).unwrap();
        let b3: Vec<f64> = fits.chunks(FIT_VALUES).map(|fit| fit[3]).collect();
        let mean = b3.iter().sum::<f64>() / b3.len() as f64;
        let sd = (b3.iter().map(|b| (b - mean).powi(2)).sum::<f64>() / (b3.len() - 1) as f64).sqrt();
        let reported = (fits.chunks(FIT_VALUES).map(|fit| fit[6]).sum::<f64>() / b3.len() as f64).sqrt();

        // The SD of β̂₃ is about 0.131, so its mean over 4,000 fits has a standard error of 0.002.
        assert_relative_eq!(mean, 0.26, epsilon = 0.008);
        assert_relative_eq!(sd, reported, max_relative = 0.05);
    }

    #[test]
    fn a_sample_with_one_group_gives_nans() {
        let model = Model::new(&[0.0, 1.0, 1.0, 1.0], 1.0).unwrap();
        let fits = simulate_fits(&[1.0; 30], &Z.repeat(3)[..30], &model, 10, 0, 2, 1).unwrap();

        assert!(fits.iter().all(|value| value.is_nan()));
    }

    #[test]
    fn simulation_inputs_are_validated() {
        let (x, z) = design();
        let model = Model::new(&[0.0, 1.0, 1.0, 1.0], 1.0).unwrap();

        assert!(Model::new(&[0.0, 1.0, 1.0], 1.0).is_err());
        assert!(Model::new(&[0.0, 1.0, 1.0, 1.0], 0.0).is_err());
        assert!(simulate_sample(&x, &z, &model, 0, 0, 1).is_err());
        assert!(simulate_fits(&x, &z[..10], &model, 50, 0, 10, 1).is_err());
        assert!(simulate_fits(&x, &z, &model, 50, 0, MAX_FITS_PER_CALL + 1, 1).is_err());
    }

    #[test]
    fn logistic_probabilities_match_r() {
        // R: plogis(-0.95 - 0.6 * x + 0.033 * z + 0.04 * x * z) at z = -25 and 20
        let model = Logistic::new(&[-0.95, -0.6, 0.033, 0.04]).unwrap();

        assert_relative_eq!(model.probability(0.0, -25.0), 0.144_921_631_487_8, max_relative = 1e-9);
        assert_relative_eq!(model.probability(1.0, -25.0), 0.033_085_978_388_7, max_relative = 1e-9);
        assert_relative_eq!(model.probability(0.0, 20.0), 0.428_003_867_068_5, max_relative = 1e-9);
        assert_relative_eq!(model.probability(1.0, 20.0), 0.477_515_175_208_2, max_relative = 1e-9);
        assert_relative_eq!(
            model.difference(20.0),
            0.477_515_175_208_2 - 0.428_003_867_068_5,
            max_relative = 1e-9
        );
        assert_relative_eq!(model.log_odds(1.0, 20.0), -0.09, epsilon = 1e-12);
    }

    #[test]
    fn logistic_slopes_match_finite_differences() {
        let model = Logistic::new(&[-0.95, -0.6, 0.033, 0.01]).unwrap();
        let h = 1e-5;

        for z in [-30.0, 0.0, 25.0] {
            for x in [0.0, 1.0] {
                let numeric = (model.probability(x, z + h) - model.probability(x, z - h)) / (2.0 * h);
                assert_relative_eq!(model.slope_of_z(x, z), numeric, max_relative = 1e-7);
            }
            let numeric = (model.difference(z + h) - model.difference(z - h)) / (2.0 * h);
            assert_relative_eq!(model.difference_slope(z), numeric, max_relative = 1e-6);
        }
    }

    #[test]
    fn the_probability_scale_has_an_interaction_without_a_product_term() {
        // No product term: the difference in log-odds is −0.6 at every z...
        let model = Logistic::new(&[-0.95, -0.6, 0.033, 0.0]).unwrap();
        assert_relative_eq!(
            model.log_odds(1.0, 30.0) - model.log_odds(0.0, 30.0),
            model.log_odds(1.0, -30.0) - model.log_odds(0.0, -30.0)
        );
        // ...but the difference in probability is not constant.
        assert!((model.difference(30.0) - model.difference(-30.0)).abs() > 0.05);
        assert!(model.difference_slope(0.0) != 0.0);
    }

    #[test]
    fn the_probability_scale_interaction_can_oppose_the_product_term() {
        // γ₃ is positive, yet at z = −10 the difference in probability is falling.
        let model = Logistic::new(&[-0.95, -0.6, 0.033, 0.01]).unwrap();

        assert!(model.gamma[3] > 0.0);
        assert!(model.difference_slope(-10.0) < 0.0);
    }

    #[test]
    fn average_marginal_effects_average_over_the_z_values() {
        let model = Logistic::new(&[-0.95, -0.6, 0.033, 0.04]).unwrap();
        let zs = [-25.0, 0.0, 20.0];
        let [difference, slope_0, slope_1] = model.average_marginal_effects(&zs);

        let mean = |value: &dyn Fn(f64) -> f64| zs.iter().map(|&z| value(z)).sum::<f64>() / 3.0;
        assert_relative_eq!(difference, mean(&|z| model.difference(z)));
        assert_relative_eq!(slope_0, mean(&|z| model.slope_of_z(0.0, z)));
        assert_relative_eq!(slope_1, mean(&|z| model.slope_of_z(1.0, z)));
        assert!(Logistic::new(&[0.0, f64::INFINITY, 0.0, 0.0]).is_err());
    }
}
