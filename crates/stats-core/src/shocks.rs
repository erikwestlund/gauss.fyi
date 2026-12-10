//! The random shocks that additive processes sum.
//!
//! Every continuous shock consumes exactly two uniforms and maps them through
//! an inverse CDF. Switching between continuous kinds therefore transforms the
//! same underlying randomness, so a reader sees the shape change rather than a
//! fresh sample. Coin shocks are the exception: a draw of many coins reads 64
//! flips per random word (see `additive`), because realistic genetics needs
//! tens of thousands per draw.

use statrs::distribution::{Continuous, ContinuousCDF, Normal};

use crate::rng::DrawRng;

/// Half the distance between the bimodal shock's two modes.
const BIMODAL_OFFSET: f64 = 1.0;
/// Standard deviation of each of the bimodal shock's two components.
const BIMODAL_SPREAD: f64 = 0.3;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShockKind {
    /// Uniform on (0, 1). Symmetric, flat, no tails.
    Uniform,
    /// Exponential with rate 1. Strongly right-skewed.
    Exponential,
    /// Equal mixture of N(-1, 0.3²) and N(1, 0.3²). Symmetric with two modes.
    Bimodal,
    /// −1 or +1 with equal chance, like a gene variant or a step left or right.
    Coin,
}

/// Moments of a single shock, from closed-form expressions.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Moments {
    pub mean: f64,
    pub sd: f64,
    pub skewness: f64,
}

impl ShockKind {
    pub fn moments(self) -> Moments {
        match self {
            ShockKind::Uniform => Moments {
                mean: 0.5,
                sd: (1.0_f64 / 12.0).sqrt(),
                skewness: 0.0,
            },
            ShockKind::Exponential => Moments {
                mean: 1.0,
                sd: 1.0,
                skewness: 2.0,
            },
            ShockKind::Bimodal => Moments {
                mean: 0.0,
                sd: (BIMODAL_OFFSET.powi(2) + BIMODAL_SPREAD.powi(2)).sqrt(),
                skewness: 0.0,
            },
            ShockKind::Coin => Moments {
                mean: 0.0,
                sd: 1.0,
                skewness: 0.0,
            },
        }
    }

    /// Density for the continuous shocks. The coin is discrete, so its density is 0 everywhere.
    pub fn pdf(self, x: f64) -> f64 {
        match self {
            ShockKind::Uniform => {
                if (0.0..=1.0).contains(&x) {
                    1.0
                } else {
                    0.0
                }
            }
            ShockKind::Exponential => {
                if x >= 0.0 {
                    (-x).exp()
                } else {
                    0.0
                }
            }
            ShockKind::Bimodal => 0.5 * (bimodal_component(-1.0).pdf(x) + bimodal_component(1.0).pdf(x)),
            ShockKind::Coin => 0.0,
        }
    }

    /// Draws one shock from two uniforms on (0, 1).
    pub fn from_uniforms(self, u1: f64, u2: f64) -> f64 {
        match self {
            ShockKind::Uniform => u1,
            ShockKind::Exponential => -(1.0 - u1).ln(),
            ShockKind::Bimodal => {
                let side = if u1 < 0.5 { -1.0 } else { 1.0 };
                bimodal_component(side).inverse_cdf(u2)
            }
            ShockKind::Coin => {
                if u1 < 0.5 {
                    -1.0
                } else {
                    1.0
                }
            }
        }
    }

    pub fn sample(self, rng: &mut DrawRng) -> f64 {
        let u1 = rng.uniform();
        let u2 = rng.uniform();

        self.from_uniforms(u1, u2)
    }
}

fn bimodal_component(side: f64) -> Normal {
    Normal::new(side * BIMODAL_OFFSET, BIMODAL_SPREAD).expect("constant parameters are valid")
}

#[cfg(test)]
mod tests {
    use approx::assert_relative_eq;

    use super::*;

    const KINDS: [ShockKind; 4] = [
        ShockKind::Uniform,
        ShockKind::Exponential,
        ShockKind::Bimodal,
        ShockKind::Coin,
    ];
    const CONTINUOUS: [ShockKind; 3] = [ShockKind::Uniform, ShockKind::Exponential, ShockKind::Bimodal];

    fn sample_moments(kind: ShockKind, n: u32) -> (f64, f64) {
        let draws: Vec<f64> = (0..n).map(|i| kind.sample(&mut DrawRng::new(2024, i))).collect();
        let mean = draws.iter().sum::<f64>() / f64::from(n);
        let var = draws.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / f64::from(n - 1);

        (mean, var.sqrt())
    }

    #[test]
    fn sample_moments_match_the_closed_forms() {
        for kind in KINDS {
            let Moments { mean, sd, .. } = kind.moments();
            let (sample_mean, sample_sd) = sample_moments(kind, 200_000);

            // Five standard errors of the mean, and 1% on the SD.
            assert!(
                (sample_mean - mean).abs() < 5.0 * sd / 200_000_f64.sqrt(),
                "{kind:?} mean {sample_mean}"
            );
            assert_relative_eq!(sample_sd, sd, max_relative = 0.01);
        }
    }

    #[test]
    fn densities_integrate_to_one() {
        for kind in CONTINUOUS {
            let (lo, hi, n) = (-4.0, 20.0, 240_000);
            let step = (hi - lo) / f64::from(n);
            let area: f64 = (0..n).map(|i| kind.pdf(lo + (f64::from(i) + 0.5) * step) * step).sum();

            assert_relative_eq!(area, 1.0, max_relative = 1e-4);
        }
    }

    #[test]
    fn densities_match_reference_values() {
        // R: dexp(0.5); 0.5 * (dnorm(0.2, -1, 0.3) + dnorm(0.2, 1, 0.3))
        assert_relative_eq!(
            ShockKind::Exponential.pdf(0.5),
            0.606_530_659_712_633_4,
            max_relative = 1e-12
        );
        assert_relative_eq!(
            ShockKind::Bimodal.pdf(0.2),
            0.019_216_360_415_937_2,
            max_relative = 1e-9
        );
        assert_eq!(ShockKind::Uniform.pdf(1.5), 0.0);
    }

    #[test]
    fn inverse_cdfs_map_the_median_to_the_median() {
        assert_relative_eq!(
            ShockKind::Exponential.from_uniforms(0.5, 0.5),
            std::f64::consts::LN_2,
            max_relative = 1e-12
        );
        assert_relative_eq!(ShockKind::Bimodal.from_uniforms(0.75, 0.5), 1.0, max_relative = 1e-12);
    }
}
