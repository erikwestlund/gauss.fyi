//! Additive processes: each draw is a sum of `k` small independent shocks,
//! scaled and centered, plus optional normal noise.
//!
//! ```text
//! value = noise_sd·Z + scale·(X₁ − μ) + … + scale·(X_k − μ)
//! ```
//!
//! By the central limit theorem the value approaches a normal distribution as
//! `k` grows, at a speed set by the shock's shape: skewness falls as γ/√k.
//! Callers add their own center (170 cm, a star's true position, ...).

use statrs::distribution::{ContinuousCDF, Normal};

use crate::rng::DrawRng;
use crate::shocks::{Moments, ShockKind};
use crate::{Error, Result, finite, positive};

// Large enough for realistic genetics: about 12,000 variants, two copies each.
pub const MAX_SHOCKS: u32 = 50_000;
pub const MAX_DRAWS_PER_CALL: u32 = 1_000_000;

/// The recipe for one draw.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Process {
    pub kind: ShockKind,
    pub k: u32,
    /// Multiplies each centered shock, e.g. 1.45 cm per gene.
    pub scale: f64,
    /// SD of a normal term added once per draw, e.g. environment's effect on height.
    pub noise_sd: f64,
}

impl Process {
    pub fn new(kind: ShockKind, k: u32, scale: f64, noise_sd: f64) -> Result<Self> {
        check_range("k", k, 1, MAX_SHOCKS)?;
        positive("scale", scale)?;
        if finite("noise_sd", noise_sd)? < 0.0 {
            return Err(Error::OutOfRange {
                name: "noise_sd",
                value: noise_sd,
                min: 0.0,
                max: f64::INFINITY,
            });
        }

        Ok(Process {
            kind,
            k,
            scale,
            noise_sd,
        })
    }

    /// Mean, SD, and skewness of a draw. Variances add, and so do third cumulants.
    pub fn moments(&self) -> Moments {
        let shock = self.kind.moments();
        let k = f64::from(self.k);
        let variance = k * (self.scale * shock.sd).powi(2) + self.noise_sd.powi(2);
        let third_cumulant = k * shock.skewness * (self.scale * shock.sd).powi(3);
        let sd = variance.sqrt();

        Moments {
            mean: 0.0,
            sd,
            skewness: third_cumulant / sd.powi(3),
        }
    }

    /// The parts of one draw: the noise first, then each scaled, centered shock.
    /// They sum to the draw's value.
    pub fn parts(&self, draw_index: u32, seed: u32) -> Vec<f64> {
        let mut parts = Vec::with_capacity(self.k as usize + 1);
        self.fold(draw_index, seed, |part| parts.push(part));

        parts
    }

    fn value(&self, draw_index: u32, seed: u32) -> f64 {
        if self.kind == ShockKind::Coin {
            return self.coin_value(draw_index, seed);
        }

        let mut value = 0.0;
        self.fold(draw_index, seed, |part| value += part);

        value
    }

    // Coin shocks read 64 flips from each random word and count the heads, so
    // 24,000 gene copies cost 375 words instead of 48,000 uniforms. The flips
    // are the same ones `fold` reports, in the same order.
    fn coin_value(&self, draw_index: u32, seed: u32) -> f64 {
        let mut rng = DrawRng::new(seed, draw_index);
        let noise = self.noise_sd * standard_normal().inverse_cdf(rng.uniform());

        let mut heads = 0_u32;
        let mut left = self.k;
        while left > 0 {
            let take = left.min(64);
            let word = rng.coins();
            let mask = if take == 64 { u64::MAX } else { (1_u64 << take) - 1 };
            heads += (word & mask).count_ones();
            left -= take;
        }

        noise + self.scale * (2.0 * f64::from(heads) - f64::from(self.k))
    }

    // The noise always uses the draw's first uniform, so changing `k` or the
    // noise level never reshuffles the shocks, and adding a shock extends the draw...
    fn fold(&self, draw_index: u32, seed: u32, mut visit: impl FnMut(f64)) {
        let mut rng = DrawRng::new(seed, draw_index);
        let z = standard_normal().inverse_cdf(rng.uniform());
        visit(self.noise_sd * z);

        if self.kind == ShockKind::Coin {
            let mut word = 0_u64;
            for i in 0..self.k {
                if i % 64 == 0 {
                    word = rng.coins();
                }
                let heads = (word >> (i % 64)) & 1 == 1;
                visit(if heads { self.scale } else { -self.scale });
            }
            return;
        }

        let mean = self.kind.moments().mean;
        for _ in 0..self.k {
            visit(self.scale * (self.kind.sample(&mut rng) - mean));
        }
    }
}

/// Values for draws `start .. start + count`.
pub fn simulate(process: &Process, start: u32, count: u32, seed: u32) -> Result<Vec<f64>> {
    check_range("count", count, 0, MAX_DRAWS_PER_CALL)?;
    let end = start.checked_add(count).ok_or(Error::OutOfRange {
        name: "start + count",
        value: f64::from(start) + f64::from(count),
        min: 0.0,
        max: f64::from(u32::MAX),
    })?;

    Ok((start..end).map(|i| process.value(i, seed)).collect())
}

