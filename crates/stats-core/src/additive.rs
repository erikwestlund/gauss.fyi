//! Additive processes: each draw is the sum of `k` independent shocks.
//!
//! By the central limit theorem the sum approaches N(kμ, kσ²) as `k` grows,
//! at a speed that depends on the shock's shape. Skewness of the sum falls as
//! skewness/√k, so the exponential shock converges visibly more slowly than
//! the symmetric ones.

use crate::rng::DrawRng;
use crate::shocks::{Moments, ShockKind};
use crate::{Error, Result};

pub const MAX_SHOCKS: u32 = 1_000;
pub const MAX_DRAWS_PER_CALL: u32 = 1_000_000;

/// Sums for draws `start .. start + count`, each the sum of `k` shocks.
pub fn simulate_sums(kind: ShockKind, k: u32, start: u32, count: u32, seed: u32) -> Result<Vec<f64>> {
    check_shocks(k)?;
    check_range("count", count, 0, MAX_DRAWS_PER_CALL)?;
    let end = start.checked_add(count).ok_or(Error::OutOfRange {
        name: "start + count",
        value: f64::from(start) + f64::from(count),
        min: 0.0,
        max: f64::from(u32::MAX),
    })?;

    Ok((start..end).map(|i| sum_of_draw(kind, k, i, seed)).collect())
}

/// The `k` shocks of one draw, in the order they are added.
pub fn draw_shocks(kind: ShockKind, k: u32, draw_index: u32, seed: u32) -> Result<Vec<f64>> {
    check_shocks(k)?;
    let mut rng = DrawRng::new(seed, draw_index);

    Ok((0..k).map(|_| kind.sample(&mut rng)).collect())
}

/// Mean, SD, and skewness of the sum of `k` shocks.
pub fn sum_moments(kind: ShockKind, k: u32) -> Result<Moments> {
    check_shocks(k)?;
    let Moments { mean, sd, skewness } = kind.moments();
    let k = f64::from(k);

    Ok(Moments {
        mean: k * mean,
        sd: sd * k.sqrt(),
        skewness: skewness / k.sqrt(),
    })
}

fn sum_of_draw(kind: ShockKind, k: u32, draw_index: u32, seed: u32) -> f64 {
    let mut rng = DrawRng::new(seed, draw_index);

    (0..k).map(|_| kind.sample(&mut rng)).sum()
}

fn check_shocks(k: u32) -> Result<()> {
    check_range("k", k, 1, MAX_SHOCKS)
}

fn check_range(name: &'static str, value: u32, min: u32, max: u32) -> Result<()> {
    if (min..=max).contains(&value) {
        Ok(())
    } else {
        Err(Error::OutOfRange {
            name,
            value: f64::from(value),
            min: f64::from(min),
            max: f64::from(max),
        })
    }
}

#[cfg(test)]
mod tests {
    use approx::assert_relative_eq;

    use super::*;

    const KINDS: [ShockKind; 3] = [ShockKind::Uniform, ShockKind::Exponential, ShockKind::Bimodal];

    #[test]
    fn the_same_seed_gives_the_same_sums() {
        let a = simulate_sums(ShockKind::Exponential, 10, 0, 500, 7).unwrap();
        let b = simulate_sums(ShockKind::Exponential, 10, 0, 500, 7).unwrap();
        let c = simulate_sums(ShockKind::Exponential, 10, 0, 500, 8).unwrap();

        assert_eq!(a, b);
        assert_ne!(a, c);
    }

    #[test]
    fn chunk_size_does_not_change_the_sums() {
        let whole = simulate_sums(ShockKind::Bimodal, 25, 0, 10_000, 99).unwrap();
        let chunked: Vec<f64> = (0..10)
            .flat_map(|chunk| simulate_sums(ShockKind::Bimodal, 25, chunk * 1_000, 1_000, 99).unwrap())
            .collect();

        assert_eq!(whole, chunked);
    }

    #[test]
    fn a_draws_shocks_add_up_to_its_sum() {
        for kind in KINDS {
            let shocks = draw_shocks(kind, 40, 123, 5).unwrap();
            let sum = simulate_sums(kind, 40, 123, 1, 5).unwrap()[0];

            assert_relative_eq!(shocks.iter().sum::<f64>(), sum, max_relative = 1e-12);
        }
    }

    #[test]
    fn adding_a_shock_extends_the_same_draw() {
        let shorter = draw_shocks(ShockKind::Uniform, 10, 3, 11).unwrap();
        let longer = draw_shocks(ShockKind::Uniform, 11, 3, 11).unwrap();

        assert_eq!(shorter[..], longer[..10]);
    }

    #[test]
    fn switching_kinds_transforms_the_same_uniforms() {
        // A uniform shock is u1 itself, and the exponential is -ln(1 - u1) of the same u1.
        let uniform = draw_shocks(ShockKind::Uniform, 5, 0, 1).unwrap();
        let exponential = draw_shocks(ShockKind::Exponential, 5, 0, 1).unwrap();

        for (u, e) in uniform.iter().zip(&exponential) {
            assert_relative_eq!(*e, -(1.0 - u).ln(), max_relative = 1e-12);
        }
    }

    #[test]
    fn sum_moments_match_simulation() {
        for kind in KINDS {
            let k = 30;
            let Moments { mean, sd, .. } = sum_moments(kind, k).unwrap();
            let sums = simulate_sums(kind, k, 0, 50_000, 2026).unwrap();
            let n = sums.len() as f64;
            let sample_mean = sums.iter().sum::<f64>() / n;
            let sample_sd = (sums.iter().map(|x| (x - sample_mean).powi(2)).sum::<f64>() / (n - 1.0)).sqrt();

            assert!((sample_mean - mean).abs() < 5.0 * sd / n.sqrt(), "{kind:?}");
            assert_relative_eq!(sample_sd, sd, max_relative = 0.02);
        }
    }

    #[test]
    fn skewness_of_the_sum_shrinks_with_root_k() {
        assert_relative_eq!(sum_moments(ShockKind::Exponential, 1).unwrap().skewness, 2.0);
        assert_relative_eq!(sum_moments(ShockKind::Exponential, 100).unwrap().skewness, 0.2);
    }

    #[test]
    fn out_of_range_arguments_are_rejected() {
        assert!(simulate_sums(ShockKind::Uniform, 0, 0, 10, 1).is_err());
        assert!(simulate_sums(ShockKind::Uniform, MAX_SHOCKS + 1, 0, 10, 1).is_err());
        assert!(simulate_sums(ShockKind::Uniform, 5, 0, MAX_DRAWS_PER_CALL + 1, 1).is_err());
        assert!(simulate_sums(ShockKind::Uniform, 5, u32::MAX, 2, 1).is_err());
        assert!(draw_shocks(ShockKind::Uniform, 0, 0, 1).is_err());
    }
}