fn standard_normal() -> Normal {
    Normal::standard()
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

    const KINDS: [ShockKind; 4] = [
        ShockKind::Uniform,
        ShockKind::Exponential,
        ShockKind::Bimodal,
        ShockKind::Coin,
    ];

    fn process(kind: ShockKind, k: u32) -> Process {
        Process::new(kind, k, 1.5, 0.0).unwrap()
    }

    #[test]
    fn the_same_seed_gives_the_same_values() {
        let p = process(ShockKind::Exponential, 10);

        assert_eq!(simulate(&p, 0, 500, 7).unwrap(), simulate(&p, 0, 500, 7).unwrap());
        assert_ne!(simulate(&p, 0, 500, 7).unwrap(), simulate(&p, 0, 500, 8).unwrap());
    }

    #[test]
    fn chunk_size_does_not_change_the_values() {
        let p = Process::new(ShockKind::Bimodal, 25, 0.8, 2.0).unwrap();
        let whole = simulate(&p, 0, 10_000, 99).unwrap();
        let chunked: Vec<f64> = (0..10)
            .flat_map(|chunk| simulate(&p, chunk * 1_000, 1_000, 99).unwrap())
            .collect();

        assert_eq!(whole, chunked);
    }

    #[test]
    fn a_draws_parts_add_up_to_its_value() {
        for kind in KINDS {
            let p = Process::new(kind, 40, 1.3, 2.5).unwrap();
            let parts = p.parts(123, 5);

            assert_eq!(parts.len(), 41);
            assert_relative_eq!(
                parts.iter().sum::<f64>(),
                simulate(&p, 123, 1, 5).unwrap()[0],
                max_relative = 1e-12
            );
        }
    }

    #[test]
    fn adding_a_shock_extends_the_same_draw() {
        let shorter = Process::new(ShockKind::Coin, 10, 1.0, 2.0).unwrap().parts(3, 11);
        let longer = Process::new(ShockKind::Coin, 11, 1.0, 2.0).unwrap().parts(3, 11);

        assert_eq!(shorter[..], longer[..11]);
    }

    #[test]
    fn noise_does_not_reshuffle_the_shocks() {
        let quiet = Process::new(ShockKind::Coin, 20, 1.0, 0.0).unwrap().parts(9, 4);
        let noisy = Process::new(ShockKind::Coin, 20, 1.0, 3.0).unwrap().parts(9, 4);

        assert_eq!(quiet[0], 0.0);
        assert_ne!(noisy[0], 0.0);
        assert_eq!(quiet[1..], noisy[1..]);
    }

    #[test]
    fn coin_shocks_are_plus_or_minus_the_scale() {
        let parts = Process::new(ShockKind::Coin, 200, 1.5, 0.0).unwrap().parts(0, 1);

        assert!(parts[1..].iter().all(|&p| p == 1.5 || p == -1.5));
    }

    #[test]
    fn moments_match_simulation() {
        for kind in KINDS {
            let p = Process::new(kind, 30, 1.2, 1.5).unwrap();
            let Moments { sd, skewness, .. } = p.moments();
            let values = simulate(&p, 0, 60_000, 2026).unwrap();
            let n = values.len() as f64;
            let mean = values.iter().sum::<f64>() / n;
            let m2 = values.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / n;
            let m3 = values.iter().map(|x| (x - mean).powi(3)).sum::<f64>() / n;

            assert!(mean.abs() < 5.0 * sd / n.sqrt(), "{kind:?} mean {mean}");
            assert_relative_eq!(m2.sqrt(), sd, max_relative = 0.02);
            assert!((m3 / m2.powf(1.5) - skewness).abs() < 0.05, "{kind:?} skewness");
        }
    }

    #[test]
    fn moments_follow_the_closed_forms() {
        // Exponential: sd = scale·√k, skewness = 2/√k without noise.
        let m = Process::new(ShockKind::Exponential, 100, 2.0, 0.0).unwrap().moments();
        assert_relative_eq!(m.sd, 20.0);
        assert_relative_eq!(m.skewness, 0.2, max_relative = 1e-12);

        // Genetics defaults: 20 coin genes of 6.5/√20 cm plus 2.5 cm of noise.
        let m = Process::new(ShockKind::Coin, 20, 6.5 / 20_f64.sqrt(), 2.5)
            .unwrap()
            .moments();
        assert_relative_eq!(m.sd, (6.5_f64.powi(2) + 2.5_f64.powi(2)).sqrt(), max_relative = 1e-12);
    }

    #[test]
    fn realistic_genetics_runs_and_matches_its_moments() {
        // About 12,000 variants, two copies each, carrying 80% of a 7 cm SD.
        let copies = 24_000;
        let p = Process::new(
            ShockKind::Coin,
            copies,
            (0.8 * 49.0 / f64::from(copies)).sqrt(),
            7.0 * 0.2_f64.sqrt(),
        )
        .unwrap();
        let values = simulate(&p, 0, 20_000, 9).unwrap();
        let n = values.len() as f64;
        let mean = values.iter().sum::<f64>() / n;
        let sd = (values.iter().map(|x| (x - mean).powi(2)).sum::<f64>() / (n - 1.0)).sqrt();

        assert_relative_eq!(p.moments().sd, 7.0, max_relative = 1e-12);
        assert_relative_eq!(sd, 7.0, max_relative = 0.02);
        assert!(mean.abs() < 0.15);
    }

    #[test]
    fn invalid_processes_and_ranges_are_rejected() {
        assert!(Process::new(ShockKind::Coin, 0, 1.0, 0.0).is_err());
        assert!(Process::new(ShockKind::Coin, MAX_SHOCKS + 1, 1.0, 0.0).is_err());
        assert!(Process::new(ShockKind::Coin, 5, 0.0, 0.0).is_err());
        assert!(Process::new(ShockKind::Coin, 5, 1.0, -1.0).is_err());

        let p = process(ShockKind::Uniform, 5);
        assert!(simulate(&p, 0, MAX_DRAWS_PER_CALL + 1, 1).is_err());
        assert!(simulate(&p, u32::MAX, 2, 1).is_err());
    }
}
